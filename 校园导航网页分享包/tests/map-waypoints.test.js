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
  }

  append(child) {
    this.children.push(child);
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  click() {
    this.listeners.click?.({ target: this });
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
require('../js/map.js');

test.beforeEach(() => {
  elements.clear();
  for (const id of elementIds) elements.set(id, new FakeElement(id));
  elements.get('order').value = 'fixed';
  elements.get('modes').children = ['distance', 'time', 'accessible'].map((mode) => {
    const button = new FakeElement();
    button.dataset.mode = mode;
    return button;
  });
  const app = require.resolve('../js/app.js');
  delete require.cache[app];
  require(app);
});

function mapPlace(index) {
  return elements.get('map').children.find((child) => {
    return child.attributes.class?.split(' ').includes('node')
      && child.attributes.transform === `translate(${CampusNavData.places[index].x},${CampusNavData.places[index].y})`;
  });
}

function chooseEndpoints(start, end) {
  elements.get('pickStart').click();
  mapPlace(start).click();
  elements.get('pickEnd').click();
  mapPlace(end).click();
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

test('map place labels use the webpage sequence instead of source-map numbers', () => {
  assert.match(mapPlace(0).innerHTML, /<title>北门<\/title>.*<text y="4">01<\/text>/);
  assert.match(mapPlace(8).innerHTML, /<title>人工智能与自动化学院楼<\/title>.*<text y="4">09<\/text>/);
  assert.match(mapPlace(24).innerHTML, /<title>展览馆、音乐厅与剧场<\/title>.*<text y="4">25<\/text>/);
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

test('road slope editor displays opposite directions and updates ride time', () => {
  chooseEndpoints(1, 14);
  elements.get('travelMode').change('bike');
  elements.get('plan').click();

  const { places } = CampusNavData;
  const road = elements.get('map').children.find(({ attributes }) => {
    return attributes.class?.split(' ').includes('main-road')
      && attributes.x1 === String(places[1].x) && attributes.x2 === String(places[14].x);
  });
  road.click();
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
  elements.get('travelMode').change('bike');
  elements.get('plan').click();

  elements.get('roadSelect').change('1-14');
  elements.get('roadDirection').change('forward');
  elements.get('closeRoad').click();
  assert.match(elements.get('closedList').textContent, /已封闭：西门 → 学生宿舍一区/);
  assert.match(elements.get('routeStatus').textContent, /无法沿可通行的大路/);
  assert.ok(elements.get('map').children.some(({ attributes }) => {
    return attributes.class === 'closure-indicator' && attributes['marker-end'];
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
