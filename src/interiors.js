// The additional Blender exports use the surveyed apartment's world coordinates.
export const designs=['french','italian','luxe'];
export const designShots={
  living:{eye:[2.46,4.92],eyeHeight:1.46,look:[2.44,7.6],lookHeight:1.235,fov:66},
  builtIn:{eye:[.72,3.27],eyeHeight:1.29,look:[3.37,3.56],lookHeight:1.10,fov:60},
  dining:{eye:[.88,6.43],eyeHeight:1.42,look:[2.91,3.57],lookHeight:1.045,fov:50},
  kitchen:{eye:[.80,1.45],eyeHeight:1.44,look:[3.4,1.38],lookHeight:1.27,fov:62},
  sideboard:{eye:[2.56,3.51],eyeHeight:1.31,look:[.52,3.53],lookHeight:1.25,fov:77},
  primary:{eye:[10.52,7.06],eyeHeight:1.26,look:[7.87,7.06],lookHeight:1.17,fov:61},
  study:{eye:[6.45,3.15],eyeHeight:1.36,look:[8.86,3.10],lookHeight:1.12,fov:60},
};

// Mark just the boundaries that change between collections. Never match by
// material name: shared finishes also occur on objects that must stay visible.
const replace=[
  /^餐厅侧羊羔绒脚凳|^窗侧实拍亚麻落地灯|^沙发墙实拍立体干花画框|^椭圆副茶几与横摆画册|^双叶主茶几与两组陈设|^三段弧形软包沙发|^Living_Rug\.001$/,
  /^浅灰斜纹岩板与竖向壁灯|^沙发墙浮纹面板|^沙发墙实拍浮纹面板|^玄关同色柜沿西墙延伸至餐厅侧/,
  /^床头入口侧竖触控|^床头墙|^床头柜后原位|^床头腰带|^窗侧床头|^主卧奶白蘑菇台灯|^入口侧圆角抽屉|^窗侧圆角抽屉|^SM_床头贴墙软托背/,
  /^榻榻米床头上缘暖光|^窗对面南墙榻榻米床头软包|^书桌前半圆软面旋转凳|^榻榻米床头旁圆边桌与绳饰灯|^窗下桌垫、头形陈设与双格浅盘|^砂灰陶盏和双层暖棕圆托|^护墙下端软包腰线|^转角墙下缘内藏暖光|^转角床边浅木护墙/,
  /^左墙暖色织物挂饰|^左墙浅绿手作画|^左墙米黄色挂画|^窗侧三片叠叶壁饰/,
];
export function sampleOnly(node,parent) {
  const room=node.extras?.room;
  return (room==='dining'&&parent?.extras?.layer==='moveable')||
    (room==='tv-storage'&&parent?.extras?.layer==='fixed')||
    (parent?.name==='两盏独立吊线奶白双层餐吊灯'&&node.name?.startsWith('Dining_Pendant'))||
    replace.some(pattern=>pattern.test(node.name));
}

// The west entry cabinets stay in place when the table fits into the east wall.
export function keepEntryCabinet(node) {
  return node.name.startsWith('玄关同色柜沿西墙延伸至餐厅侧');
}
