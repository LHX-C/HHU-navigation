const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');

class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.listeners = {};
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.activeClasses = new Set();
    this.classList = {
      toggle: (name, enabled) => {
        if (enabled) this.activeClasses.add(name);
        else this.activeClasses.delete(name);
      }
    };
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.activeClasses = new Set(String(value).split(/\s+/));
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      this.dataset[key] = String(value);
    }
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = children;
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  click() {
    this.listeners.click?.({ type: 'click', target: this, detail: 0 });
  }

  change(value) {
    this.value = String(value);
    this.listeners.change?.({ target: this });
  }

  get innerHTML() {
    return this.html;
  }

  set innerHTML(value) {
    this.html = value;
    this.children = [];
  }

  querySelectorAll(selector) {
    return selector === '[data-mode]' ? this.children : [];
  }
}

const page = readFileSync(require.resolve('../index.html'), 'utf8');
const elementIds = [...page.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);
const elements = new Map();
global.window = global;
global.document = {
  getElementById(id) {
    return elements.get(id) ?? null;
  },
  createElement: () => new FakeElement(),
  createElementNS: () => new FakeElement()
};

require('../js/data.js');
require('../js/routing.js');
require('../js/map-geometry.js');
require('../js/map-viewport.js');
require('../js/map.js');

function createModeButtons(groupId) {
  const group = page.match(new RegExp(
    '<([a-z]+)\\b[^>]*\\bid="' + groupId + '"[^>]*>([\\s\\S]*?)</\\1>'
  ));
  assert.ok(group, 'Missing mode group: ' + groupId);

  return [...group[2].matchAll(/<button\b([^>]*)>/g)].map(([, attributes]) => {
    const button = new FakeElement();
    button.dataset.mode = attributes.match(/\bdata-mode="([^"]+)"/)[1];
    button.setAttribute('aria-pressed', attributes.match(/\baria-pressed="([^"]+)"/)[1]);
    const classes = attributes.match(/\bclass="([^"]+)"/)?.[1].split(/\s+/) ?? [];
    button.classList.toggle('active', classes.includes('active'));
    return button;
  });
}

test.beforeEach(() => {
  elements.clear();
  for (const id of elementIds) elements.set(id, new FakeElement(id));
  for (const id of ['travelMode', 'modes', 'order']) {
    elements.get(id).children = createModeButtons(id);
  }
  const app = require.resolve('../js/app.js');
  delete require.cache[app];
  require(app);
});

function mapPlace(index) {
  return elements.get('map-places').children.find((child) => child.dataset.placeIndex === String(index));
}

function mapRoad(key) {
  return elements.get('map-roads').children.find((child) => child.dataset.roadKey === key);
}

function pathCoordinates(element) {
  return element.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
}

function chooseEndpoints(start, end) {
  elements.get('pickStart').click();
  mapPlace(start).click();
  elements.get('pickEnd').click();
  mapPlace(end).click();
}

function modeButton(groupId, mode) {
  const button = elements.get(groupId).children.find((option) => option.dataset.mode === mode);
  assert.ok(button, 'Missing mode button: ' + groupId + '/' + mode);
  return button;
}

function assertSelectedMode(groupId, mode) {
  for (const button of elements.get(groupId).children) {
    const selected = button.dataset.mode === mode;
    assert.equal(button.attributes['aria-pressed'], String(selected));
    assert.equal(button.activeClasses.has('active'), selected);
  }
}

test('map selection mode adds multiple valid waypoints and stays active', () => {
  elements.get('pickVia').click();
  mapPlace(8).click();
  mapPlace(5).click();

  assert.match(elements.get('viaChips').innerHTML, /人工智能与自动化学院楼/);
  assert.match(elements.get('viaChips').innerHTML, /公共教学楼/);
  assert.ok(elements.get('pickVia').activeClasses.has('pick-active'));
  assert.match(elements.get('mapStatus').textContent, /连续点击地图/);
});

test('every navigation place and road has its own named map target', () => {
  const { places, roads } = CampusNavData;
  assert.equal(elements.get('map-places').children.length, places.length);
  assert.equal(elements.get('map-roads').children.length, roads.length);
  places.forEach((place, index) => {
    const target = mapPlace(index);
    assert.ok(target.getAttribute('aria-label').includes(place.name));
    const shape = target.children.find((child) => child.activeClasses.has('place-shape'));
    assert.equal(shape.getAttribute('d'), CampusNavGeometry.placeShapes[index]);
    const number = target.children.find((child) => child.activeClasses.has('map-number'));
    assert.equal(number.textContent, String(index + 1).padStart(2, '0'));
  });
  roads.forEach((road) => {
    const target = mapRoad(road.key);
    const label = target.getAttribute('aria-label');
    assert.ok(label.includes(places[road.from].name) && label.includes(places[road.to].name));
    const outline = target.children.find((child) => child.activeClasses.has('road-target'));
    const drawn = pathCoordinates(outline);
    const points = CampusNavGeometry.roadShapes[road.key];
    const oriented = drawn[0] === points[0][0] && drawn[1] === points[0][1] ? points : points.slice().reverse();
    assert.deepEqual(drawn, oriented.flat());
  });
});

test('map selection rejects endpoints, duplicate waypoints, and more than five', () => {
  elements.get('pickVia').click();
  mapPlace(8).click();
  mapPlace(8).click();
  assert.match(elements.get('routeStatus').textContent, /不能与起终点相同或重复/);

  mapPlace(4).click();
  assert.match(elements.get('routeStatus').textContent, /不能与起终点相同或重复/);

  [5, 6, 7, 9].forEach((index) => mapPlace(index).click());
  const before = elements.get('viaChips').innerHTML;
  mapPlace(10).click();
  assert.equal(elements.get('viaChips').innerHTML, before);
  assert.match(elements.get('routeStatus').textContent, /最多添加 5 个/);
});

