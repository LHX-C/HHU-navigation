(function () {
  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

  function makeSvgElement(name) {
    return document.createElementNS(SVG_NAMESPACE, name);
  }

  function drawMap({ svg, places, roads, start, end, waypoints, routePlaces, closedRoads, onPlaceClick }) {
    svg.innerHTML = '';

    const background = makeSvgElement('rect');
    background.setAttribute('class', 'map-ground');
    background.setAttribute('x', '0');
    background.setAttribute('y', '0');
    background.setAttribute('width', '1000');
    background.setAttribute('height', '710');
    background.setAttribute('rx', '8');
    svg.append(background);

    roads.forEach((road) => {
      const line = makeSvgElement('line');
      const from = places[road.from];
      const to = places[road.to];
      line.setAttribute('x1', from.x);
      line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x);
      line.setAttribute('y2', to.y);

      const isInRoute = routePlaces.some((place, index) => {
        if (index === routePlaces.length - 1) return false;
        const next = routePlaces[index + 1];
        return (place === road.from && next === road.to) || (place === road.to && next === road.from);
      });
      const classNames = ['edge'];
      if (isInRoute) classNames.push('path');
      if (closedRoads.has(road.key)) classNames.push('closed');
      line.setAttribute('class', classNames.join(' '));
      svg.append(line);

      const distance = makeSvgElement('text');
      distance.setAttribute('x', (from.x + to.x) / 2);
      distance.setAttribute('y', (from.y + to.y) / 2 - 4);
      distance.setAttribute('class', 'edge-label');
      distance.textContent = `${road.distance}m`;
      svg.append(distance);
    });

    places.forEach((place, index) => {
      const node = makeSvgElement('g');
      const classNames = ['node'];
      if (index === start) classNames.push('start');
      if (index === end) classNames.push('end');
      if (routePlaces.includes(index)) classNames.push('on-route');
      if (waypoints.includes(index)) classNames.push('via');
      node.setAttribute('class', classNames.join(' '));
      node.setAttribute('transform', `translate(${place.x},${place.y})`);
      node.addEventListener('click', () => onPlaceClick(index));
      node.innerHTML = `<title>${place.name}（原地图编号 ${place.source}）</title><circle r="18"></circle><text y="4">${String(index + 1).padStart(2, '0')}</text><text class="node-name" y="32">${place.shortName}</text>`;
      svg.append(node);
    });
  }

  window.CampusNavMap = { drawMap };
})();
