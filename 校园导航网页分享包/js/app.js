(function () {
  const { places, groups, roads, maxGrade = 0.30 } = window.CampusNavData;
  const placeNames = places.map((place) => place.name);
  const planner = window.CampusNavRouting.createPlanner(places, roads);
  const state = {
    mode: 'distance',
    travelMode: 'walk',
    start: 1,
    end: 4,
    waypoints: [],
    closedRoads: new Set(),
    slopeOverrides: new Map(),
    selectedRoadKey: roads[0]?.key,
    routePlaces: [],
    hasQuery: false,
    pickMode: 'start'
  };

  const element = (id) => document.getElementById(id);

  function placeLabel(index) {
    return `${String(index + 1).padStart(2, '0')} · ${places[index].name}`;
  }

  function fillPlaceSelect(id) {
    element(id).innerHTML = placeNames
      .map((name, index) => `<option value="${index}">${placeLabel(index)}</option>`)
      .join('');
  }

  function updateMapStatus(message) {
    element('mapStatus').textContent = message;
  }

  function setPickMode(mode) {
    state.pickMode = mode;
    element('pickStart').classList.toggle('pick-active', mode === 'start');
    element('pickEnd').classList.toggle('pick-active', mode === 'end');
    element('pickVia').classList.toggle('pick-active', mode === 'via');
    const messages = {
      start: '当前选择起点；点击地图可更改起点，切换按钮可改选终点或途经点。',
      end: '当前选择终点；点击地图可更改终点，切换按钮可改选起点或途经点。',
      via: '当前选择途经点；连续点击地图可添加多个途经点，切换按钮可改选起点或终点。'
    };
    const message = messages[mode];
    updateMapStatus(message);
  }

  function drawMap() {
    window.CampusNavMap.drawMap({
      svg: element('map'),
      places,
      roads,
      start: state.start,
      end: state.end,
      waypoints: state.waypoints,
      routePlaces: state.routePlaces,
      closedRoads: state.closedRoads,
      slopeOverrides: state.slopeOverrides,
      selectedRoadKey: state.selectedRoadKey,
      onPlaceClick: selectPlaceFromMap,
      onRoadClick: selectRoad
    });
  }

  function selectPlaceFromMap(index) {
    if (state.pickMode === 'start') {
      state.start = index;
      element('start').value = index;
      updateMapStatus(`起点已设为${placeNames[index]}；继续点击可更改起点。`);
    } else if (state.pickMode === 'end') {
      state.end = index;
      element('end').value = index;
      updateMapStatus(`终点已设为${placeNames[index]}；继续点击可更改终点。`);
    } else {
      addWaypoint(index);
      return;
    }
    updateRouteAfterInput();
  }

  function renderDirectory() {
    const directory = element('directory');
    directory.innerHTML = '';

    Object.entries(groups).forEach(([groupName, placeIndexes]) => {
      const section = document.createElement('details');
      section.innerHTML = `<summary>${groupName}</summary>`;
      placeIndexes.forEach((index) => {
        const button = document.createElement('button');
        button.textContent = placeNames[index];
        button.addEventListener('click', () => {
          state.start = index;
          element('start').value = index;
          setPickMode('start');
          updateRouteAfterInput();
        });
        section.append(button);
      });
      directory.append(section);
    });
  }

  function renderWaypoints() {
    const chips = element('viaChips');
    chips.innerHTML = state.waypoints.map((index, position) => {
      return `<span class="chip">${placeNames[index]}<button data-remove="${position}" aria-label="删除途经点">×</button></span>`;
    }).join('');

    chips.querySelectorAll('[data-remove]').forEach((button) => {
      button.addEventListener('click', () => {
        state.waypoints.splice(Number(button.dataset.remove), 1);
        renderWaypoints();
        updateRouteAfterInput();
      });
    });
  }

  function formatDuration(seconds) {
    const rounded = Math.ceil(seconds);
    const minutes = Math.floor(rounded / 60);
    const remaining = rounded % 60;
    if (minutes === 0) return `${remaining} 秒`;
    if (minutes < 60) return `${minutes} 分 ${remaining} 秒`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分 ${remaining} 秒`;
  }

  function gradePercent(grade) {
    return Number((grade * 100).toPrecision(12));
  }

  function slopeLabel(grade) {
    const percent = gradePercent(grade);
    if (percent === 0) return '平路';
    return `${percent > 0 ? '上坡' : '下坡'} ${Math.abs(percent)}%`;
  }

  function travelLabel() {
    return state.travelMode === 'bike' ? '骑行' : '步行';
  }

  function clearRouteResults(message, distance = '不可达') {
    state.routePlaces = [];
    element('routeStatus').textContent = message;
    element('totalDistance').textContent = distance;
    element('walkingTime').textContent = '—';
    element('stopTime').textContent = '—';
    element('totalTime').textContent = '—';
    element('directions').innerHTML = '';
    drawMap();
  }

  function renderRoute(route) {
    state.routePlaces = route.places;
    element('totalDistance').textContent = `${route.distance} 米`;
    element('walkingTime').textContent = formatDuration(route.travelSeconds);
    element('stopTime').textContent = route.stopMinutes ? `${route.stopMinutes} 分钟` : '无';
    element('totalTime').textContent = formatDuration(route.totalSeconds);

    const orderMessage = element('order').value === 'auto' && route.waypoints.length > 1
      ? `已为你安排途经顺序：${route.waypoints.map((index) => placeNames[index]).join(' → ')}`
      : `${travelLabel()}路线已生成`;
    element('routeStatus').textContent = orderMessage;

    element('directions').innerHTML = route.legs.map((leg, index) => {
      const roadDetails = leg.edges.map((edge) => {
        const kind = edge.isMainRoad ? '大路' : '小路';
        const stairs = edge.stairs ? '，有台阶' : '';
        return `<div>${placeNames[edge.from]} → ${placeNames[edge.to]} · ${kind} · ${slopeLabel(edge.grade)}${stairs} · ${edge.distance} 米 · ${formatDuration(edge.travelSeconds)}</div>`;
      }).join('');
      return `<li><b>第 ${index + 1} 段</b>　${placeNames[leg.start]} → ${placeNames[leg.end]}<br><span class="hint">${leg.distance} 米，${formatDuration(leg.time)}</span><div class="segment-details">${roadDetails}</div></li>`;
    }).join('');
    drawMap();
  }

  function planRoute() {
    state.hasQuery = true;
    state.start = Number(element('start').value);
    state.end = Number(element('end').value);
    state.routePlaces = [];

    if (state.waypoints.includes(state.start) || state.waypoints.includes(state.end)) {
      clearRouteResults('起点或终点与途经点重复，请删除该途经点或更改起终点。', '—');
      return;
    }

    const route = planner.planRoute({
      start: state.start,
      end: state.end,
      waypoints: state.waypoints,
      preference: state.mode,
      travelMode: state.travelMode,
      orderPreference: element('order').value,
      closedRoads: state.closedRoads,
      slopeOverrides: state.slopeOverrides
    });

    if (!route) {
      const message = state.travelMode === 'bike'
        ? '当前无法沿可通行的大路完成骑行路线，请检查途经点和封路设置，或切换步行。'
        : '当前无法完成步行路线，请检查路线偏好、途经点和封路设置。';
      clearRouteResults(message);
      return;
    }
    renderRoute(route);
  }

  function updateRouteAfterInput() {
    if (state.hasQuery) planRoute();
    else drawMap();
  }

  function renderSearch() {
    const query = element('search').value.trim();
    const results = places.map((place, index) => ({ place, index })).filter(({ place, index }) => {
      return !query || place.name.includes(query) || place.source.includes(query) || String(index + 1).includes(query);
    });

    element('searchCount').textContent = query ? `找到 ${results.length} 个地点` : `全部 ${results.length} 个地点`;
    element('searchResults').innerHTML = results.length
      ? results.map(({ index }) => {
        return `<div class="search-row"><span>${placeLabel(index)}</span><span><button data-start="${index}">设为起点</button><button data-end="${index}">设为终点</button><button data-via="${index}">设为途经点</button></span></div>`;
      }).join('')
      : '<div class="hint">没有找到匹配地点。</div>';

    element('searchResults').querySelectorAll('[data-start]').forEach((button) => {
      button.addEventListener('click', () => {
        state.start = Number(button.dataset.start);
        element('start').value = state.start;
        setPickMode('start');
        updateRouteAfterInput();
      });
    });
    element('searchResults').querySelectorAll('[data-end]').forEach((button) => {
      button.addEventListener('click', () => {
        state.end = Number(button.dataset.end);
        element('end').value = state.end;
        setPickMode('end');
        updateRouteAfterInput();
      });
    });
    element('searchResults').querySelectorAll('[data-via]').forEach((button) => {
      button.addEventListener('click', () => addWaypoint(Number(button.dataset.via)));
    });
  }

  function addWaypoint(index) {
    const invalid = index === state.start
      || index === state.end
      || state.waypoints.includes(index)
      || state.waypoints.length >= 5;
    if (invalid) {
      element('routeStatus').textContent = '途经点不能与起终点相同或重复，最多添加 5 个。';
      return;
    }
    state.waypoints.push(index);
    renderWaypoints();
    updateRouteAfterInput();
    if (!state.hasQuery) {
      element('routeStatus').textContent = `已将${placeNames[index]}加入途经点。`;
    }
  }

  function selectedRoad() {
    return roads.find((road) => road.key === state.selectedRoadKey);
  }

  function directionLabel(road, direction) {
    if (direction === 'both') return `${placeNames[road.from]} ↔ ${placeNames[road.to]}`;
    return direction === 'forward'
      ? `${placeNames[road.from]} → ${placeNames[road.to]}`
      : `${placeNames[road.to]} → ${placeNames[road.from]}`;
  }

  function directedKeys(road) {
    return [`${road.from}>${road.to}`, `${road.to}>${road.from}`];
  }

  function closedDirection(road) {
    const [forward, reverse] = directedKeys(road).map((key) => state.closedRoads.has(key));
    if (forward && reverse) return 'both';
    if (forward) return 'forward';
    if (reverse) return 'reverse';
    return null;
  }

  function renderRoads() {
    const select = element('roadSelect');
    select.innerHTML = roads.map((road) => {
      const type = road.isMainRoad ? '大路' : '小路';
      const direction = closedDirection(road);
      const status = direction === 'both' ? ' · 双向封闭' : direction ? ' · 单向封闭' : '';
      return `<option value="${road.key}">${directionLabel(road, 'both')}（${type} · ${road.distance} 米）${status}</option>`;
    }).join('');
    select.value = state.selectedRoadKey;

    const closed = roads.flatMap((road) => {
      const direction = closedDirection(road);
      return direction ? [directionLabel(road, direction)] : [];
    });
    element('closedList').textContent = closed.length
      ? `已封闭：${closed.join('，')}`
      : '当前没有封闭道路。';
  }

  function renderSelectedRoad(resetDirection) {
    const road = selectedRoad();
    if (!road) return;

    const grade = state.slopeOverrides.get(road.key) ?? road.grade ?? 0;
    element('roadSlope').value = gradePercent(grade);
    element('slopeDirection').textContent = `填写方向：${directionLabel(road, 'forward')}`;
    const type = road.isMainRoad ? '大路' : '小路 · 禁止骑行';
    const steps = road.stairs ? ' · 有台阶' : '';
    element('roadDetails').textContent = `${type}${steps} · ${road.distance} 米。正向${slopeLabel(grade)}，反向${slopeLabel(-grade)}。`;
    if (resetDirection) {
      const select = element('roadDirection');
      select.innerHTML = ['both', 'forward', 'reverse'].map((direction) => {
        const name = direction === 'both' ? '双向' : directionLabel(road, direction);
        return `<option value="${direction}">${name}</option>`;
      }).join('');
      select.value = 'both';
    }
  }

  function selectRoad(key) {
    state.selectedRoadKey = key;
    element('roadSelect').value = key;
    element('roadStatus').textContent = '';
    renderSelectedRoad(true);
    drawMap();
  }

  function updateRoadState(message) {
    renderRoads();
    renderSelectedRoad(false);
    updateRouteAfterInput();
    element('roadStatus').textContent = state.hasQuery ? `${message} 已重新查询路线。` : message;
  }

  function updateClosure(close) {
    const road = selectedRoad();
    if (!road) return;

    const direction = element('roadDirection').value;
    const [forward, reverse] = directedKeys(road);
    const keys = direction === 'forward' ? [forward] : direction === 'reverse' ? [reverse] : [forward, reverse];
    keys.forEach((key) => {
      if (close) state.closedRoads.add(key);
      else state.closedRoads.delete(key);
    });
    updateRoadState(`${directionLabel(road, direction)}${close ? '已封闭。' : '已恢复通行。'}`);
  }

  function applySlope() {
    const road = selectedRoad();
    if (!road) return;

    const field = element('roadSlope');
    const percent = Number(field.value);
    const grade = percent / 100;
    if (String(field.value).trim() === '' || !Number.isFinite(grade) || Math.abs(grade) > maxGrade) {
      element('roadStatus').textContent = `请输入 −${maxGrade * 100}% 到 ${maxGrade * 100}% 之间的坡度。`;
      return;
    }
    state.slopeOverrides.set(road.key, grade);
    updateRoadState(`${directionLabel(road, 'forward')}已设为${slopeLabel(grade)}。`);
  }

  function initializeControls() {
    ['start', 'end', 'via'].forEach(fillPlaceSelect);
    element('start').value = state.start;
    element('end').value = state.end;
    element('via').value = 7;
    element('travelMode').value = state.travelMode;

    element('start').addEventListener('change', (event) => {
      state.start = Number(event.target.value);
      setPickMode('start');
      updateRouteAfterInput();
    });
    element('end').addEventListener('change', (event) => {
      state.end = Number(event.target.value);
      setPickMode('end');
      updateRouteAfterInput();
    });
    element('travelMode').addEventListener('change', (event) => {
      state.travelMode = event.target.value;
      element('travelTimeLabel').textContent = `${travelLabel()}时间`;
      updateModeDescription();
      updateRouteAfterInput();
    });
    element('order').addEventListener('change', updateRouteAfterInput);
    element('plan').addEventListener('click', planRoute);
    element('addVia').addEventListener('click', () => addWaypoint(Number(element('via').value)));
    element('pickStart').addEventListener('click', () => setPickMode('start'));
    element('pickEnd').addEventListener('click', () => setPickMode('end'));
    element('pickVia').addEventListener('click', () => setPickMode('via'));
    element('search').addEventListener('input', renderSearch);

    const preferences = element('modes').querySelectorAll('[data-mode]');
    preferences.forEach((button) => {
      button.addEventListener('click', () => {
        preferences.forEach((option) => {
          option.classList.toggle('active', option === button);
          option.setAttribute('aria-pressed', String(option === button));
        });
        state.mode = button.dataset.mode;
        updateModeDescription();
        updateRouteAfterInput();
      });
    });

    element('roadSelect').addEventListener('change', (event) => selectRoad(event.target.value));
    element('applySlope').addEventListener('click', applySlope);
    element('restoreSlope').addEventListener('click', () => {
      const road = selectedRoad();
      if (!road) return;
      state.slopeOverrides.delete(road.key);
      updateRoadState(`${directionLabel(road, 'forward')}已恢复默认坡度。`);
    });
    element('closeRoad').addEventListener('click', () => updateClosure(true));
    element('restoreRoad').addEventListener('click', () => updateClosure(false));
    element('restoreAll').addEventListener('click', () => {
      state.closedRoads.clear();
      updateRoadState('已恢复全部封路。');
    });
  }

  function updateModeDescription() {
    const descriptions = {
      distance: '按最短通行距离规划。',
      time: '按预计用时规划，考虑出行速度、坡向和拥挤耗时。',
      accessible: '优先选择坡度较小的路段，避开台阶。'
    };
    const cycling = state.travelMode === 'bike' ? '骑行只经过大路。' : '';
    element('modeDescription').textContent = descriptions[state.mode] + cycling;
  }

  function initialize() {
    initializeControls();
    renderDirectory();
    renderWaypoints();
    renderSearch();
    renderRoads();
    renderSelectedRoad(true);
    updateModeDescription();
    setPickMode('start');
    drawMap();
  }

  initialize();
})();