test('waypoint order buttons recalculate an existing route and keep one mode selected', () => {
  elements.get('pickVia').click();
  mapPlace(5).click();
  mapPlace(8).click();
  elements.get('plan').click();
  assertSelectedMode('order', 'fixed');
  assert.equal(elements.get('totalDistance').textContent, '1075 米');

  modeButton('order', 'auto').click();
  assertSelectedMode('order', 'auto');
  assert.equal(elements.get('totalDistance').textContent, '700 米');
  assert.match(elements.get('routeStatus').textContent, /人工智能与自动化学院楼 → 公共教学楼/);

  modeButton('order', 'fixed').click();
  assertSelectedMode('order', 'fixed');
  assert.equal(elements.get('totalDistance').textContent, '1075 米');
});

test('road slope editor displays opposite directions and updates ride time', () => {
  chooseEndpoints(1, 14);
  assertSelectedMode('travelMode', 'walk');
  modeButton('travelMode', 'bike').click();
  assertSelectedMode('travelMode', 'bike');
  elements.get('plan').click();

  mapRoad('1-14').click();
  assert.equal(elements.get('roadSelect').value, '1-14');
  assert.match(elements.get('slopeDirection').textContent, /西门 → 学生宿舍一区/);
  const flatTime = elements.get('walkingTime').textContent;

  elements.get('roadSlope').value = '10';
  elements.get('applySlope').click();
  assert.match(elements.get('roadDetails').textContent, /正向上坡 10%，反向下坡 10%/);
  assert.match(elements.get('directions').innerHTML, /大路 · 上坡 10%/);
  assert.equal(elements.get('travelTimeLabel').textContent, '骑行时间');
  assert.notEqual(elements.get('walkingTime').textContent, flatTime);

  elements.get('roadSlope').value = '31';
  elements.get('applySlope').click();
  assert.match(elements.get('roadStatus').textContent, /30% 之间/);
  assert.match(elements.get('roadDetails').textContent, /正向上坡 10%/);

  elements.get('restoreSlope').click();
  assert.equal(elements.get('walkingTime').textContent, flatTime);
});

test('a single-direction closure immediately reroutes and keeps the reverse direction available', () => {
  chooseEndpoints(1, 14);
  modeButton('travelMode', 'bike').click();
  elements.get('plan').click();

  elements.get('roadSelect').change('1-14');
  elements.get('roadDirection').change('forward');
  elements.get('closeRoad').click();
  assert.match(elements.get('closedList').textContent, /已封闭：西门 → 学生宿舍一区/);
  assert.match(elements.get('routeStatus').textContent, /无法沿可通行的大路/);
  assert.ok(elements.get('map-closures').children.some(({ attributes }) => {
    return attributes['data-road-key'] === '1-14' && attributes['marker-end'];
  }));

  chooseEndpoints(14, 1);
  assert.match(elements.get('routeStatus').textContent, /骑行路线已生成/);
  assert.match(elements.get('directions').innerHTML, /学生宿舍一区 → 西门/);

  elements.get('roadDirection').change('both');
  elements.get('closeRoad').click();
  assert.match(elements.get('closedList').textContent, /西门 ↔ 学生宿舍一区/);
  assert.match(elements.get('routeStatus').textContent, /无法沿可通行的大路/);
  elements.get('restoreAll').click();
  assert.match(elements.get('routeStatus').textContent, /骑行路线已生成/);
  assert.match(elements.get('closedList').textContent, /当前没有封闭道路/);
});

test('the teaching building to library closure arrow follows the signed direction of the road', () => {
  chooseEndpoints(5, 4);
  elements.get('plan').click();
  const route = elements.get('map-route').children.find((path) => path.dataset.roadKey === '4-5');
  const points = pathCoordinates(route);
  // The route follows the five points from the supplied map in either traversal direction.
  const fromLibrary = [708, 550, 680, 550, 671, 542, 671, 509, 679, 488];
  const fromTeaching = [679, 488, 671, 509, 671, 542, 680, 550, 708, 550];
  assert.deepEqual(points, points[0] === 708 ? fromLibrary : fromTeaching);

  elements.get('roadSelect').change('4-5');
  function arrowDirection(direction) {
    elements.get('roadDirection').change(direction);
    elements.get('closeRoad').click();
    const arrow = elements.get('map-closures').children.find((path) => {
      return path.dataset.roadKey === '4-5' && path.getAttribute('marker-end');
    });
    const coords = pathCoordinates(arrow);
    elements.get('restoreRoad').click();
    // Dot product against the vector from the teaching building entrance to the library entrance.
    return (coords.at(-2) - coords[0]) * (708 - 679) + (coords.at(-1) - coords[1]) * (550 - 488);
  }
  assert.ok(arrowDirection('forward') > 0);
  assert.ok(arrowDirection('reverse') < 0);
});

test('the administration to place 24 road follows its marked entrance', () => {
  chooseEndpoints(7, 24);
  elements.get('plan').click();
  assert.equal(elements.get('totalDistance').textContent, '130 米');
  const route = elements.get('map-route').children.find((path) => path.dataset.roadKey === '7-24');
  assert.ok(route);
  assert.deepEqual(pathCoordinates(route).slice(-2), [900, 712]);
  assert.deepEqual(CampusNavGeometry.roadShapes['7-24'].at(-1), CampusNavGeometry.roadShapes['4-24'].at(-1));
});
