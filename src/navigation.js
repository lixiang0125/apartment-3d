import { inside, rooms, walls } from './plan.js';

const radius = .17;
const maxStride = radius / 3;
const contactDistanceSquared = (radius - 1e-6) ** 2;
const portalKinds = new Set(['door', 'kitchen-track', 'sliding']);
const walkable = rooms.map(room => room.shape);
const obstacles = [];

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

// Trace the outside of the combined floor and doorway polygons. Adjacent floor
// finishes share an edge, so they must contribute no collider at that seam.
const coordinates = [0, 1].map(axis =>
  [...new Set(walkable.flatMap(shape => shape.map(point => point[axis])))].sort((a, b) => a - b));
for (const axis of [0, 1]) {
  const across = coordinates[axis];
  const along = coordinates[1 - axis];
  const point = (a, b) => axis === 0 ? [a, b] : [b, a];
  for (let i = 0; i < across.length; i++) {
    const fixed = across[i];
    const before = i === 0 ? fixed - 1 : (across[i - 1] + fixed) / 2;
    const after = i === across.length - 1 ? fixed + 1 : (across[i + 1] + fixed) / 2;
    let start;
    for (let j = 0; j < along.length; j++) {
      const end = along[j];
      const middle = (end + along[j + 1]) / 2;
      const boundary = j + 1 < along.length && onFloor(...point(before, middle)) !== onFloor(...point(after, middle));
      if (boundary) {
        start ??= end;
      } else if (start !== undefined) {
        obstacles.push(segment(...point(fixed, start), axis === 0 ? Math.PI / 2 : 0, end - start, 0));
        start = undefined;
      }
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

export function walkStep(x, z, dx, dz) {
  const strides = Math.ceil(Math.hypot(dx, dz) / maxStride);
  for (let i = 0; i < strides; i++) {
    const strideX = dx / strides;
    const strideZ = dz / strides;
    const next = moveAlongObstacles(x, z, strideX, strideZ);
    if (onFloor(...next)) [x, z] = next;
  }
  return [x, z];
}
