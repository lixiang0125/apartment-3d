import { inside, rooms, walls } from './plan.js';

const radius = .17;
const maxStride = radius / 3;
const contactDistanceSquared = (radius - 1e-6) ** 2;
const portalKinds = new Set(['door', 'kitchen-track', 'sliding']);
const walkable = rooms.map(room => room.shape);
// Fixed cabinet footprints: the study low cabinet and the deep west balcony cabinet.
const obstacles = [
  segment(6.074, 2.384, Math.PI / 2, 1.646, .543),
  segment(.418, 8.886, Math.PI / 2, 1.467, .692),
];
const openings = [];

function segment(x, z, heading, length, thickness) {
  return {x, z, cos: Math.cos(heading), sin: Math.sin(heading), length, halfWidth: thickness / 2};
}

for (const wall of walls) {
  const {x1, z1, x2, z2, thickness, kind, hinge, angle, withLeaf} = wall;
  const heading = Math.atan2(z2 - z1, x2 - x1);
  const length = Math.hypot(x2 - x1, z2 - z1);
  const edge = segment(x1, z1, heading, length, thickness);
  if (!portalKinds.has(kind)) {
    obstacles.push(edge);
    continue;
  }
  openings.push({...edge, hasJambs: kind === 'door'});

  // Finish-floor polygons end at the wall faces. Cover the gap only at openings.
  const depth = z1 === 0 && z2 === 0 ? .52 : thickness / 2 + .12;
  const offsetX = (z2 - z1) / length * depth;
  const offsetZ = (x2 - x1) / length * depth;
  walkable.push([
    [x1 + offsetX, z1 - offsetZ], [x2 + offsetX, z2 - offsetZ],
    [x2 - offsetX, z2 + offsetZ], [x1 - offsetX, z1 + offsetZ],
  ]);

  if (kind !== 'door') continue;
  obstacles.push(segment(x1, z1, heading, .044, .15));
  obstacles.push(segment(x2, z2, heading + Math.PI, .044, .15));
  if (!withLeaf) continue;
  const hingeOffset = hinge === 1 ? length - .034 : .034;
  const leafHeading = heading - angle + (hinge === 1 ? Math.PI : 0);
  obstacles.push(segment(x1 + edge.cos * hingeOffset, z1 + edge.sin * hingeOffset,
    leafHeading, length - .07, .038));
}

function onFloor(x, z) {
  const point = [x, z];
  return walkable.some(shape => inside(point, shape));
}

function floorRoom(point) {
  return rooms.find(room => inside(point, room.shape));
}

// Trace the edge of the combined floor. Keep the seams between openly connected
// rooms as passages too, so the same corner assistance works without a door frame.
const coordinates = [0, 1].map(axis =>
  [...new Set(walkable.flatMap(shape => shape.map(point => point[axis])))].sort((a, b) => a - b));
for (const axis of [0, 1]) {
  const across = coordinates[axis];
  const along = coordinates[1 - axis];
  const point = (a, b) => axis === 0 ? [a, b] : [b, a];
  const parallelWalls = walls.map(({x1, z1, x2, z2, thickness}) => axis === 0
    ? [x1, x2, z1, z2, thickness] : [z1, z2, x1, x2, thickness])
    .filter(([first, last]) => first === last);
  for (let i = 0; i < across.length; i++) {
    const fixed = across[i];
    const before = i === 0 ? fixed - 1 : (across[i - 1] + fixed) / 2;
    const after = i === across.length - 1 ? fixed + 1 : (across[i + 1] + fixed) / 2;
    const nearbyWalls = parallelWalls.filter(([wall, , , , thickness]) =>
      Math.abs(wall - fixed) <= thickness / 2 + .05);
    let start, run;
    for (let j = 0; j < along.length; j++) {
      const end = along[j];
      let edge;
      if (j + 1 < along.length) {
        const middle = (end + along[j + 1]) / 2;
        const first = point(before, middle);
        const second = point(after, middle);
        const onFirst = onFloor(...first);
        const onSecond = onFloor(...second);
        if (onFirst !== onSecond) {
          edge = obstacles;
        } else if (onFirst && onSecond) {
          const firstRoom = floorRoom(first);
          const secondRoom = floorRoom(second);
          if (firstRoom && secondRoom && firstRoom !== secondRoom &&
              !nearbyWalls.some(([, , low, high]) => middle > Math.min(low, high) && middle < Math.max(low, high))) {
            edge = openings;
          }
        }
      }
      if (edge === run) continue;
      if (run && (run === obstacles || end - start > radius * 2)) {
        run.push(segment(...point(fixed, start), axis === 0 ? Math.PI / 2 : 0, end - start, 0));
      }
      start = end;
      run = edge;
    }
  }
}

