import original from './plans/original.js';
import compact from './plans/compact.js';

// The page selects one plan before the viewer, collision grid and occlusion
// tests are initialized. Blender's Node export always reads the first plan.
export const layouts = [original, compact].map(plan => {
  const roomById = Object.fromEntries(plan.rooms.map(room => [room.id, room]));
  const uploadOrder = plan.uploadOrder ?? plan.rooms.map(room => room.id);
  return {...plan, roomById, uploadOrder};
});

export function getLayout(id) {
  return layouts.find(layout => layout.id === id) ?? layouts[0];
}

export const activeLayout = getLayout(new URLSearchParams(globalThis.location?.search).get('layout'));
export const {
  width, depth, height, center, balconySun, livingWindowSun,
  outline, rooms, roomById, walls, structuralBays, viewpoints,
} = activeLayout;

export function inside(point, shape) {
  const [x,z] = point;
  let found = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax,az] = shape[i];
    const [bx,bz] = shape[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) found = !found;
  }
  return found;
}
