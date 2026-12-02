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
