import { inside, rooms, walls } from './plan.js';

const radius = .17;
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
  const offsetX = edge.sin * depth;
  const offsetZ = edge.cos * depth;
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

function canStandAt(x, z) {
  if (!onFloor(x, z) || !onFloor(x - radius, z) || !onFloor(x + radius, z) ||
      !onFloor(x, z - radius) || !onFloor(x, z + radius)) return false;

  return obstacles.every(edge => {
    const xOffset = x - edge.x;
    const zOffset = z - edge.z;
    const along = xOffset * edge.cos + zOffset * edge.sin;
    const across = Math.abs(zOffset * edge.cos - xOffset * edge.sin);
    const endGap = Math.max(0, -along, along - edge.length);
    const sideGap = Math.max(0, across - edge.halfWidth);
    return endGap * endGap + sideGap * sideGap >= radius * radius;
  });
}

export function walkStep(x, z, dx, dz) {
  if (dx && canStandAt(x + dx, z)) x += dx;
  if (dz && canStandAt(x, z + dz)) z += dz;
  return [x, z];
}
