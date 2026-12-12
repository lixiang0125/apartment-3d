import { Color } from 'three';

// Blender names are stable across exports. Indices and material instances are
// not: GLTFLoader can make several instances for one name (e.g. vertex colors).
// Keep lights, reflections, glazing, appliance labels and art out of this list.
const surfaces={
  veneer:[
    'tvWestJoinery','entryJoinery','cabinet','tvConsoleFront','sofaWallJoinery',
    '窗边柜浅暖木饰面','hallOak','hallWarmPanel','primaryDisplayFace','primaryEntryWall',
    'primaryHeadboardSlat','studyJoinery','studyPlatform','书桌下凹米灰木饰封板',
    '书桌实拍浅木台面与抽面','studyDesktop','secondaryShelfWood','secondaryBenchWood',
  ],
  edging:[
    'oak','walnut','hallOakEdge','primaryDisplayRim','secondaryShelfBack','浅色木架',
    '浅米色木皮','茶几暖色木边','内缩床架木质底座','沙发底缘哑光茶褐木线',
  ],
  cabinetry:[
    'bathJoinery','kitchenBaseLacquer','studyWardrobeFace','secondaryShelfPaint',
    '双门下柜米灰哑光饰面','米灰层板外缘','主卧床头柜暖灰肤感饰面',
  ],
  panel:['kitchenLacquer','diningEastPanel','wallFabric','hallLinen','studyClosetLinen','primaryPartitionLinen'],
  woodFloor:['primaryFloor','studyFloor','secondaryFloor'],
  floor:['公共区实拍冷灰石材','bathFloor','hallStoneThreshold','hallWetThreshold'],
  stone:[
    'tvStone','tvConsoleStone','bathTile','suiteTile','bathEastSlab','bathVanityTop',
    'bathVanityApron','kitchenWaterfall','kitchenBacksplash','entryNicheWall','entryNicheShelf',
    '餐厅实拍米灰石纹桌面','实拍米色茶几台面',
  ],
  wood:['窗边椅实拍暖木与竖直木纹','实拍茶几柱脚','餐厅实拍灰褐色板脚','primaryHeadboardBand'],
  upholstery:[
    '实拍沙发暖米灰织物','餐椅实拍米灰布艺','长凳实拍米色靠背','长凳实拍浅麦色坐面',
    '次卧椅面实拍提花','主卧坐榻连续米灰坐垫','实拍深栗与暖米双细条纹椅布',
  ],
  accent:[
    '沙发方靠枕实拍刺绣','沙发长靠枕实拍刺绣','窗边单椅刺绣腰靠','主卧双靠枕实拍织纹',
    '主卧可可棕铺巾实拍织纹','多功能房麻棉搭毯的双细纹和织理','次卧窗边浅灰提纹靠枕',
    '主卧床框米灰布艺','主卧坐榻砖红色实拍搭毯','次卧实拍砖红床旗',
  ],
  linen:[
    '实拍沙发搭毯横纹','窗侧米色枕面实拍刺绣','多功能房榻榻米暖白棉麻床罩',
    '主卧被套的实拍亚麻底纹','secondaryLinen','次卧实拍点线流苏织物','实拍鹅卵石脚凳羊羔绒',
  ],
  rug:['客厅地毯圈绒与短绒','客厅地毯底边基布','primaryBedRug','地垫实拍编织内场'],
};

