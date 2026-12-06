// Metres. Drawing axis (598 px, 1160 px) is x=0/z=0. Drawing right and down are +x/+z.
export const width = 11.60;
export const depth = 10.60;
export const height = 2.75;
export const center = [5.65, 5.18];

const rect = (x1,z1,x2,z2) => [[x1,z1],[x2,z1],[x2,z2],[x1,z2]];
export const outline = [
  [-.18,-.10],[3.90,-.10],[3.90,1.61],[9.80,1.61],[9.80,2.80],
  [11.71,2.80],[11.71,9.69],[5.04,9.69],[5.04,10.57],[-.10,10.57],
  [-.10,4.2],[.30,4.2],[.30,3.15],[-.49,3.15],[-.49,1.70],[-.10,1.70],[-.10,.38],[-.18,.38],
];

export const rooms = [
  { id:'entry', name:'玄关', icon:'door', floor:'stone', shape:[[-.01,.10],[1.69,.10],[1.69,2.67],[.47,2.67],[.47,2.93],[-.29,2.93],[-.29,1.91],[-.01,1.91]], label:[.92,1.45], eye:[1.14,.49], look:[1.31,5.05], frame:10, note:'样板间以通顶玄关柜结合开放格。可用室内视角查看入户门和柜体之间的空间。' },
  { id:'kitchen', name:'厨房', icon:'cooking-pot', floor:'stone', shape:rect(1.71,.10,3.70,2.66), label:[2.77,1.30], eye:[1.98,2.35], look:[2.99,.43], frame:17, note:'按平面图布置 U 形台面。视频里的浅色柜面和黑框玻璃移门用于材质参考。' },
  { id:'dining', name:'餐厅', icon:'fork-knife', floor:'stone', shape:[[.47,2.67],[3.70,2.67],[3.70,4.30],[7.68,4.30],[7.68,5.49],[-.01,5.49],[-.01,4.42],[.47,4.42]], label:[2.42,3.74], eye:[2.47,5.33], look:[2.69,3.43], frame:14, note:'餐桌长边顺着墙，长凳贴东侧墙，两把布艺餐椅在通道一侧。' },
  { id:'living', name:'客厅', icon:'couch', floor:'stone', shape:rect(-.01,5.49,4.89,8.67), label:[2.37,7.16], eye:[1.78,4.04], look:[3.21,8.84], frame:30, note:'图示客厅开间 5.0 米，向阳台打开。实拍可对照沙发与双茶几，以及石材背景墙和发光矮柜。' },
  { id:'balcony', name:'阳台', icon:'sun', floor:'deck', shape:rect(.10,8.87,4.89,10.48), label:[2.44,9.68], eye:[2.63,9.16], look:[2.63,11.30], frame:41, note:'图示进深 1.8 米。按视频表现临外玻璃栏板，保留近窗视野与主通道。' },
  { id:'study', name:'多功能房', icon:'desk', floor:'wood', shape:rect(5.81,1.81,9.60,4.29), label:[7.82,3.00], eye:[7.15,4.02], look:[8.23,2.17], frame:53, note:'平面图为多功能房，视频称阳光房。补充视频确认了转角窗旁的床位、书桌和卷帘。' },
  { id:'bed', name:'次卧', icon:'bed', floor:'wood', shape:rect(5.10,5.58,7.60,8.68), label:[6.32,7.30], eye:[6.91,5.88], look:[6.23,8.81], frame:57, note:'参考补充视频还原窗边卧榻、带层板灯的书桌与浅木开放格。' },
  { id:'primary', name:'主卧', icon:'bed', floor:'wood', shape:[[7.79,4.44],[9.69,4.44],[9.69,5.56],[10.67,5.56],[10.67,5.88],[11.53,5.88],[11.53,9.48],[7.79,9.48]], label:[9.45,7.63], eye:[8.71,6.34], look:[10.17,8.48], frame:82, note:'视频中的转角窗沿床尾及窗边展开，可切换镜头查看布艺床品、满高衣柜和主卫入口。' },
  { id:'bath', name:'公卫', icon:'bathtub', floor:'tile', shape:rect(3.91,1.81,5.59,4.29), label:[4.77,3.22], eye:[5.23,4.08], look:[4.51,1.82], frame:49, note:'按图示从过道进入，淋浴靠窗。玻璃隔断和灰米色墙地面参考样板间。' },
  { id:'suite', name:'主卫', icon:'shower', floor:'tile', shape:rect(9.81,3.00,11.49,5.45), label:[10.66,4.32], eye:[10.18,5.21], look:[10.94,3.13], frame:66, note:'由主卧通道进入。淋浴、坐便和台盆沿窗侧及右侧布置。' },
];

export const roomById = Object.fromEntries(rooms.map(room => [room.id, room]));

// All wall segments are aligned to the drawing; their coordinates mark centre lines.
const wall = (x1,z1,x2,z2,kind='wall',thickness=.14) => ({x1,z1,x2,z2,kind,thickness});
const structure = (x1,z1,x2,z2,thickness=.20) => wall(x1,z1,x2,z2,'structure',thickness);
const opening = (x1,z1,x2,z2,kind,sill,top) => ({...wall(x1,z1,x2,z2,kind),sill,top});
const door=(x1,z1,x2,z2,hinge,angle)=>({...opening(x1,z1,x2,z2,'door'),hinge,angle});

