import original from './original.js';

// Concept derived from the furnished west wing. The hall now terminates
// between the bedroom doors. Keep all coordinates in the Blender asset frame.
const excluded = new Set(['primary', 'suite']);
const beyondWing = (x, z) => x > 9.70 || (x > 7.70 && z > 4.32);
const outline = [
  ...original.outline.slice(0, 4), [9.80, 4.42], [7.80, 4.42], [7.80, 9.69],
  ...original.outline.slice(7),
];
const walls = original.walls.filter(({x1, z1, x2, z2, doorId}) =>
  !excluded.has(doorId) && !beyondWing(x1, z1) && !beyondWing(x2, z2));
walls.push({x1:7.70, z1:4.32, x2:7.70, z2:5.51, thickness:.20, kind:'wall'});
const structuralBays = original.structuralBays.filter(([, , x2, z2]) => !beyondWing(x2, z2));

const roomChanges = {
  hall:{look:[7.58,4.93], note:'过道北侧通向公卫和多功能房。南侧卧室和多功能房的入口相对。'},
  living:{note:'客厅开间约 5 米，与餐厅、阳台连通。沙发旁设书柜，电视墙下方是带照明的矮柜。'},
  balcony:{note:'阳台进深约 1.8 米，与客厅石材地面相接。西侧设储物柜，窗边留出休憩区。'},
  bed:{name:'卧室'},
};
const rooms = original.rooms.filter(room => !excluded.has(room.id))
  .map(({frame, ...room}) => ({...room, ...roomChanges[room.id]}));

// Reuse camera positions, but never associate this concept with survey footage.
const labels = {'at-study':'看向多功能房', 'shower-entry':'门框与北窗'};
const viewpoints = Object.fromEntries(rooms.map(({id}) => [id, original.viewpoints[id].map(
  ({alt, video, photo, sourceFov, roll, ...shot}) => ({
    ...shot, label:labels[shot.id] ?? shot.label, reference:false,
  }),
)]));

// Accept both glTF JSON nodes (build-time shader hints) and Three.js objects.
// Callers drop the whole subtree when its root is excluded. The shared finishes
// collection also contains tiles and ceiling lights without individual room IDs.
function includeFitting(node, parent) {
  const data = node.extras ?? node.userData;
  if (excluded.has(data?.room) || excluded.has(data?.roomSurface) || excluded.has(data?.doorId)) return false;
  const group = parent?.extras?.room ?? parent?.userData?.room;
  if (group === 'hall' && node.name === '主卧入门连向主卫的浅木饰面') return false;
  if (group !== 'finishes') return true;
  return !beyondWing(node.translation?.[0] ?? node.position?.x ?? 0, node.translation?.[2] ?? node.position?.z ?? 0);
}

export default {
  ...original,
  referenceSet:null,
  id:'compact', title:'两居概念户型', project:'概念设计', area:81,
  summary:'2 房 2 厅 1 卫', concept:true, styles:['modern','french','italian','luxe','oak','walnut'],
  overviewNote:'约 81 ㎡ 为模型外轮廓估算面积。客餐厅连接阳台，过道两侧分设卧室和带飘窗榻榻米的多功能房，共用一间公卫。',
  width:9.70, center:[4.65, 5.18],
  uploadOrder:original.uploadOrder.filter(id => !excluded.has(id)),
  outline, rooms, walls, structuralBays, viewpoints, includeFitting,
};
