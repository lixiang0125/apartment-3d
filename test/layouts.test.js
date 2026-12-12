import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as plan from '../src/plan.js';

const {layouts, getLayout, inside} = plan;
const original = getLayout('original');
const compact = getLayout('compact');

test('the Blender export and invalid links resolve to the surveyed plan', () => {
  assert.equal(plan.activeLayout, original);
  for (const id of [null, '', 'missing', '__proto__']) assert.equal(getLayout(id), original);
  const data = JSON.parse(JSON.stringify(plan));
  for (const key of ['width', 'depth', 'height', 'center', 'outline', 'rooms', 'walls',
                     'structuralBays', 'roomById', 'viewpoints', 'balconySun', 'livingWindowSun']) {
    assert.equal(plan[key], original[key], key);
  }
  assert.equal(data.rooms.length, 11);
  assert.equal(data.viewpoints.living[0].photo, 'living');
  assert.ok(data.walls.some(wall => wall.doorId === 'primary'));
});

test('each plan supplies its own room index, camera presets, styles and warmup order', () => {
  assert.equal(new Set(layouts.map(layout => layout.id)).size, layouts.length);
  for (const layout of layouts) {
    assert.equal(layout.roomById[layout.defaultRoom]?.id, layout.defaultRoom);
    assert.ok(layout.styles.length > 0);
    assert.equal(new Set(layout.styles).size, layout.styles.length);
    const ids = layout.rooms.map(room => room.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual([...layout.uploadOrder].sort(), [...ids].sort());
    for (const room of layout.rooms) {
      assert.equal(layout.roomById[room.id], room);
      assert.ok(inside(room.label, room.shape), room.id);
      assert.ok(inside(room.label, layout.outline), room.id);
      assert.ok(layout.viewpoints[room.id]?.length || (room.eye && room.look), room.id);
    }
    for (const id of Object.keys(layout.viewpoints)) assert.ok(ids.includes(id), id);
  }
});

test('the compact shell, measurement boundary and references exclude the east suite', () => {
  assert.equal(compact.id, 'compact');
  assert.equal(compact.rooms.length, 9);
  const area = compact.outline.reduce((sum, [x, z], index, points) => {
    const [x2, z2] = points[(index + 1) % points.length];
    return sum + (x * z2 - x2 * z) / 2;
  }, 0);
  assert.equal(Math.round(Math.abs(area)), compact.area);
  for (const room of ['suite', 'primary']) {
    assert.equal(compact.roomById[room], undefined);
    assert.ok(!compact.walls.some(wall => wall.doorId === room));
    assert.equal(inside(original.roomById[room].label, compact.outline), false);
  }
  for (const [x1, z1, x2, z2] of compact.structuralBays) {
    assert.ok(inside([(x1 + x2) / 2, (z1 + z2) / 2], compact.outline));
  }
  for (const room of compact.rooms) {
    assert.equal(room.frame, undefined);
    for (const shot of compact.viewpoints[room.id]) {
      assert.equal(shot.reference, false);
      assert.ok(!shot.photo && !shot.video && !shot.alt);
    }
  }
});

test('compact glTF and Three.js filters agree on room surfaces, frames, lighting and cabinetry', () => {
  const glb = readFileSync(new URL('../src/media/apartment-fittings.glb', import.meta.url));
  const {nodes, scenes, scene = 0} = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  const surfaces = [], doors = [];
  function visit(id, parent, parentObject) {
    const node = nodes[id], {name, extras = {}, translation = [0, 0, 0]} = node;
    const object = {name, userData:extras, position:{x:translation[0], z:translation[2]}};
    const include = compact.includeFitting(node, parent);
    assert.equal(compact.includeFitting(object, parentObject), include, name);
    if (!include) return;
    if (extras.roomSurface) surfaces.push(extras.roomSurface);
    if (extras.doorId) doors.push(extras.doorId);
    for (const key of ['room', 'lightingRoom', 'mirrorRoom']) {
      assert.ok(!['primary','suite'].includes(extras[key]), name);
    }
    assert.notEqual(name, '主卧入门连向主卫的浅木饰面');
    if (parentObject?.userData.room === 'finishes') {
      assert.ok(inside([translation[0], translation[2]], compact.outline), name);
    }
    for (const child of node.children ?? []) visit(child, node, object);
  }
  for (const root of scenes[scene].nodes) visit(root);
  assert.deepEqual(surfaces.sort(), compact.rooms.map(room => room.id).sort());
  assert.deepEqual(doors.sort(), compact.walls.map(wall => wall.doorId).filter(Boolean).sort());
});

test('a compact link builds collision and culling maps for the closed hallway', () => {
  // A fresh module graph matches an offline page opened directly by URL.
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    globalThis.location = new URL('file:///viewer.html?layout=compact&style=oak');
    const {activeLayout, viewpoints} = await import('./src/plan.js');
    const {walkStep} = await import('./src/navigation.js');
    const {hiddenByWall} = await import('./src/render-batches.js');
    assert.equal(activeLayout.id, 'compact');
    assert.ok(walkStep(7.1, 4.95, 1.6, 0)[0] < 7.6);
    assert.ok(walkStep(7.02, 4.93, 0, -1.5)[1] < 4);
    assert.ok(walkStep(7.05, 4.95, 0, 1.2)[1] > 6);
    assert.ok(walkStep(5.14, 4.95, 0, -1.2)[1] < 4);
    assert.ok(hiddenByWall({min:{x:8,y:0,z:4.85},max:{x:8.4,y:1,z:5}}, {x:7.1,z:4.95}));
    for (const {id, eye:[x,z]} of Object.values(viewpoints).flat()) {
      assert.ok([[.04,0],[-.04,0],[0,.04],[0,-.04]].some(([dx,dz]) => {
        const [a,b] = walkStep(x,z,dx,dz);
        return x !== a || z !== b;
      }), id);
    }
  `], {cwd:new URL('../', import.meta.url)});
});
