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
  { id:'entry', name:'玄关', icon:'door', floor:'stone', shape:[[-.01,.10],[1.69,.10],[1.69,2.67],[.47,2.67],[.47,2.93],[-.29,2.93],[-.29,1.91],[-.01,1.91]], label:[.92,1.45], eye:[1.14,.49], look:[1.31,5.05], frame:10, note:'入户门向内开，西侧是通顶鞋柜和石材开放格，可从门口或柜前看。' },
  { id:'kitchen', name:'厨房', icon:'cooking-pot', floor:'stone', shape:rect(1.71,.10,3.70,2.66), label:[2.77,1.30], eye:[1.98,2.35], look:[2.99,.43], frame:17, note:'U 形台面沿北、东、南布置，灶具靠北墙，水槽在东窗下，朝餐厅的一侧是石材半岛。' },
  { id:'dining', name:'餐厅', icon:'fork-knife', floor:'stone', shape:[[.47,2.67],[3.70,2.67],[3.70,5.49],[-.01,5.49],[-.01,4.42],[.47,4.42]], label:[2.42,3.74], eye:[2.47,5.33], look:[2.69,3.43], frame:14, note:'餐桌长边顺着墙，长凳贴东侧墙，两把布艺餐椅在通道一侧。' },
  { id:'hall', name:'卧室过道', icon:'door-open', floor:'stone', shape:rect(3.70,4.39,7.69,5.49), label:[5.73,4.91], eye:[3.62,4.96], look:[8.53,4.93], note:'沿石材地面依次经过公卫和多功能房。过道尽端的入门朝向与主卧、主卫相连。' },
  { id:'living', name:'客厅', icon:'couch', floor:'stone', shape:rect(-.01,5.49,4.89,8.67), label:[2.37,7.16], eye:[1.78,4.04], look:[3.21,8.84], frame:30, note:'图示客厅开间 5.0 米，向阳台打开。实拍可对照沙发与双茶几，以及石材背景墙和发光矮柜。' },
  { id:'balcony', name:'阳台', icon:'sun', floor:'deck', shape:rect(.10,8.87,4.89,10.48), label:[2.44,9.68], eye:[2.63,9.16], look:[2.63,11.30], frame:41, note:'图示进深 1.8 米。按视频表现临外玻璃栏板，保留近窗视野与主通道。' },
  { id:'study', name:'多功能房', icon:'desk', floor:'bedroom', shape:rect(5.81,1.81,9.60,4.29), label:[7.82,3.00], eye:[7.15,4.02], look:[8.23,2.17], frame:53, note:'平面图为多功能房，视频称阳光房。东墙靠床头，床尾朝书桌，西侧为带挂杆和下柜的开放衣帽区。' },
  { id:'bed', name:'次卧', icon:'bed', floor:'bedroom', shape:rect(5.10,5.58,7.60,8.68), label:[6.32,7.30], eye:[6.91,5.88], look:[6.23,8.81], frame:57, note:'卧榻占据南窗凹位，西侧连续书桌和书架，床前留出绘画区和入门通道。' },
  { id:'primary', name:'主卧', icon:'bed', floor:'bedroom', shape:[[7.79,4.44],[9.69,4.44],[9.69,5.56],[10.67,5.56],[10.67,5.88],[11.53,5.88],[11.53,9.48],[7.79,9.48]], label:[9.45,7.63], eye:[8.71,6.34], look:[10.17,8.48], frame:82, note:'主卧床头靠西墙。转角窗的东段是玻璃展示柜，南段是软垫坐榻。入口旁有开放挂衣区。' },
  { id:'bath', name:'公卫', icon:'bathtub', floor:'tile', shape:rect(3.91,1.81,5.59,4.29), label:[4.77,3.22], eye:[5.23,4.08], look:[4.51,1.82], frame:49, note:'台盆和坐便沿西墙，黑框玻璃在淋浴区前，窗下和侧墙保留给淋浴。' },
  { id:'suite', name:'主卫', icon:'shower', floor:'tile', shape:rect(9.81,3.00,11.49,5.45), label:[10.66,4.32], eye:[10.18,5.21], look:[10.94,3.13], frame:66, note:'台盆和坐便沿东墙，镜柜中设竖向黑色开放格。淋浴靠北窗。' },
];

export const roomById = Object.fromEntries(rooms.map(room => [room.id, room]));

