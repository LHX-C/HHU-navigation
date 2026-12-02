const assert = require('node:assert/strict');
const test = require('node:test');

global.window = global;
require('../js/data.js');
require('../js/routing.js');

const { places, roads } = global.CampusNavData;
const planner = global.CampusNavRouting.createPlanner(places, roads);
const routeOptions = {
  start: 1,
  end: 4,
  waypoints: [],
  orderPreference: 'fixed',
  closedRoads: new Set()
};

function routeFor(preference) {
  return planner.planRoute({ ...routeOptions, preference });
}

test('each route preference chooses a distinct west gate to library path', () => {
  const distanceRoute = routeFor('distance');
  const timeRoute = routeFor('time');
  const accessibleRoute = routeFor('accessible');

  assert.ok(distanceRoute);
  assert.ok(timeRoute);
  assert.ok(accessibleRoute);
  assert.notDeepEqual(distanceRoute.places, timeRoute.places);
  assert.notDeepEqual(distanceRoute.places, accessibleRoute.places);
  assert.notDeepEqual(timeRoute.places, accessibleRoute.places);
});

test('the faster route can be longer while taking less estimated time', () => {
  const distanceRoute = routeFor('distance');
  const timeRoute = routeFor('time');

  assert.ok(timeRoute.distance > distanceRoute.distance);
  assert.ok(timeRoute.walkingSeconds < distanceRoute.walkingSeconds);
});

test('the level route avoids roads marked with steps', () => {
  const accessibleRoute = routeFor('accessible');
  const roadsByKey = new Map(roads.map((road) => [road.key, road]));

  for (let index = 0; index < accessibleRoute.places.length - 1; index += 1) {
    const first = accessibleRoute.places[index];
    const second = accessibleRoute.places[index + 1];
    const key = first < second ? `${first}-${second}` : `${second}-${first}`;
    assert.equal(roadsByKey.get(key).stairs, false);
  }
});

test('the level route remains available between every place', () => {
  for (let start = 0; start < places.length; start += 1) {
    for (let end = 0; end < places.length; end += 1) {
      const route = planner.planRoute({
        ...routeOptions,
        start,
        end,
        preference: 'accessible'
      });
      assert.ok(route, `No level route from ${places[start].name} to ${places[end].name}`);
    }
  }
});

test('the requested campus destinations have direct walking links', () => {
  const directLinks = [
    [4, 8],
    [6, 21],
    [7, 3],
    [12, 11]
  ];

  directLinks.forEach(([start, end]) => {
    const route = planner.planRoute({
      ...routeOptions,
      start,
      end,
      preference: 'distance'
    });
    assert.deepEqual(route.places, [start, end]);
  });
});

test('slope overrides give opposite grades and change which direction takes the direct road', () => {
  const sample = global.CampusNavRouting.createPlanner([{}, {}, {}], [
    { from: 0, to: 1, key: '0-1', distance: 100, grade: 0, isMainRoad: true },
    { from: 0, to: 2, key: '0-2', distance: 60, grade: 0, isMainRoad: true },
    { from: 2, to: 1, key: '1-2', distance: 60, grade: 0, isMainRoad: true }
  ]);
  const slopeOverrides = new Map([['0-1', 0.20]]);
  for (const travelMode of ['walk', 'bike']) {
    const query = { travelMode, slopeOverrides };
    const uphill = sample.planRoute({ ...query, start: 0, end: 1, preference: 'distance' });
    const downhill = sample.planRoute({ ...query, start: 1, end: 0, preference: 'time' });
    assert.equal(uphill.distance, downhill.distance);
    assert.equal(uphill.legs[0].edges[0].grade, 0.20);
    assert.equal(downhill.legs[0].edges[0].grade, -0.20);
    assert.ok(uphill.travelSeconds > downhill.travelSeconds);
    assert.deepEqual(sample.planRoute({ ...query, start: 0, end: 1, preference: 'time' }).places, [0, 2, 1]);
    assert.deepEqual(downhill.places, [1, 0]);
  }
});

test('cycling uses only main roads for every preference and when automatically ordering waypoints', () => {
  for (const preference of ['distance', 'time', 'accessible']) {
    const route = planner.planRoute({ ...routeOptions, travelMode: 'bike', preference });
    assert.ok(route.distance > routeFor('distance').distance);
    assert.ok(route.legs.flatMap((leg) => leg.edges).every((edge) => edge.isMainRoad && !edge.stairs));
  }
  const route = planner.planRoute({
    ...routeOptions, travelMode: 'bike', preference: 'time', orderPreference: 'auto', waypoints: [19, 5],
    closedRoads: new Set(['1>14'])
  });
  assert.equal(route, null, 'cycling must not use a side road when the only main-road exit is closed');

  const openRoute = planner.planRoute({
    ...routeOptions, travelMode: 'bike', preference: 'time', orderPreference: 'auto', waypoints: [19, 5]
  });
  assert.deepEqual([...openRoute.waypoints].sort((a, b) => a - b), [5, 19]);
  assert.ok(openRoute.legs.flatMap((leg) => leg.edges).every((edge) => edge.isMainRoad));
});

test('directed closures block just the selected direction while a full closure blocks both', () => {
  const query = { ...routeOptions, start: 1, end: 14, travelMode: 'bike', preference: 'distance' };
  const closedRoads = new Set(['1>14']);
  assert.equal(planner.planRoute({ ...query, closedRoads }), null);
  assert.deepEqual(planner.planRoute({ ...query, start: 14, end: 1, closedRoads }).places, [14, 1]);
  closedRoads.add('14>1');
  assert.equal(planner.planRoute({ ...query, start: 14, end: 1, closedRoads }), null);
  closedRoads.clear();
  assert.deepEqual(planner.planRoute({ ...query, closedRoads }).places, [1, 14]);
});
