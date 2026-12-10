import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkStep } from '../src/navigation.js';
import { viewpoints } from '../src/plan.js';

function walk(from, to, steps = 100) {
  const [dx, dz] = to.map((value, axis) => (value - from[axis]) / steps);
  let position = from;
  for (let step = 0; step < steps; step++) {
    position = walkStep(...position, dx, dz);
  }
  return position;
}

const passages = [
  ['entry and dining room', [1.2, 2.25], [1.2, 3.25]],
  ['entry and kitchen', [1.25, 1.7], [2.46, 1.7]],
  ['kitchen and dining room', [2.55, 2.20], [2.55, 3.34]],
  ['dining room and living room', [1.4, 4.83], [1.4, 6.30]],
  ['living room and balcony', [2.70, 8.17], [2.70, 9.30]],
  ['dining room and hallway', [3.10, 4.93], [4.88, 4.93]],
  ['hallway and common bathroom', [5.14, 4.9], [5.14, 3.75]],
  ['hallway and study', [7.04, 4.95], [7.04, 3.68]],
  ['hallway and secondary bedroom', [7.09, 4.96], [7.09, 6.04]],
  ['hallway and primary bedroom', [7.10, 4.95], [8.56, 4.95]],
  ['primary bedroom and ensuite', [9.071, 4.88], [10.56, 4.88]],
  ['entry camera approach and entry', [1.12, -.24], [1.12, .72]],
];

for (const [name, first, second] of passages) {
  test(`walk both ways between ${name}`, () => {
    for (const [from, to] of [[first, second], [second, first]]) {
      const [x, z] = walk(from, to);
      assert.ok(Math.hypot(x - to[0], z - to[1]) < .001, JSON.stringify({from, to, x, z}));
    }
  });
}

test('walls, glazing, and the study cabinet still limit movement', () => {
  assert.ok(walk([3.25, 3.56], [4.27, 3.56])[0] < 3.7);
  assert.ok(walk([2.7, 9.95], [2.7, 10.7])[1] < 10.3);
  const [x] = walk([7.04, 3.74], [6.13, 3.74]);
  assert.ok(x > 6.51 && x < 6.53);
});

test('a diagonal movement can slide along a wall', () => {
  const [x, z] = walkStep(.29, 6.45, -.04, .04);
  assert.ok(Math.abs(x - .27) < 1e-6);
  assert.ok(Math.abs(z - 6.49) < 1e-6);
});

test('a glancing approach slides around a door frame and crosses the threshold', () => {
  for (const [from, to] of [[[4.85, 4.86], [4.85, 3.79]], [[4.85, 3.79], [4.85, 4.86]]]) {
    const [x, z] = walk(from, to);
    assert.ok(x >= 4.87 && x < 4.96, JSON.stringify({from, x, z}));
    assert.ok(Math.abs(z - to[1]) < .15, JSON.stringify({from, x, z}));
  }
});

test('a glancing approach slides past the open entry door into the kitchen', () => {
  const [x, z] = walk([1.17, 1.16], [2.38, 1.16]);
  assert.ok(x > 2.17 && z >= 1.16 && z < 1.30, JSON.stringify({x, z}));
});

test('walking from the kitchen clears the corner beside the open entry door', () => {
  for (const z of [.91, 1.072]) {
    const [x, finalZ] = walk([2.14, z], [.67, z - .235]);
    assert.ok(x < 1.2 && finalZ > 1, JSON.stringify({x, finalZ}));
  }
});

test('a diagonal approach clears the hallway side of the bathroom door frame', () => {
  const [x, z] = walk([5.414, 4.66], [5.929, 3.19]);
  assert.ok(x < 5.55 && z < 3.75, JSON.stringify({x, z}));
});

test('walking near the inside corner crosses from the entry to the dining room', () => {
  const [x, z] = walk([.53, 2.35], [.53, 3.85]);
  assert.ok(x >= .63 && z > 3.45, JSON.stringify({x, z}));
});

test('walking near the inside corner crosses from the dining room to the hallway', () => {
  const [x, z] = walk([3.10, 4.49], [4.90, 4.49]);
  assert.ok(x > 4.55 && z > 4.49, JSON.stringify({x, z}));
});

const cornerApproaches = [
  ['diagonally from the entry to the dining room', [.897, 2.20], [-.52, 3.62], ([x, z]) => x > .60 && z > 3.16],
  ['past the tip of the entry door into the kitchen', [1.33, .902], [2.95, .902], ([x, z]) => x > 2.3 && z > 1.07],
  ['along the dining wall into the hallway', [3.06, 4.35], [4.85, 4.35], ([x, z]) => x > 4.56 && z > 4.49],
  ['diagonally from the hallway to the living room', [4.65, 4.98], [6.06, 6.39], ([x, z]) => x < 4.75 && z > 6.02],
  ['beside the balcony frame from the living room', [.71, 8.30], [.71, 9.66], ([x, z]) => x > .90 && z > 9.27],
  // Start just outside the now full-depth balcony cabinet and brush the same jamb.
  ['beside the balcony frame from the balcony', [.938, 9.19], [.904, 7.81], ([x, z]) => x > .90 && z < 8.20],
  ['diagonally past the study door to the primary bedroom', [7.28, 4.72], [8.83, 3.17], ([x]) => x > 7.98],
  ['diagonally around the secondary bedroom jamb', [7.256, 5.09], [8.53, 6.91], ([x, z]) => x < 7.45 && z > 6.23],
];

for (const [name, from, to, crossed] of cornerApproaches) {
  test(`hold movement ${name}`, () => {
    for (const steps of [27, 65, 130]) {
      const actual = walk(from, to, steps);
      assert.ok(crossed(actual), JSON.stringify({steps, actual}));
    }
  });
}

test('walking directly into the wall away from an opening remains blocked', () => {
  const [x, z] = walk([.35, 8.25], [.35, 9.40]);
  assert.ok(x < .50 && z < 8.57, JSON.stringify({x, z}));
});

test('the west balcony cabinet blocks entry into its footprint without narrowing the portal', () => {
  const stop = walk([1.20, 9.53], [.24, 9.53]);
  assert.ok(stop[0] > .931 && stop[0] < .95, JSON.stringify(stop));
  const through = walk([1.10, 8.35], [1.10, 9.51]);
  assert.ok(through[1] > 9.40, JSON.stringify(through));
});

test('a large movement cannot tunnel through a closed partition', () => {
  const [x, z] = walkStep(2.9, 3.65, 2, 0);
  assert.ok(x > 3.31 && x < 3.54, JSON.stringify({x, z}));
  assert.equal(z, 3.65);
});

test('every calibrated camera can take a step', () => {
  const steps = [[.04, 0], [-.04, 0], [0, .04], [0, -.04]];
  for (const [room, shots] of Object.entries(viewpoints)) {
    for (const {id, eye: [x, z]} of shots) {
      assert.ok(steps.some(([dx, dz]) => {
        const [nextX, nextZ] = walkStep(x, z, dx, dz);
        return x !== nextX || z !== nextZ;
      }), `${room}/${id}`);
    }
  }
});