// All wall segments are aligned to the drawing; their coordinates mark centre lines.
const wall = (x1,z1,x2,z2,kind='wall',thickness=.14) => ({x1,z1,x2,z2,kind,thickness});
const structure = (x1,z1,x2,z2,thickness=.20) => wall(x1,z1,x2,z2,'structure',thickness);
const opening = (x1,z1,x2,z2,kind,sill,top) => ({...wall(x1,z1,x2,z2,kind),sill,top});
const door=(x1,z1,x2,z2,hinge,angle,withLeaf=true)=>({...opening(x1,z1,x2,z2,'door'),hinge,angle,withLeaf});

export const walls = [
  structure(-.10,0,.55,0), door(.55,0,1.65,0,1,1.53),
  wall(1.65,0,2.24,0), structure(2.24,0,3.80,0),
  structure(0,0,0,.39), wall(0,.39,0,1.70), wall(0,1.78,-.40,1.78),
  wall(-.40,1.78,-.40,3.06), wall(-.40,3.06,.39,3.06), wall(.39,3.06,.39,4.27),
  wall(.39,4.27,0,4.27), structure(0,4.27,0,8.80),
  wall(1.80,0,1.80,.75), opening(1.80,.75,1.80,2.65,'kitchen-track',0,2.68),
  opening(1.80,2.65,3.74,2.65,'kitchen-track',0,2.68),
  structure(3.80,0,3.80,.75), opening(3.80,.75,3.80,1.59,'window',.98,2.32),
  structure(3.80,1.59,3.80,4.30), structure(3.80,1.70,4.55,1.70),
  opening(4.55,1.70,5.24,1.70,'window',1.34,2.31), structure(5.24,1.70,5.71,1.70),
  structure(5.71,1.70,5.71,4.30), wall(3.80,4.32,4.66,4.32),
  door(4.66,4.32,5.55,4.32,1,-1.51,false), wall(5.55,4.32,5.71,4.32),
  wall(5.71,1.70,6.39,1.70), opening(6.39,1.70,9.70,1.70,'window',.37,2.48),
  opening(9.70,1.70,9.70,2.89,'window',.37,2.48),
  structure(9.70,2.89,9.70,4.32), structure(5.71,4.32,6.39,4.32),
  door(6.39,4.32,7.45,4.32,-1,1.51), wall(7.45,4.32,9.70,4.32),
  door(7.70,4.41,7.70,5.51,-1,1.55),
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
  {...opening(7.85,9.59,11.60,9.59,'window',.38,2.48),stops:[0,.13,1]},
  {...opening(11.60,5.84,11.60,9.59,'window',.38,2.48),stops:[0,.24,1]},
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
  entry:[
    {id:'front',label:'从入户门看',alt:7,eye:[1.25,-.21],eyeHeight:1.555,look:[1.77,6.36],lookHeight:.87,sourceFov:83},
    {id:'niche',label:'看玄关柜',video:11,eye:[1.36,1.47],eyeHeight:1.55,look:[.41,2.74],lookHeight:1.57,sourceFov:77},
  ],
  kitchen:[
    {id:'worktop',label:'灶台与窗下水槽',alt:10,eye:[.75,2.259],eyeHeight:1.588,look:[2.514,1.439],lookHeight:1.124,roll:.45,sourceFov:82.63},
    {id:'peninsula',label:'从厨房看餐厅',video:14,eye:[1.14,1.53],eyeHeight:1.56,look:[2.44,4.65],lookHeight:1.30,sourceFov:83},
  ],
  hall:[
    {id:'toward-bedrooms',label:'看向卧室',alt:30,eye:[4.21,4.96],eyeHeight:1.625,look:[6.63,4.11],lookHeight:1.24,sourceFov:87},
  ],
  bath:[
    {id:'doorway',label:'从过道看公卫',alt:32,eye:[5.19,4.73],eyeHeight:1.60,look:[4.79,2.95],lookHeight:1.09,roll:-2.63,sourceFov:94},
    {id:'vanity',label:'镜柜与淋浴',alt:33,eye:[5.23,4.36],eyeHeight:1.52,look:[4.44,2.68],lookHeight:1.11,sourceFov:91},
  ],
  suite:[
    {id:'doorway',label:'从主卧看主卫',video:65,eye:[9.451,5.203],eyeHeight:1.665,look:[11.21,4.413],lookHeight:1.253,roll:1.68,sourceFov:98.69},
    {id:'vanity',label:'镜柜与护理收纳',video:68,eye:[10.49,4.90],eyeHeight:1.57,look:[11.39,4.45],lookHeight:1.69,fov:58,sourceFov:91},
  ],
  living:[
    {id:'forward',label:'看向阳台',photo:'living',eye:[1.783,4.036],eyeHeight:1.622,look:[3.199,8.821],lookHeight:1.306,fov:85.07},
    {id:'wall',label:'电视背景墙',photo:'wall',eye:[3.448,6.723],eyeHeight:1.645,look:[.15,6.25],lookHeight:1.645,fov:85.71},
    {id:'reverse',label:'看向餐厅',alt:22,eye:[2.88,8.61],look:[2.70,3.90],lookHeight:1.13,fov:67},
  ],
  study:[
    {id:'bed',label:'地台和床',alt:39,eye:[7.068,4.29],eyeHeight:1.634,look:[8.108,2.643],lookHeight:1.178,roll:3.88,sourceFov:98.65},
    {id:'storage',label:'挂衣区与书桌',alt:38,eye:[7.33,3.64],eyeHeight:1.47,look:[6.55,2.66],lookHeight:1.22,sourceFov:96},
  ],
  bed:[
    {id:'daybed',label:'窗边卧榻',alt:41,eye:[7.009,5.27],eyeHeight:1.416,look:[7.053,7.236],lookHeight:1.050,roll:1.36,sourceFov:96.23},
    {id:'desk',label:'绘画桌与书架',alt:43,eye:[7.25,6.48],eyeHeight:1.44,look:[5.57,8.23],lookHeight:1.16,sourceFov:95},
  ],
  primary:[
    {id:'bay',label:'床铺与转角飘窗',alt:52,eye:[8.541,5.141],eyeHeight:1.284,look:[9.282,6.944],lookHeight:.836,fov:70,roll:.38,sourceFov:104.79},
    {id:'display',label:'玻璃展柜和挂架',alt:54,eye:[9.48,6.33],eyeHeight:1.58,look:[11.04,8.30],lookHeight:1.17,sourceFov:92},
    {id:'bench',label:'南侧软垫坐榻',alt:57,eye:[10.09,7.49],eyeHeight:1.48,look:[9.16,9.15],lookHeight:.96,sourceFov:88},
    {id:'headboard',label:'床头与挂衣区',alt:58,eye:[10.49,7.35],look:[7.99,6.48],lookHeight:1.21,fov:67,sourceFov:93},
    {id:'closet',label:'主卫入口与饰面',alt:59,eye:[9.87,7.45],look:[8.82,4.67],lookHeight:1.32,fov:65,sourceFov:91},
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


// Finished furniture dimensions estimated from the bedroom footage, checked against the plan axes.
export const bedroomFurniture = {
  primary: {bed:[8.84,7.06], width:1.84, length:2.06},
  secondary: {daybed:[6.40,8.72], width:2.23, depth:1.13, desk:[5.34,7.31],
    chair:[5.90,7.34], bag:[5.82,7.68], books:[6.33,7.46]},
  study: {bed:[8.74,3.08], width:1.30, length:1.94, desk:[7.24,2.23], stool:[7.01,2.99]},
};

// Camera starts can use the adjoining floor at open doorways and the kitchen opening.
export const cameraApproaches = {
  entry: rect(.55,-.51,1.70,.33),
  kitchen: rect(.56,.83,2.21,2.61),
  bath: rect(4.72,4.01,5.53,5.22),
  suite: rect(9.07,4.56,10.08,5.55),
  primary: rect(7.33,4.47,8.14,5.44),
  study: rect(6.48,4.08,7.42,4.61),
  bed: rect(6.66,5.02,7.58,5.79),
};

// Glass line, vanity and mirror placements come from the plan and the two walkthroughs.
export const bathroomFurniture = {
  bath: {
    vanity:[4.155,3.927], basinWidth:.684, angle:Math.PI/2,
    mirror:[4.051,3.539], mirrorWidth:1.435, shelf:-.110,
    toilet:[4.015,3.146], shower:[4.850,2.700], glassWidth:1.481,
    bathmat:[5.05,2.955],
  },
  suite: {
    vanity:[11.232,5.010], basinWidth:.847, angle:-Math.PI/2,
    mirror:[11.437,4.697], mirrorWidth:1.516, shelf:-.257,
    toilet:[11.464,4.245], shower:[10.628,3.909], glassWidth:1.641,
    bathmat:[10.38,4.160],
  },
};
