// Metres. Drawing axis (598 px, 1160 px) is x=0/z=0. Drawing right and down are +x/+z.
const width = 11.60;
const depth = 10.60;
const height = 2.75;
const center = [5.65, 5.18];
const balconySun = {position:[3.17,16,13.8],target:[2.52,.18,10.48],intensity:4.45};
const livingWindowSun = {
  position:[4.05,13.8,17.20],target:[2.16,.012,9.60],color:'#edf6ff',
  intensity:6.3,blenderEnergy:10.8,
};

const rect = (x1,z1,x2,z2) => [[x1,z1],[x2,z1],[x2,z2],[x1,z2]];
const outline = [
  [-.18,-.10],[3.90,-.10],[3.90,1.61],[9.80,1.61],[9.80,2.80],
  [11.71,2.80],[11.71,9.69],[5.04,9.69],[5.04,10.57],[-.10,10.57],
  [-.10,4.2],[.30,4.2],[.30,3.15],[-.49,3.15],[-.49,1.70],[-.10,1.70],[-.10,.38],[-.18,.38],
];

const rooms = [
 { id:'entry', name:'玄关', icon:'door', floor:'stone', shape:[[-.01,.10],[1.70,.10],[1.70,2.67],[.47,2.67],[.47,2.93],[-.29,2.93],[-.29,1.91],[-.01,1.91]], label:[.92,1.45], eye:[1.14,.49], look:[1.31,5.05], frame:10, note:'入户门向内开。石材开放格靠近门口，通顶柜沿西墙延伸到餐厅方向。' },
  { id:'kitchen', name:'厨房', icon:'cooking-pot', floor:'stone', shape:rect(1.70,.10,3.70,2.67), label:[2.77,1.30], eye:[1.98,2.35], look:[2.99,.43], frame:17, note:'U 形台面沿北、东、南布置，灶具靠北墙，水槽在东窗下，朝餐厅的一侧是石材半岛。' },
  { id:'dining', name:'餐厅', icon:'fork-knife', floor:'stone', shape:[[.47,2.67],[3.70,2.67],[3.70,5.49],[-.01,5.49],[-.01,4.42],[.47,4.42]], label:[2.42,3.74], eye:[2.47,5.33], look:[2.69,3.43], frame:14, note:'餐桌长边顺着墙，长凳贴东侧墙，两把布艺餐椅在通道一侧。' },
  { id:'hall', name:'卧室过道', icon:'door-open', floor:'stone', shape:rect(3.70,4.39,7.69,5.49), label:[5.73,4.91], eye:[3.62,4.96], look:[8.53,4.93], note:'浅木门套沿石材过道依次通向公卫和多功能房。尽端是主卧入口，左侧挂橙白色画，正对主卫。' },
  { id:'living', name:'客厅', icon:'couch', floor:'stone', shape:rect(-.01,5.49,4.89,8.80), label:[2.37,7.16], eye:[1.78,4.04], look:[3.21,8.84], frame:30, note:'图示客厅开间 5.0 米，石材地面连到阳台。可对照沙发、双茶几、背景墙和发光矮柜。' },
  { id:'balcony', name:'阳台', icon:'sun', floor:'stone', shape:rect(.10,8.80,4.89,10.48), label:[2.44,9.68], eye:[2.63,9.16], look:[2.63,11.30], frame:41, note:'图示进深 1.8 米。样板间石材与客厅相接，玻璃上段透明，下段磨砂。' },
  { id:'study', name:'多功能房', icon:'desk', floor:'bedroom', shape:rect(5.81,1.81,9.60,4.29), label:[7.82,3.00], eye:[7.15,4.02], look:[8.23,2.17], frame:53, note:'榻榻米连着北侧飘窗，床头靠窗对面的南墙，床尾朝窗。窗边是悬挑书桌，西侧是带挂杆和下柜的开放衣帽区。' },
  { id:'bed', name:'次卧', icon:'bed', floor:'bedroom', shape:rect(5.10,5.58,7.60,8.68), label:[6.32,7.30], eye:[6.91,5.88], look:[6.23,8.81], frame:57, note:'卧榻占据南窗凹位，西侧连续书桌和书架，床前留出绘画区和入门通道。' },
  { id:'primary', name:'主卧', icon:'bed', floor:'bedroom', shape:[[7.79,4.44],[9.69,4.44],[9.69,5.56],[10.67,5.56],[10.67,5.88],[11.53,5.88],[11.53,9.48],[7.79,9.48]], label:[9.45,7.63], eye:[8.71,6.34], look:[10.17,8.48], frame:82, note:'主卧床头靠西墙。转角窗的东段是玻璃展示柜，南段是软垫坐榻。从床边透过主卧门，可以看到过道对面的多功能房挂衣区。' },
  { id:'bath', name:'公卫', icon:'bathtub', floor:'tile', shape:rect(3.91,1.81,5.59,4.29), label:[4.77,3.22], eye:[5.23,4.08], look:[4.51,1.82], frame:49, note:'台盆和坐便沿西墙，黑框玻璃在淋浴区前，窗下和侧墙保留给淋浴。' },
  { id:'suite', name:'主卫', icon:'shower', floor:'tile', shape:rect(9.81,3.00,11.49,5.45), label:[10.66,4.32], eye:[10.18,5.21], look:[10.94,3.13], frame:66, note:'台盆和坐便沿东墙，镜柜中设竖向黑色开放格。淋浴靠北窗。' },
];