function moveAlongObstacles(x, z, dx, dz) {
  let nextX = x + dx;
  let nextZ = z + dz;
  // A frame and its adjoining wall can overlap. Resolve their contacts together.
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const {x: edgeX, z: edgeZ, cos, sin, length, halfWidth} of obstacles) {
      const offsetX = nextX - edgeX;
      const offsetZ = nextZ - edgeZ;
      const along = offsetX * cos + offsetZ * sin;
      const across = offsetZ * cos - offsetX * sin;
      const endGap = along - Math.max(0, Math.min(length, along));
      const sideGap = across - Math.max(-halfWidth, Math.min(halfWidth, across));
      const distanceSquared = endGap * endGap + sideGap * sideGap;
      if (distanceSquared >= contactDistanceSquared) continue;
      if (distanceSquared === 0) return [x, z];

      // Remove penetration along the normal so movement follows the wall or jamb.
      const correction = radius / Math.sqrt(distanceSquared) - 1;
      nextX += (endGap * cos - sideGap * sin) * correction;
      nextZ += (endGap * sin + sideGap * cos) * correction;
      touched = true;
    }
    if (!touched) return [nextX, nextZ];
  }
  return [x, z];
}

function slideIntoOpening(x, z, dx, dz, next) {
  const stride = Math.hypot(dx, dz);
  for (const {x: edgeX, z: edgeZ, cos, sin, length, halfWidth, hasJambs} of openings) {
    const across = (z - edgeZ) * cos - (x - edgeX) * sin;
    const crossing = dz * cos - dx * sin;
    const direction = Math.sign(crossing);
    if (Math.abs(across) > radius * 3 || direction * across > radius + halfWidth ||
        Math.abs(crossing) < .5 * stride) continue;
    const progress = (next[1] - z) * cos - (next[0] - x) * sin;
    if (progress * direction >= Math.abs(crossing) / 2) continue;

    const along = (x - edgeX) * cos + (z - edgeZ) * sin;
    const strafe = dx * cos + dz * sin;
    const aim = along - across * strafe / crossing;
    const near = (position, margin) => position >= -margin && position <= length + margin;
    if (!near(along, radius * 2) || (!near(along, radius) && !near(aim, radius))) continue;
    // Keep angled movement around a swinging leaf unless it has effectively stopped.
    const direct = hasJambs && Math.abs(across) <= radius * 2.2 && direction * across <= radius &&
      Math.abs(crossing) >= .75 * stride && near(along, 0);
    if (hasJambs && !direct && (direction * across > 0 ||
        Math.hypot(next[0] - x, next[1] - z) > stride * .2)) continue;
    // Keep the camera clear of the frame or corner while finishing the crossing.
    const margin = Math.min(radius * 2.4, length / 2);
    const correction = Math.max(margin, Math.min(length - margin, along)) - along;
    if (Math.abs(correction) < 1e-6 || (hasJambs && !direct &&
        Math.sign(correction) * strafe < 0 && !near(aim, radius * .65))) continue;
    const speed = direct ? Math.abs(crossing) : stride;
    const slide = Math.sign(correction) * Math.min(Math.abs(correction), speed);
    const scale = speed / Math.hypot(crossing, slide);
    const guided = moveAlongObstacles(x, z, (slide * cos - crossing * sin) * scale,
      (slide * sin + crossing * cos) * scale);
    const shift = (guided[0] - (direct ? next[0] : x)) * cos + (guided[1] - (direct ? next[1] : z)) * sin;
    if (shift * Math.sign(correction) > (direct ? 0 : Math.abs(slide) * .25) && onFloor(...guided)) return guided;
    if (direct) continue;

    // An open door leaf and its frame can block both components of a diagonal
    // stride. Step along the frame first and use the next stride to advance.
    const sideways = moveAlongObstacles(x, z, slide * cos, slide * sin);
    const sideShift = (sideways[0] - x) * cos + (sideways[1] - z) * sin;
    if (sideShift * Math.sign(correction) > Math.abs(slide) * .25 && onFloor(...sideways)) return sideways;
  }
  return next;
}

export function walkStep(x, z, dx, dz) {
  const strides = Math.ceil(Math.hypot(dx, dz) / maxStride);
  for (let i = 0; i < strides; i++) {
    const strideX = dx / strides;
    const strideZ = dz / strides;
    let next = moveAlongObstacles(x, z, strideX, strideZ);
    if (!onFloor(...next)) next = [x, z];
    if (next[0] !== x + strideX || next[1] !== z + strideZ) {
      next = slideIntoOpening(x, z, strideX, strideZ, next);
    }
    [x, z] = next;
  }
  return [x, z];
}