export const walls = [
  structure(-.10,0,.55,0), door(.55,0,1.65,0,1,1.53),
  wall(1.65,0,2.24,0), structure(2.24,0,3.80,0),
  structure(0,0,0,.39), wall(0,.39,0,1.70), wall(0,1.78,-.40,1.78),
  wall(-.40,1.78,-.40,3.06), wall(-.40,3.06,.39,3.06), wall(.39,3.06,.39,4.27),
  wall(.39,4.27,0,4.27), structure(0,4.27,0,8.80),
  wall(1.80,0,1.80,.75), opening(1.80,.75,1.80,2.53,'sliding',.02,2.28),
  opening(1.80,2.61,3.80,2.61,'sliding',.02,2.40),
  structure(3.80,0,3.80,.75), opening(3.80,.75,3.80,1.59,'window',.98,2.32),
  structure(3.80,1.59,3.80,4.30), structure(3.80,1.70,4.55,1.70),
  opening(4.55,1.70,5.24,1.70,'window',1.34,2.31), structure(5.24,1.70,5.71,1.70),
  structure(5.71,1.70,5.71,4.30), wall(3.80,4.32,4.66,4.32),
  door(4.66,4.32,5.55,4.32,1,-1.51), wall(5.55,4.32,5.71,4.32),
  wall(5.71,1.70,6.39,1.70), opening(6.39,1.70,9.70,1.70,'window',.37,2.48),
  opening(9.70,1.70,9.70,2.89,'window',.37,2.48),
  structure(9.70,2.89,9.70,4.32), structure(5.71,4.32,6.39,4.32),
  door(6.39,4.32,7.45,4.32,-1,1.51), wall(7.45,4.32,9.70,4.32),
  door(7.70,4.43,8.71,4.43,-1,-1.50), wall(8.71,4.43,9.70,4.43),
  structure(9.70,2.89,10.15,2.89), opening(10.15,2.89,10.84,2.89,'window',1.30,2.35),
  structure(10.84,2.89,11.60,2.89), structure(11.60,2.89,11.60,5.61),
  door(9.70,4.44,9.70,5.38,1,-1.50), wall(9.70,5.52,10.69,5.52),
  structure(10.69,5.66,11.60,5.66,.34),
  wall(5.0,5.51,6.55,5.51), door(6.55,5.51,7.55,5.51,1,1.51), wall(7.55,5.51,7.70,5.51),
  wall(5.0,5.51,5.0,8.80), wall(7.70,5.51,7.70,6.88), structure(7.70,6.88,7.70,9.58),
  structure(0,8.80,.31,8.80), wall(.31,8.80,.75,8.80),
  opening(.75,8.80,4.70,8.80,'sliding',.015,2.48), wall(4.70,8.80,5.0,8.80),
  wall(0,8.80,0,10.48), opening(0,10.48,5.0,10.48,'rail',.10,1.46),
  opening(.40,10.48,4.67,10.48,'balcony-upper',1.46,2.43),
  opening(5.0,9.60,5.0,10.48,'rail',.10,1.14),
  structure(5.10,8.80,5.10,9.60,.34), structure(7.70,8.80,7.70,9.60,.30),
  opening(5.30,9.59,7.52,9.59,'window',.55,2.43),
  opening(7.85,9.59,11.60,9.59,'window',.38,2.48),
  opening(11.60,5.84,11.60,9.59,'window',.38,2.48),
];

export const structuralBays = [
  [5.30,8.69,7.54,9.59,.55],
  [7.85,8.72,11.52,9.59,.38],
  [10.69,5.86,11.52,8.72,.38],
  [5.84,1.80,9.60,2.59,.37],
  [8.82,2.59,9.60,3.39,.37],
];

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

// Camera starts are aligned by matching the major edges in the source images.
export const viewpoints = {
  living:[
    {id:'forward',label:'看向阳台',photo:'living',eye:[1.783,4.036],eyeHeight:1.622,look:[3.199,8.821],lookHeight:1.306,fov:85.07},
    {id:'wall',label:'电视背景墙',photo:'wall',eye:[3.448,6.723],eyeHeight:1.645,look:[.15,6.25],lookHeight:1.645,fov:85.71},
    {id:'reverse',label:'看向餐厅',alt:22,eye:[2.88,8.61],look:[2.70,3.90],lookHeight:1.13,fov:67},
  ],
  primary:[
    {id:'bay',label:'床铺与转角飘窗',alt:52,lookHeight:1.04,fov:69},
    {id:'headboard',label:'床头与衣柜',alt:58,eye:[10.49,7.35],look:[7.99,6.48],lookHeight:1.21,fov:67},
    {id:'closet',label:'衣柜与主卫入口',alt:61,eye:[9.87,7.45],look:[8.82,4.67],lookHeight:1.38,fov:65},
  ],
};


// Floor contacts estimated by back-projecting the HEIC photo to the plan's floor plane.
export const livingFurniture = {
  rug:[2.66,7.12],
  sofa:[4.27,7.04],
  lounge:[2.24,9.12],
  mainTable:[2.52,6.93],
  smallTable:[1.96,7.18],
  ottoman:[2.17,6.12],
  drinkTable:[1.65,9.18],
  easel:[3.18,9.66],
};