// All wall segments are aligned to the drawing; their coordinates mark centre lines.
const wall = (x1,z1,x2,z2,kind='wall',thickness=.14) => ({x1,z1,x2,z2,kind,thickness});
const structure = (x1,z1,x2,z2,thickness=.20) => wall(x1,z1,x2,z2,'structure',thickness);
const opening = (x1,z1,x2,z2,kind,sill,top) => ({...wall(x1,z1,x2,z2,kind),sill,top});
const door=(x1,z1,x2,z2,hinge,angle,withLeaf=true)=>({...opening(x1,z1,x2,z2,'door'),hinge,angle,withLeaf});
const hallDoor=(doorId,top,...coordinates)=>({...door(...coordinates),doorId,top});

const walls = [
  structure(-.10,0,.55,0), door(.55,0,1.65,0,1,1.53),
  wall(1.65,0,2.24,0), structure(2.24,0,3.80,0),
  structure(0,0,0,.39), wall(0,.39,0,1.70), wall(0,1.78,-.40,1.78),
  wall(-.40,1.78,-.40,3.06), wall(-.40,3.06,.39,3.06), wall(.39,3.06,.39,4.27),
  wall(.39,4.27,0,4.27), structure(0,4.27,0,8.80),
  wall(1.80,0,1.80,.75), opening(1.80,.75,1.80,2.65,'kitchen-track',0,2.68),
  opening(1.80,2.65,3.74,2.65,'kitchen-track',0,2.68),
  structure(3.80,0,3.80,.75), opening(3.80,.75,3.80,1.59,'window',.98,2.32),
  structure(3.80,1.59,3.80,4.30), structure(3.80,1.70,4.55,1.70),
  opening(4.55,1.70,5.24,1.70,'window',1.10,2.40), structure(5.24,1.70,5.71,1.70),
  structure(5.71,1.70,5.71,4.30), wall(3.80,4.32,4.66,4.32),
  hallDoor('bath',2.58,4.66,4.32,5.55,4.32,1,-1.51,false), wall(5.55,4.32,5.71,4.32),
  wall(5.71,1.70,6.39,1.70), {...opening(6.39,1.70,9.70,1.70,'window',.37,2.48),stops:[0,.185,1],finish:'study-window'},
  {...opening(9.70,1.70,9.70,2.89,'window',.37,2.48),stops:[0,.39,1],finish:'study-window'},
  structure(9.70,2.89,9.70,4.32), structure(5.71,4.32,6.39,4.32),
  hallDoor('study',2.58,6.39,4.32,7.45,4.32,-1,1.51,false), wall(7.45,4.32,9.70,4.32),
  hallDoor('primary',2.57,7.70,4.41,7.70,5.51,-1,1.588),
  structure(9.70,2.89,10.15,2.89), opening(10.15,2.89,10.84,2.89,'window',1.11,2.43),
  structure(10.84,2.89,11.60,2.89), structure(11.60,2.89,11.60,5.61),
  hallDoor('suite',2.52,9.70,4.44,9.70,5.38,1,-1.50),
  wall(9.70,5.38,9.70,5.52), wall(9.70,5.52,10.69,5.52),
  structure(10.69,5.66,11.60,5.66,.34),
  wall(5.0,5.51,6.55,5.51), hallDoor('bed',2.55,6.55,5.51,7.55,5.51,1,1.51), wall(7.55,5.51,7.70,5.51),
  wall(5.0,5.51,5.0,8.80), wall(7.70,5.51,7.70,6.88), structure(7.70,6.88,7.70,9.58),
  structure(0,8.80,.31,8.80), wall(.31,8.80,.75,8.80),
  opening(.75,8.80,4.70,8.80,'sliding',0,2.553), wall(4.70,8.80,5.0,8.80),
  wall(0,8.80,0,10.48), {...opening(.38,10.48,4.74,10.48,'rail',.10,1.46),stops:[0,.23,.61,1],finish:'balcony-front'},
  {...opening(.38,10.48,4.74,10.48,'balcony-upper',1.46,2.43),stops:[0,1],finish:'balcony-front'},
  wall(0,10.48,.38,10.48), wall(4.74,10.48,5.0,10.48),
  opening(5.0,9.60,5.0,10.48,'rail',.10,1.14),
  structure(5.10,8.80,5.10,9.60,.34), structure(7.70,8.80,7.70,9.60,.30),
  {...opening(5.30,9.59,7.52,9.59,'window',.55,2.43),stops:[0,.60,1],finish:'secondary-window'},
  {...opening(7.85,9.59,11.60,9.59,'window',.38,2.48),stops:[0,.204,1]},
  {...opening(11.60,5.84,11.60,9.59,'window',.38,2.48),stops:[0,.477,1]},
];

