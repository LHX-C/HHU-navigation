(function () {
  function createPlanner(places, roads) {
    const adjacency = places.map(() => []);
    const roadsByKey = new Map();

    roads.forEach((road) => {
      adjacency[road.from].push({ place: road.to, road });
      adjacency[road.to].push({ place: road.from, road });
      roadsByKey.set(road.key, road);
    });

    function roadWeight(road, preference) {
      if (preference === 'time') return road.time;
      return road.distance;
    }

    function findLeg(start, end, preference, closedRoads) {
      const distances = Array(places.length).fill(Infinity);
      const previous = Array(places.length).fill(-1);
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
        if (current === end) break;

        adjacency[current].forEach(({ place, road }) => {
          if (closedRoads.has(road.key)) return;
          if (preference === 'accessible' && road.stairs) return;
          const candidateDistance = distances[current] + roadWeight(road, preference);
          if (candidateDistance < distances[place]) {
            distances[place] = candidateDistance;
            previous[place] = current;
          }
        });
      }

      if (!Number.isFinite(distances[end])) return null;

      const path = [];
      for (let place = end; place !== -1; place = previous[place]) {
        path.unshift(place);
      }

      const result = { places: path, cost: distances[end], distance: 0, time: 0 };
      for (let index = 0; index < path.length - 1; index += 1) {
        const road = roadsByKey.get(roadKey(path[index], path[index + 1]));
        result.distance += road.distance;
        result.time += road.time;
      }
      return result;
    }

    function roadKey(first, second) {
      return first < second ? `${first}-${second}` : `${second}-${first}`;
    }

    function bestWaypointOrder(start, end, waypoints, preference, closedRoads) {
      let bestOrder = null;
      let bestCost = Infinity;

      function visit(current, remaining, order, cost) {
        if (cost >= bestCost) return;

        if (remaining.length === 0) {
          const finalLeg = findLeg(current, end, preference, closedRoads);
          if (finalLeg && cost + finalLeg.cost < bestCost) {
            bestCost = cost + finalLeg.cost;
            bestOrder = order;
          }
          return;
        }

        remaining.forEach((next, index) => {
          const leg = findLeg(current, next, preference, closedRoads);
          if (!leg) return;
          const nextRemaining = remaining.filter((_, remainingIndex) => remainingIndex !== index);
          visit(next, nextRemaining, [...order, next], cost + leg.cost);
        });
      }

      visit(start, waypoints, [], 0);
      return bestOrder;
    }

    function planRoute({ start, end, waypoints, preference, orderPreference, closedRoads }) {
      let orderedWaypoints = [...waypoints];
      if (orderPreference === 'auto' && orderedWaypoints.length > 1) {
        orderedWaypoints = bestWaypointOrder(start, end, orderedWaypoints, preference, closedRoads);
        if (!orderedWaypoints) return null;
      }

      const checkpoints = [start, ...orderedWaypoints, end];
      const legs = [];
      const routePlaces = [];
      let totalDistance = 0;
      let walkingSeconds = 0;

      for (let index = 0; index < checkpoints.length - 1; index += 1) {
        const leg = findLeg(checkpoints[index], checkpoints[index + 1], preference, closedRoads);
        if (!leg) return null;

        legs.push({ start: checkpoints[index], end: checkpoints[index + 1], ...leg });
        totalDistance += leg.distance;
        walkingSeconds += leg.time;
        if (routePlaces.length > 0) routePlaces.pop();
        routePlaces.push(...leg.places);
      }

      const stopMinutes = orderedWaypoints.reduce((total, placeIndex) => {
        return total + (places[placeIndex].stopMinutes || 0);
      }, 0);

      return {
        waypoints: orderedWaypoints,
        legs,
        places: routePlaces,
        distance: totalDistance,
        walkingSeconds,
        stopMinutes,
        totalSeconds: walkingSeconds + stopMinutes * 60
      };
    }

    return { planRoute };
  }

  window.CampusNavRouting = { createPlanner };
})();
