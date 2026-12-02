const assert = require('node:assert/strict');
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

  querySelectorAll() {
    return [];
  }
}

const elements = new Map();
global.window = global;
global.document = {
  getElementById(id) {
    if (!elements.has(id)) {
      const item = new FakeElement(id);
      if (id === 'modes') {
        item.children = ['distance', 'time', 'accessible'].map((mode) => {
          const button = new FakeElement();
          button.dataset.mode = mode;
          return button;
        });
      }
      elements.set(id, item);
    }
    return elements.get(id);
  },
  createElement: () => new FakeElement(),
  createElementNS: () => new FakeElement()
};

require('../js/data.js');
require('../js/routing.js');
require('../js/map.js');
require('../js/app.js');

function mapPlace(index) {
  return elements.get('map').children.find((child) => {
    return child.attributes.class?.split(' ').includes('node')
      && child.attributes.transform === `translate(${CampusNavData.places[index].x},${CampusNavData.places[index].y})`;
  });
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

test('place selectors use the webpage sequence instead of source-map numbers', () => {
  assert.match(elements.get('start').innerHTML, /<option value="0">01 · 北门<\/option>/);
  assert.match(elements.get('start').innerHTML, /<option value="8">09 · 人工智能与自动化学院楼<\/option>/);
  assert.match(elements.get('start').innerHTML, /<option value="24">25 · 展览馆、音乐厅与剧场<\/option>/);
  assert.doesNotMatch(elements.get('start').innerHTML, /（.*?）/);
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
