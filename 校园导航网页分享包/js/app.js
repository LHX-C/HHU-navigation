(function () {
  const { places, groups, roads } = window.CampusNavData;
  const placeNames = places.map((place) => place.name);
  const planner = window.CampusNavRouting.createPlanner(places, roads);
  const state = {
    mode: 'distance',
    start: 1,
    end: 4,
    waypoints: [],
    closedRoads: new Set(),
    routePlaces: [],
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
      onPlaceClick: selectPlaceFromMap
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
    drawMap();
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
          drawMap();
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
        drawMap();
      });
    });
  }

  function formatDuration(seconds) {
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`;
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
    element('walkingTime').textContent = formatDuration(route.walkingSeconds);
    element('stopTime').textContent = route.stopMinutes ? `${route.stopMinutes} 分钟` : '无';
    element('totalTime').textContent = formatDuration(route.totalSeconds);

    const orderMessage = element('order').value === 'auto' && route.waypoints.length > 1
      ? `已为你安排途经顺序：${route.waypoints.map((index) => placeNames[index]).join(' → ')}`
      : '路线已生成';
    element('routeStatus').textContent = orderMessage;

    element('directions').innerHTML = route.legs.map((leg, index) => {
      const path = leg.places.map((placeIndex) => placeNames[placeIndex]).join(' → ');
      return `<li><b>第 ${index + 1} 段</b>　${placeNames[leg.start]} → ${placeNames[leg.end]}<br><span class="hint">${path}<br>约 ${leg.distance} 米，${formatDuration(leg.time)}</span></li>`;
    }).join('');
    drawMap();
  }

  function planRoute() {
    state.start = Number(element('start').value);
    state.end = Number(element('end').value);
    state.routePlaces = [];

    const route = planner.planRoute({
      start: state.start,
      end: state.end,
      waypoints: state.waypoints,
      preference: state.mode,
      orderPreference: element('order').value,
      closedRoads: state.closedRoads
    });

    if (!route) {
      clearRouteResults('当前道路状态下无法规划完整路线，请恢复部分道路后重试。');
      return;
    }
    renderRoute(route);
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
        drawMap();
      });
    });
    element('searchResults').querySelectorAll('[data-end]').forEach((button) => {
      button.addEventListener('click', () => {
        state.end = Number(button.dataset.end);
        element('end').value = state.end;
        setPickMode('end');
        drawMap();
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
    drawMap();
    element('routeStatus').textContent = `已将${placeNames[index]}加入途经点。`;
  }

  function renderRoads() {
    element('roadSelect').innerHTML = roads.map((road) => {
      const status = state.closedRoads.has(road.key) ? ' · 已封闭' : '';
      return `<option value="${road.key}">${placeNames[road.from]} — ${placeNames[road.to]}（${road.distance} 米）${status}</option>`;
    }).join('');

    element('closedList').textContent = state.closedRoads.size
      ? `已封闭：${[...state.closedRoads].map((key) => {
        const road = roads.find((candidate) => candidate.key === key);
        return `${placeNames[road.from]}—${placeNames[road.to]}`;
      }).join('，')}`
      : '当前没有封闭道路。';
  }

  function updateRoadState(change) {
    state.routePlaces = [];
    element('routeStatus').textContent = '道路状态已更新，请重新查询路线。';
    change();
    renderRoads();
    drawMap();
  }

  function initializeControls() {
    ['start', 'end', 'via'].forEach(fillPlaceSelect);
    element('start').value = state.start;
    element('end').value = state.end;
    element('via').value = 7;

    element('start').addEventListener('change', (event) => {
      state.start = Number(event.target.value);
      setPickMode('start');
      drawMap();
    });
    element('end').addEventListener('change', (event) => {
      state.end = Number(event.target.value);
      setPickMode('end');
      drawMap();
    });
    element('plan').addEventListener('click', planRoute);
    element('addVia').addEventListener('click', () => addWaypoint(Number(element('via').value)));
    element('pickStart').addEventListener('click', () => setPickMode('start'));
    element('pickEnd').addEventListener('click', () => setPickMode('end'));
    element('pickVia').addEventListener('click', () => setPickMode('via'));
    element('search').addEventListener('input', renderSearch);

    element('modes').querySelectorAll('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        element('modes').querySelectorAll('[data-mode]').forEach((option) => {
          option.classList.toggle('active', option === button);
        });
        state.mode = button.dataset.mode;
        updateModeDescription();
      });
    });

    element('closeRoad').addEventListener('click', () => {
      const key = element('roadSelect').value;
      updateRoadState(() => state.closedRoads.add(key));
    });
    element('restoreRoad').addEventListener('click', () => {
      const key = element('roadSelect').value;
      updateRoadState(() => state.closedRoads.delete(key));
    });
    element('restoreAll').addEventListener('click', () => {
      updateRoadState(() => state.closedRoads.clear());
    });
  }

  function updateModeDescription() {
    const descriptions = {
      distance: '按较短步行距离规划。',
      time: '考虑通行速度和拥挤路段耗时，路线可能略长但更快。',
      accessible: '避开台阶路段，优先选择平缓通道。'
    };
    element('modeDescription').textContent = descriptions[state.mode];
  }

  function initialize() {
    initializeControls();
    renderDirectory();
    renderWaypoints();
    renderSearch();
    renderRoads();
    updateModeDescription();
    setPickMode('start');
    drawMap();
  }

  initialize();
})();
