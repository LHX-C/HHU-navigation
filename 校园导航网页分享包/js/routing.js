(function () {
  function createPlanner(places, roads) {
    const head = Array(places.length).fill(-1);
    const arcs = [];
    const maxGrade = window.CampusNavData?.maxGrade ?? 0.30;

    // Array-based adjacency list: each physical road contributes two outgoing arcs.
    function addArc(from, to, road, direction) {
      arcs.push({ from, to, road, direction, next: head[from], key: `${from}>${to}` });
      head[from] = arcs.length - 1;
    }

    for (const road of roads) {
      addArc(road.from, road.to, road, 1);
      addArc(road.to, road.from, road, -1);
    }

    function edgeForQuery(arc, travelMode, preference, closedRoads, slopeOverrides) {
      const { from, to, key, road, direction } = arc;
      if (closedRoads.has(key) || closedRoads.has(road.key)) return null;
      const cycling = travelMode === 'bike';
      if (cycling && (!road.isMainRoad || road.stairs)) return null;
      if (preference === 'accessible' && road.stairs) return null;

      const override = slopeOverrides.get(road.key);
      const configuredGrade = Number.isFinite(override) && Math.abs(override) <= maxGrade
        ? override : (road.grade ?? 0);
      const grade = direction * configuredGrade || 0;
      const { distance, stairs, isMainRoad } = road;
      const speedFactor = cycling
        ? Math.max(0.25, Math.min(1.40, 1 - 7 * grade))
        : Math.max(0.55, Math.min(1.30, 1 - 3 * grade));
      const speed = (cycling ? 4.20 : 1.25) * speedFactor;
      const travelSeconds = Math.ceil(distance / speed) + (road.congestionDelaySeconds || 0);
      const uphill = Math.max(0, grade);
      const effort = distance * (1 + (cycling ? 12 : 6) * uphill + 2 * Math.abs(grade));
      let cost = distance;
      if (preference === 'time') cost = travelSeconds;
      if (preference === 'accessible') cost = effort;
      return { from, to, key, roadKey: road.key, distance, grade, stairs, isMainRoad, travelSeconds, cost };
    }

    // Textbook Dijkstra: linearly select the unsettled vertex with minimum cost.
    function shortestPaths(start, edges) {
      const distances = Array(places.length).fill(Infinity);
      const previousArcs = Array(places.length).fill(-1);
      const finalized = Array(places.length).fill(false);
      distances[start] = 0;

      for (let step = 0; step < places.length; step += 1) {
        let current = -1;
        for (let candidate = 0; candidate < places.length; candidate += 1) {
          if (!finalized[candidate] && (current === -1 || distances[candidate] < distances[current])) {
            current = candidate;
          }
        }
        if (current === -1 || !Number.isFinite(distances[current])) break;
        finalized[current] = true;

        for (let index = head[current]; index !== -1; index = arcs[index].next) {
          const edge = edges[index];
          if (!edge || finalized[edge.to]) continue;
          const candidate = distances[current] + edge.cost;
          if (candidate < distances[edge.to]) {
            distances[edge.to] = candidate;
            previousArcs[edge.to] = index;
          }
        }
      }
      return { distances, previousArcs };
    }

    function buildLeg(start, end, { distances, previousArcs }, edges) {
      if (!Number.isFinite(distances[end])) return null;

      const pathEdges = [];
      let distance = 0;
      let time = 0;
      for (let index = previousArcs[end]; index !== -1; index = previousArcs[edges[index].from]) {
        const edge = edges[index];
        pathEdges.push(edge);
        distance += edge.distance;
        time += edge.travelSeconds;
      }
      pathEdges.reverse();
      return {
        start, end, places: [start, ...pathEdges.map((edge) => edge.to)],
        edges: pathEdges, cost: distances[end], distance, time
      };
    }

    // The cost from A to B is looked up separately from the cost from B to A.
    function bestWaypointOrder(start, end, waypoints, pathsFrom) {
      let bestOrder = null;
      let bestCost = Infinity;

      function visit(current, remaining, order, cost) {
        if (cost >= bestCost) return;
        const { distances } = pathsFrom(current);

        if (remaining.length === 0) {
          const total = cost + distances[end];
          if (total < bestCost) {
            bestCost = total;
            bestOrder = order;
          }
          return;
        }

        remaining.forEach((next, index) => {
          const nextRemaining = remaining.filter((_, remainingIndex) => remainingIndex !== index);
          visit(next, nextRemaining, [...order, next], cost + distances[next]);
        });
      }

      visit(start, waypoints, [], 0);
      return bestOrder;
    }

    function planRoute({
      start, end, waypoints = [], preference = 'distance', orderPreference = 'fixed',
      travelMode = 'walk', closedRoads = new Set(), slopeOverrides = new Map()
    }) {
      const edges = arcs.map((arc) => edgeForQuery(arc, travelMode, preference, closedRoads, slopeOverrides));
      const searches = Array(places.length);
      function pathsFrom(source) {
        if (!searches[source]) searches[source] = shortestPaths(source, edges);
        return searches[source];
      }

      let orderedWaypoints = [...waypoints];
      if (orderPreference === 'auto' && orderedWaypoints.length > 1) {
        orderedWaypoints = bestWaypointOrder(start, end, orderedWaypoints, pathsFrom);
        if (!orderedWaypoints) return null;
      }

      const checkpoints = [start, ...orderedWaypoints, end];
      const legs = [];
      const routePlaces = [start];
      let totalDistance = 0;
      let travelSeconds = 0;

      for (let index = 0; index < checkpoints.length - 1; index += 1) {
        const from = checkpoints[index];
        const leg = buildLeg(from, checkpoints[index + 1], pathsFrom(from), edges);
        if (!leg) return null;

        legs.push(leg);
        totalDistance += leg.distance;
        travelSeconds += leg.time;
        routePlaces.push(...leg.places.slice(1));
      }

      const stopMinutes = orderedWaypoints.reduce((total, placeIndex) => {
        return total + (places[placeIndex].stopMinutes || 0);
      }, 0);

      return {
        waypoints: orderedWaypoints,
        legs,
        places: routePlaces,
        distance: totalDistance,
        travelSeconds,
        walkingSeconds: travelSeconds,
        stopMinutes,
        totalSeconds: travelSeconds + stopMinutes * 60
      };
    }

    return { planRoute };
  }

  window.CampusNavRouting = { createPlanner };
})();
