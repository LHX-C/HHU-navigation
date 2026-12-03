(function () {
  const { placeShapes, placeAnchors, roadShapes } = window.CampusNavGeometry;

  function svgElement(tag, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  function mapButton(attributes, label, activate) {
    const group = svgElement('g', { ...attributes, role: 'button', tabindex: 0, 'aria-label': label });
    group.addEventListener('click', activate);
    group.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate(event);
    });
    return group;
  }

  function pathData(points) {
    return 'M' + points.map((point) => point.join(' ')).join('L');
  }

  // Draw the direction arrow inside a long straight section, clear of the building at the end.
  function closureArrow(points, reverse) {
    let longest = 0;
    let start, end;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > longest) {
        longest = length;
        start = a;
        end = b;
      }
    }
    if (reverse) [start, end] = [end, start];
    const between = (fraction) => start.map((value, axis) => value + fraction * (end[axis] - value));
    return pathData([between(0.40), between(0.64)]);
  }

  function createMap({ svg, places, roads, onPlaceClick, onRoadClick }) {
    const byId = (id) => document.getElementById(id);
    const roadLayer = byId('map-roads');
    const placeLayer = byId('map-places');
    const selectionLayer = byId('map-selection');
    const routeLayer = byId('map-route');
    const closureLayer = byId('map-closures');
    const sharedRoads = byId('sharedRoads');
    const roadChoice = byId('sharedRoadChoice');
    const roadViews = new Map();
    let selectedKey;

    window.CampusNavViewport.attach(svg);

    function activateRoad(road, event) {
      const keys = event.type === 'click' && event.detail > 0
        ? [...new Set(document.elementsFromPoint(event.clientX, event.clientY)
          .map((hit) => hit.closest('[data-road-key]')?.dataset.roadKey).filter((key) => roadViews.has(key)))]
        : [road.key];
      roadChoice.replaceChildren();
      sharedRoads.hidden = keys.length < 2;
      if (!sharedRoads.hidden) {
        for (const key of keys) roadChoice.add(new Option(roadViews.get(key).name, key));
      }
      onRoadClick(keys.includes(selectedKey) ? selectedKey : road.key);
    }

    for (const road of roads) {
      const name = `${places[road.from].name} ↔ ${places[road.to].name}`;
      const group = mapButton({ class: 'road', 'data-road-key': road.key }, name,
        (event) => activateRoad(road, event));
      const d = pathData(roadShapes[road.key]);
      const title = svgElement('title');
      const lineClass = road.isMainRoad ? 'main-road' : 'small-road';
      group.append(title, svgElement('path', { d, class: 'road-target' }),
        svgElement('path', { d, class: 'road-line ' + lineClass }));
      roadLayer.append(group);
      roadViews.set(road.key, { d, group, name, title });
    }

    const placeButtons = places.map((place, index) => {
      const number = String(index + 1).padStart(2, '0');
      const group = mapButton({ class: 'place', 'data-place-index': index }, place.name, () => {
        sharedRoads.hidden = true;
        onPlaceClick(index);
      });
      const title = svgElement('title');
      title.textContent = `${number} · ${place.name}`;
      const [x, y] = placeAnchors[index];
      const marker = svgElement('circle', { cx: x, cy: y, r: 10, class: 'place-number-bg' });
      const label = svgElement('text', { x, y, class: 'map-number' });
      label.textContent = number;
      group.append(title, svgElement('path', { d: placeShapes[index], class: 'place-shape' }), marker, label);
      placeLayer.append(group);
      return group;
    });

    roadChoice.addEventListener('change', () => onRoadClick(roadChoice.value));
    svg.addEventListener('click', (event) => {
      if (!event.target.closest('.road, .place')) sharedRoads.hidden = true;
    });
    sharedRoads.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        sharedRoads.hidden = true;
        roadViews.get(selectedKey).group.focus();
      }
    });

    function update({ start, end, waypoints, routePlaces, closedRoads, slopeOverrides, selectedRoadKey }) {
      selectedKey = selectedRoadKey;
      if (!sharedRoads.hidden) {
        roadChoice.value = selectedKey;
        if (roadChoice.selectedIndex < 0) sharedRoads.hidden = true;
      }
      byId('mapStart').textContent = places[start].name;
      byId('mapEnd').textContent = places[end].name;
      placeButtons.forEach((group, index) => {
        group.classList.toggle('start', index === start);
        group.classList.toggle('end', index === end);
        group.classList.toggle('via', waypoints.includes(index));
        group.classList.toggle('on-route', routePlaces.includes(index));
        group.setAttribute('aria-pressed', index === start || index === end || waypoints.includes(index));
      });

      selectionLayer.replaceChildren();
      routeLayer.replaceChildren();
      closureLayer.replaceChildren();
      const routeKeys = new Set();
      for (let i = 1; i < routePlaces.length; i++) {
        const a = routePlaces[i - 1], b = routePlaces[i];
        routeKeys.add(a < b ? `${a}-${b}` : `${b}-${a}`);
      }
      for (const road of roads) {
        const { d, group, name, title } = roadViews.get(road.key);
        const grade = slopeOverrides.get(road.key) ?? road.grade;
        title.textContent = `${name} · ${road.isMainRoad ? '大路' : '小路'} · ${road.distance} 米 · 坡度 ${Number((100 * grade).toFixed(2))}%`;
        const selected = selectedKey === road.key;
        group.setAttribute('aria-pressed', selected);
        const attrs = { d, 'data-road-key': road.key };
        if (selected) selectionLayer.append(svgElement('path', { ...attrs, class: 'selected-indicator' }));
        if (routeKeys.has(road.key)) routeLayer.append(svgElement('path', { ...attrs, class: 'route-indicator' }));

        const both = closedRoads.has(road.key);
        const forward = both || closedRoads.has(`${road.from}>${road.to}`);
        const reverse = both || closedRoads.has(`${road.to}>${road.from}`);
        if (!forward && !reverse) continue;
        closureLayer.append(svgElement('path', { ...attrs, class: 'closure-indicator' }));
        if (forward && reverse) continue;
        // The library → teaching building trace runs opposite to road 4-5's stored 5 → 4 direction.
        const arrow = closureArrow(roadShapes[road.key], reverse !== (road.key === '4-5'));
        closureLayer.append(svgElement('path', {
          d: arrow, 'data-road-key': road.key, class: 'closure-direction', 'marker-end': 'url(#road-closure-arrow)'
        }));
      }
    }
    return { update };
  }

  window.CampusNavMap = { createMap };
})();