const structuralBays = [
  [5.30,8.69,7.54,9.59,.55],
  [7.85,8.72,11.52,9.59,.38],
  [10.69,5.86,11.52,8.72,.38],
  [5.84,1.80,9.60,2.59,.37],
  [8.82,2.59,9.60,3.39,.37],
];

// Camera starts are aligned by matching the major edges in the source images.
const viewpoints = {
  entry:[
    {id:'front',label:'从入户门看',alt:7,eye:[1.064,-.09],eyeHeight:1.441,look:[1.232,2.834],lookHeight:.789,roll:2.89,sourceFov:94.66},
    {id:'niche',label:'看玄关柜',video:11,eye:[1.398,.027],eyeHeight:1.585,look:[-.55,2.251],lookHeight:1.078,roll:-2.11,sourceFov:89.23},
  ],
  kitchen:[
    {id:'worktop',label:'灶台与窗下水槽',alt:10,eye:[.75,2.259],eyeHeight:1.588,look:[2.514,1.439],lookHeight:1.124,roll:.45,sourceFov:82.63},
    {id:'sink-front',label:'正面看水槽与百叶',video:17,eye:[.633,1.956],eyeHeight:1.525,look:[2.4,1.728],lookHeight:1.32,roll:1.62,sourceFov:90.38},
    {id:'peninsula',label:'从厨房看餐厅',video:14,eye:[.61,1.576],eyeHeight:1.687,look:[3.062,3.653],lookHeight:1.198,roll:.72,sourceFov:86.14},
  ],
  hall:[
    {id:'toward-bedrooms',label:'从餐厅看卧室过道',video:47,eye:[3.163,5.410],eyeHeight:1.537,look:[5.062,4.821],lookHeight:1.326,roll:.88,sourceFov:100.49},
    {id:'at-bath',label:'公卫门口看过道',alt:29,eye:[3.451,5.408],eyeHeight:1.513,look:[5.203,4.586],lookHeight:1.007,roll:1.03,sourceFov:97.90},
    {id:'at-study',label:'看向多功能房与主卧',alt:36,eye:[5.470,5.260],eyeHeight:1.371,look:[7.055,4.097],lookHeight:1.006,roll:-1.98,sourceFov:82.81},
  ],
  bath:[
    {id:'doorway',label:'从过道看公卫',alt:32,eye:[5.19,4.73],eyeHeight:1.60,look:[4.79,2.95],lookHeight:1.09,roll:-2.63,sourceFov:94},
    {id:'vanity',label:'镜柜与淋浴',alt:33,eye:[5.29,4.37],eyeHeight:1.697,look:[4.025,2.681],lookHeight:1.029,roll:-2.20,sourceFov:98.65},
    {id:'shower-entry',label:'原视频门框与北窗',video:49,eye:[4.624,5.336],eyeHeight:1.488,look:[5.401,3.506],lookHeight:1.275,roll:-.33,sourceFov:92.01},
  ],
  suite:[
    {id:'doorway',label:'从主卧看主卫',video:65,eye:[9.451,5.203],eyeHeight:1.665,look:[11.21,4.413],lookHeight:1.253,roll:1.68,sourceFov:98.69},
    {id:'vanity',label:'镜柜与护理收纳',video:68,eye:[10.92,4.70],eyeHeight:1.692,look:[11.597,4.35],lookHeight:1.663,fov:67,roll:2.16,sourceFov:100.42},
    {id:'countertop',label:'悬空台盆与陈设',reference:false,eye:[10.18,4.73],eyeHeight:1.48,look:[11.18,5.02],lookHeight:.91,fov:64},
  ],
  living:[
    {id:'forward',label:'看向阳台',photo:'living',eye:[1.783,4.036],eyeHeight:1.622,look:[3.199,8.821],lookHeight:1.306,fov:85.07},
    {id:'wall',label:'电视背景墙',photo:'wall',eye:[3.411,6.888],eyeHeight:1.590,look:[.251,6.386],lookHeight:1.575,fov:86.44,roll:-1.17},
    {id:'console-detail',label:'矮柜与展盒细节',reference:false,eye:[1.75,6.09],eyeHeight:1.13,look:[.34,5.95],lookHeight:.60,fov:56},
    {id:'window-bookcase',label:'沙发旁书柜与绿植',alt:21,eye:[1.200,9.337],eyeHeight:1.213,look:[3.147,8.885],lookHeight:1.166,fov:72,sourceFov:96.2,roll:-1.97},
    {id:'reverse',label:'看向餐厅',alt:22,eye:[.942,9.921],eyeHeight:1.236,look:[1.637,7.696],lookHeight:.948,fov:70,sourceFov:91.4,roll:2.10},
  ],
  dining:[
    {id:'bench',label:'餐桌和靠墙长凳',alt:26,eye:[.532,7.932],eyeHeight:1.413,look:[1.77,6.421],lookHeight:.986,fov:64,sourceFov:80.94,roll:3.57},
    {id:'chair-detail',label:'看两把餐椅和长凳',video:24.5,eye:[.869,2.443],eyeHeight:1.488,look:[2.648,3.281],lookHeight:1.12,fov:68,sourceFov:89.57,roll:1.56},
    {id:'place-settings',label:'从厨房看桌面',video:25,eye:[1.291,2.700],eyeHeight:1.612,look:[2.922,3.745],lookHeight:1.114,fov:67,sourceFov:97.23,roll:2.20},
    {id:'tabletop-detail',label:'餐具与插花细节',reference:false,eye:[1.57,3.57],eyeHeight:1.71,look:[2.77,3.70],lookHeight:.94,fov:50},
  ],
  balcony:[
    {id:'armchair',label:'窗边单椅和边几',alt:18,eye:[.987,7.599],eyeHeight:1.462,look:[2.045,10.372],lookHeight:1.031,fov:67,roll:-1.75,sourceFov:104.38},
    {id:'glass',label:'看窗玻璃和山景',alt:19,eye:[1.299,8.77],eyeHeight:1.432,look:[1.791,11.725],lookHeight:1.263,fov:78,roll:-.67,sourceFov:114.71},
  ],
  study:[
    {id:'bed',label:'飘窗与榻榻米',alt:39,eye:[7.065,4.295],eyeHeight:1.543,look:[8.106,2.660],lookHeight:1.091,roll:.26,sourceFov:103.90},
    {id:'headboard',label:'从窗边看床头',reference:false,eye:[7.48,2.752],eyeHeight:1.52,look:[8.87,3.538],lookHeight:.70,fov:67},
    {id:'storage',label:'挂衣区与书桌',alt:38,eye:[7.310,4.130],eyeHeight:1.607,look:[6.483,2.335],lookHeight:1.303,roll:-.35,sourceFov:108.44},
  ],
  bed:[
    {id:'daybed',label:'窗边卧榻',alt:41,eye:[7.009,5.63],eyeHeight:1.416,look:[7.043,7.61],lookHeight:1.050,roll:1.36,sourceFov:100},
    {id:'window-open',label:'升起百叶看窗边',video:57,eye:[6.801,5.62],eyeHeight:1.493,look:[6.24,7.501],lookHeight:1.108,roll:-2.8,sourceFov:94.37},
    {id:'desk',label:'绘画桌与书架',alt:42.6,eye:[7.41,6.14],eyeHeight:1.24,look:[6.03,7.04],lookHeight:1.179,roll:-4.3,sourceFov:97.7},
  ],
  primary:[
    {id:'bay',label:'床铺与转角飘窗',alt:52,eye:[8.541,5.141],eyeHeight:1.284,look:[9.282,6.944],lookHeight:.836,fov:70,roll:.38,sourceFov:104.79},
    {id:'display',label:'玻璃展柜和挂架',alt:54,eye:[9.031,5.871],eyeHeight:1.456,look:[10.429,7.402],lookHeight:1.128,sourceFov:92.21,roll:.59},
    {id:'display-close',label:'展柜与窗角近景',alt:55,eye:[9.890,6.585],eyeHeight:1.566,look:[11.061,8.291],lookHeight:1.211,sourceFov:97.80,roll:.37},
    {id:'bench',label:'南侧软垫坐榻',alt:57,eye:[10.444,6.994],eyeHeight:1.740,look:[9.316,8.671],lookHeight:1.457,roll:1.63,sourceFov:85.20},
    {id:'headboard',label:'床头与门套',alt:58,eye:[10.136,8.176],eyeHeight:1.451,look:[8.284,7.126],lookHeight:1.173,fov:67,sourceFov:91.5,roll:2.52},
    {id:'closet',label:'入口过道与饰面',alt:59,eye:[10.083,8.192],eyeHeight:1.314,look:[9.442,6.308],lookHeight:1.112,fov:65,sourceFov:103.13,roll:-.89},
    {id:'through-door',label:'透过主卧门看过道',video:92,eye:[9.943,6.020],eyeHeight:1.322,look:[8.141,5.152],lookHeight:1.336,fov:65,sourceFov:97.1,roll:-3.04},
  ],

};

export default {
  model:'apartment-fittings.glb', referenceSet:'yunSong', designCollection:'yunSong',
  id:'original', title:'2 栋 03 户型', project:'中海云颂玖章', area:107,
  summary:'3 房 2 厅 2 卫', concept:false, styles:['modern','french','italian','luxe','oak','walnut'],
  overviewNote:'入口连着厨房和餐厅，客厅向阳台展开。经中部过道可进入三个房间及公卫，主卧带独立卫生间。',
  defaultRoom:'living', planSymbols:'yunSong',
  uploadOrder:['primary','study','bed','kitchen','living','balcony','dining','entry','suite','hall','bath'],
  width, depth, height, center, balconySun, livingWindowSun,
  outline, rooms, walls, structuralBays, viewpoints,
  // Fixed cabinetry. Each tuple is x, z, heading, length and depth in metres.
  obstacles:[
    [6.074, 2.384, Math.PI / 2, 1.646, .543],
    [.418, 8.886, Math.PI / 2, 1.467, .692],
  ],
};