// A mapped surface uses an sRGB tint and linear reflectance multiplier.
// Solid finishes use an absolute sRGB color. Veneers reuse a photographed
// wood grain already in the same GLB on panels with matching planar UVs.
const schemes={
  modern:{name:'样板间',description:'米灰柜体 · 灰石地面 · 暖白织物'},
  french:{
    name:'法式',description:'雕花壁炉 · 鱼骨拼地板 · 藤编细节',
    veneer:{color:0xfff3d8,gain:1.63,roughness:.55},
    edging:{color:0xd6ac71},cabinetry:{color:0xeeddc4},panel:{color:0xf3e9d8},
    woodFloor:{color:0xffdfb2,gain:1.47},floor:{color:0xffe9d8,gain:1.22},
    stone:{color:0xfff8f0,gain:1.19},wood:{color:0xc49162},
    upholstery:{color:0xf0e5cb},accent:{color:0x869455,gain:1.43},
    linen:{color:0xfff6e4,gain:1.12},rug:{color:0xe7d6b3},
    kitchen:{color:0xebddc3,roughness:.5},counter:{color:0xefe6d4},
  },
  italian:{
    name:'意式',description:'模块皮沙发 · 胡桃木格栅 · 深色石桌',
    veneer:{grain:'窗边椅实拍暖木与竖直木纹',color:0x9a7661,roughness:.4},
    edging:{color:0x493124},cabinetry:{color:0x554136},panel:{color:0x987861},
    woodFloor:{color:0xaa988a},floor:{color:0xd9d4ce},
    stone:{color:0xa29689,roughness:.35},wood:{color:0x986140},
    upholstery:{color:0xd7bd9d},accent:{color:0x605a57},
    linen:{color:0xece8e1},rug:{color:0xafa396},
    kitchen:{color:0x51453b,roughness:.48},counter:{color:0x88796c},
  },
  luxe:{
    name:'轻奢',description:'弧形绒面沙发 · 黄铜圆几 · 水晶环灯',
    veneer:{color:0xffedcd,gain:1.56,roughness:.32},
    edging:{color:0xbe985a},cabinetry:{color:0xdfc5a5},panel:{color:0xe3d5c1},
    woodFloor:{color:0xffe0c5,gain:1.63},floor:{color:0xffebd4,gain:1.52,roughness:.21},
    stone:{color:0xfff4e4,gain:1.28,roughness:.2},wood:{color:0xc3996b},
    upholstery:{color:0xf7e9d4},accent:{color:0x197a79,gain:1.58},
    linen:{color:0xffede0},rug:{color:0xe9d9c5},
    kitchen:{color:0xe7d5b5,roughness:.21},counter:{color:0xf5e8d4},
  },
  oak:{
    name:'浅木自然',description:'浅橡木 · 米白石材 · 鼠尾草绿织物',
    veneer:{grain:'studyJoinery',color:0xfff6de,gain:1.26,roughness:.62},
    edging:{color:0xb49168,roughness:.58},
    cabinetry:{color:0xcdbc9f,roughness:.51},
    panel:{color:0xe3dcc8,roughness:.66},
    woodFloor:{color:0xfff5dd,gain:1.55},
    floor:{color:0xfff3e0,gain:1.29},
    stone:{color:0xfffbed,gain:1.12},
    wood:{color:0xfff0d3,gain:1.37},
    upholstery:{color:0xb7d9bd,gain:1.1},
    accent:{color:0x75a88c},
    linen:{color:0xfff8e6,gain:1.07},
    rug:{color:0xd9e5d5,gain:1.08},
  },
  walnut:{
    name:'深色胡桃',description:'深胡桃木 · 烟灰石材 · 焦糖棕织物',
    veneer:{grain:'窗边椅实拍暖木与竖直木纹',color:0xaf9184,roughness:.43},
    edging:{color:0x593829,roughness:.42},
    cabinetry:{color:0x715142,roughness:.39},
    panel:{color:0xb8a28e,roughness:.55},
    woodFloor:{color:0xbf9f8e},
    floor:{color:0xd9cec8},
    stone:{color:0xd6c5b8},
    wood:{color:0x966956},
    upholstery:{color:0xdb9065},
    accent:{color:0xa55e41},
    linen:{color:0xffdebb},
    rug:{color:0xc9af9c},
  },
};

export const finishes=Object.entries(schemes).map(([id,{name,description}])=>({id,name,description}));

function indexSurfaces(materials) {
  const roles=new Map();
  for(const [role,names] of Object.entries(surfaces)) {
    for(const name of names) roles.set(name,role);
  }
  const originals=[],maps=new Map();
  for(const material of materials) {
    const name=material.name.replace(/^(材质 · |MAT_)/,'');
    const role=roles.get(name);
    const kitchen=['kitchenLacquer','kitchenBaseLacquer'].includes(name)?'kitchen':
      name==='kitchenStone'?'counter':name==='kitchenEastMarble'?'stone':null;
    if((!role&&!kitchen)||!material.color) continue;
    const {map,color,roughness}=material;
    if(map) maps.set(name,map);
    originals.push({role,kitchen,material,map,color:color.clone(),roughness});
  }
  return {originals,maps};
}

export function createFinishes(materials) {
  let current='modern',index;
  return function setFinish(id) {
    if(!Object.hasOwn(schemes,id)) id='modern';
    if(current===id) return false;
    // The original model pays no indexing or copying cost on startup.
    index??=indexSurfaces(materials);
    const tint=new Color();
    for(const {role,kitchen,material,map,color,roughness} of index.originals) {
      const finish=schemes[id].kitchen&&kitchen?schemes[id][kitchen]:schemes[id][role];
      const grain=finish?.grain&&index.maps.get(finish.grain);
      // Keep the same shader features and UV channel, including on models
      // missing one of the grain samples. Never modify a shared texture.
      material.map=grain&&map&&grain.channel===map.channel?grain:map;
      material.roughness=finish?.roughness??roughness;
      material.color.copy(color);
      if(!finish) continue;
      if(map) material.color.multiply(tint.setHex(finish.color)).multiplyScalar(finish.gain??1);
      else material.color.setHex(finish.color);
    }
    current=id;
    return true;
  };
}
