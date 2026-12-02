(function () {
  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

  function makeSvgElement(name) {
    return document.createElementNS(SVG_NAMESPACE, name);
  }

  function makeLine(from, to, className) {
    const line = makeSvgElement('line');
    line.setAttribute('x1', from.x);
    line.setAttribute('y1', from.y);
    line.setAttribute('x2', to.x);
    line.setAttribute('y2', to.y);
    line.setAttribute('class', className);
    return line;
  }

  function addClosureMarker(svg) {
    const defs = makeSvgElement('defs');
    const marker = makeSvgElement('marker');
    marker.setAttribute('id', 'road-closure-arrow');
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '4');
    marker.setAttribute('markerHeight', '4');
    marker.setAttribute('orient', 'auto');
    const arrow = makeSvgElement('path');
    arrow.setAttribute('d', 'M 0 0 L 10 5 L 0 10 Z');
    arrow.setAttribute('class', 'closure-arrow');
    marker.append(arrow);
    defs.append(marker);
    svg.append(defs);
  }

  function partialClosure(from, to) {
    // Offset the red arrow so a route using the open direction stays visible.
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const offset = 6;
    const pointAt = (ratio) => ({
      x: from.x + dx * ratio - offset * dy / length,
      y: from.y + dy * ratio + offset * dx / length
    });
    const line = makeLine(pointAt(0.22), pointAt(0.75), 'closure-indicator');
    line.setAttribute('marker-end', 'url(#road-closure-arrow)');
    return line;
  }

  function drawMap({
    svg, places, roads, start, end, waypoints, routePlaces, closedRoads,
    slopeOverrides, selectedRoadKey, onPlaceClick, onRoadClick
  }) {
    svg.innerHTML = '';

    const background = makeSvgElement('rect');
    background.setAttribute('class', 'map-ground');
    background.setAttribute('x', '0');
    background.setAttribute('y', '0');
    background.setAttribute('width', '1000');
    background.setAttribute('height', '710');
    background.setAttribute('rx', '8');
    svg.append(background);
    addClosureMarker(svg);

    const highlights = [];
    const labels = [];
    roads.forEach((road) => {
      const from = places[road.from];
      const to = places[road.to];
      const bothClosed = closedRoads.has(road.key);
      const forwardClosed = bothClosed || closedRoads.has(`${road.from}>${road.to}`);
      const reverseClosed = bothClosed || closedRoads.has(`${road.to}>${road.from}`);

      const isInRoute = routePlaces.some((place, index) => {
        if (index === routePlaces.length - 1) return false;
        const next = routePlaces[index + 1];
        return (place === road.from && next === road.to) || (place === road.to && next === road.from);
      });
      const classNames = ['edge', road.isMainRoad ? 'main-road' : 'small-road'];
      if (road.key === selectedRoadKey) classNames.push('selected-road');
      const line = makeLine(from, to, classNames.join(' '));
      line.addEventListener('click', () => onRoadClick(road.key));
      const title = makeSvgElement('title');
      const grade = slopeOverrides.get(road.key) ?? road.grade ?? 0;
      const percent = Number((grade * 100).toFixed(2));
      const type = road.isMainRoad ? '大路' : '小路';
      title.textContent = `${from.name} → ${to.name} · ${type} · ${road.distance} 米 · 坡度 ${percent}%`;
      line.append(title);
      svg.append(line);

      if (isInRoute) highlights.push(makeLine(from, to, 'route-indicator'));
      if (forwardClosed && reverseClosed) {
        highlights.push(makeLine(from, to, 'closure-indicator'));
      } else if (forwardClosed || reverseClosed) {
        highlights.push(forwardClosed ? partialClosure(from, to) : partialClosure(to, from));
      }

      const distance = makeSvgElement('text');
      distance.setAttribute('x', (from.x + to.x) / 2);
      distance.setAttribute('y', (from.y + to.y) / 2 - 4);
      distance.setAttribute('class', 'edge-label');
      distance.textContent = `${road.distance}m`;
      labels.push(distance);
    });
    highlights.forEach((line) => svg.append(line));
    labels.forEach((label) => svg.append(label));

    places.forEach((place, index) => {
      const node = makeSvgElement('g');
      const classNames = ['node'];
      if (index === start) classNames.push('start');
      if (index === end) classNames.push('end');
      if (routePlaces.includes(index)) classNames.push('on-route');
      if (waypoints.includes(index)) classNames.push('via');
      node.setAttribute('class', classNames.join(' '));
      node.setAttribute('transform', `translate(${place.x},${place.y})`);
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', place.name);
      node.setAttribute('tabindex', '0');
      node.setAttribute('data-place-index', index);
      node.addEventListener('click', () => onPlaceClick(index));
      node.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPlaceClick(index);
        svg.querySelector(`[data-place-index="${index}"]`)?.focus();
      });
      node.innerHTML = `<title>${place.name}</title><circle r="18"></circle><text y="4">${String(index + 1).padStart(2, '0')}</text><text class="node-name" y="32">${place.shortName}</text>`;
      svg.append(node);
    });
  }

  window.CampusNavMap = { drawMap };
})();
