import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import furnishingsKit from './media/furnishings.glb';
import stoneColor from './media/stone-from-video.jpg';
import bathStone from './media/bath-stone-from-video.jpg';
import marbleColor from './media/marble-wall-tone.jpg';
import marbleNormal from './media/marble_01-nor_gl.jpg';
import marbleRoughness from './media/marble_01-Rough.jpg';
import linenNormal from './media/fabric_pattern_07-nor_gl.jpg';
import tvStone from './media/tv-stone-from-photo.jpg';
import tvRelief from './media/tv-art-relief.jpg';
import tvOchre from './media/tv-art-ochre.jpg';
import tvBook1 from './media/tv-book-1.jpg';
import tvBook2 from './media/tv-book-2.jpg';
import tvBook3 from './media/tv-book-3.jpg';
import tvBook4 from './media/tv-book-4.jpg';
import tvBook5 from './media/tv-book-5.jpg';
import joineryTexture from './media/joinery-from-photo.jpg';
import sofaWallArt from './media/sofa-wall-art.jpg';
import easelArt from './media/easel-art.jpg';
import passageArt from './media/primary-passage-art.jpg';
import entryArt from './media/entry-relief-from-video.jpg';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { height, outline, rooms, walls, structuralBays, livingFurniture, bedroomFurniture, bathroomFurniture } from './plan.js';

const standard = (color, options={}) => new T.MeshStandardMaterial({ color, roughness:.82, ...options });
const palette = {
  slab:standard('#675e55'), wall:standard('#dcd7cc'), cap:standard('#ddd4c8'), structure:standard('#788052'),
  bay:standard('#a6b18a'),
  hardware:standard('#272a2b', {metalness:.3}), glass:standard('#ccdce0',{transparent:true,opacity:.11,depthWrite:false,roughness:.23,side:T.DoubleSide}),
  rail:standard('#afcfd6',{transparent:true,opacity:.76,depthWrite:false,roughness:.41,side:T.DoubleSide}),
  trim:standard('#c9c1b5'), counter:standard('#dfd8ce',{roughness:.34}), cabinet:standard('#b7aa9a'), walnut:standard('#77604f'),
  oak:standard('#a18b76'), clay:standard('#986956'), linen:standard('#ded8cb'), ivory:standard('#efebe0'),
  entryDoor:standard('#574337',{roughness:.63}), foyerJoinery:standard('#a89e90',{roughness:.58}),
  sand:standard('#bc9d7c'), green:standard('#747d60'), leaf:standard('#59714c'), leafLight:standard('#7d905e'),
  rug:standard('#c8bda5'), metal:standard('#a29478',{metalness:.55}), ceramic:standard('#f5f3e8',{roughness:.31}),
  screen:standard('#282e2b',{roughness:.35}), mirror:standard('#a6b1aa',{metalness:.45,roughness:.27}),
  bathTile:standard('#d5cfc4',{roughness:.32}),
  bathFloor:standard('#d4bdaa',{roughness:.44}),
  ochreFrame:standard('#b67936',{roughness:.42}),
  kitchenLacquer:standard('#d4cabb',{roughness:.31}),
  bathJoinery:standard('#ac9b86',{roughness:.44}),
  basin:standard('#eee8dd',{roughness:.27,side:T.DoubleSide}),
  chrome:standard('#c7c5bf',{metalness:.87,roughness:.20}),
  sinkSteel:standard('#716e67',{metalness:.57,roughness:.23,side:T.DoubleSide}),
  showerGlass:new T.MeshPhysicalMaterial({color:'#b3aea1',transparent:true,opacity:.128,depthWrite:false,roughness:.10,metalness:.17,clearcoat:.62}),
  darkTile:standard('#9d968a'), ceiling:standard('#e6e3dc',{side:T.DoubleSide,emissive:'#d9d5ca',emissiveIntensity:.29}),
  track:standard('#313132'), glow:new T.MeshBasicMaterial({color:'#ffe4bd',toneMapped:false}),
  curtain:standard('#d3c8b7',{side:T.DoubleSide}), wallFabric:standard('#bdbab0'),
  romanShade:standard('#a9b6ba',{side:T.DoubleSide,transparent:true,opacity:.65,depthWrite:false}),
  romanHem:standard('#a5a29a',{side:T.DoubleSide,transparent:true,opacity:.79,depthWrite:false}),
  stonePanel:standard('#d7d1c9',{roughness:.37}), tvStone:standard('#e6ded1',{roughness:.33}),
  controlPanel:standard('#2d2e2a',{metalness:.22,roughness:.29}),
  petal:standard('#e8e2ca'), branches:standard('#908761'), blackDetail:standard('#35322e'),
};

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function floorMaterial(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = randomSource(117);
  const muted = kind === 'bedroom';
  ctx.fillStyle = {bedroom:'#746456',deck:'#b6aea4',tile:'#bcb3a5',stone:'#aaa49e'}[kind];
  ctx.fillRect(0,0,512,512);
  if (muted) {
    const pixels=ctx.getImageData(0,0,512,512);
    for(let i=0;i<pixels.data.length;i+=4) {
      const grain=(random()-.5)*17;
      for(let channel=0;channel<3;channel++) pixels.data[i+channel]+=grain;
    }
    ctx.putImageData(pixels,0,0);
  } else {
    const image=ctx.createImageData(512,512);
    const gridSize=24;
    const grain=Array.from({length:gridSize*gridSize},()=>random());
    function noise(x,y,scale) {
      const gx=x/scale, gy=y/scale;
      const ix=Math.floor(gx), iy=Math.floor(gy);
      const fx=gx-ix, fy=gy-iy;
      const tx=fx*fx*(3-2*fx), ty=fy*fy*(3-2*fy);
      const sample=(a,b)=>grain[((b+gridSize*30)%gridSize)*gridSize+(a+gridSize*30)%gridSize];
      const top=sample(ix,iy)*(1-tx)+sample(ix+1,iy)*tx;
      const bottom=sample(ix,iy+1)*(1-tx)+sample(ix+1,iy+1)*tx;
      return top*(1-ty)+bottom*ty;
    }
    const base=kind==='stone'?[124,118,113]:kind==='tile'?[165,156,145]:[166,161,153];
    for(let y=0;y<512;y++) for(let x=0;x<512;x++){
      const u=x+y*.78;
      const v=y-x*.31;
      const ripple=noise(u,v,58)*98+noise(u,v,26)*23;
      const striation=noise(u+ripple,v*.40,14);
      const layers=noise(u+ripple,v*.29,32);
      const bright=Math.pow(Math.max(0,(layers-.58)*2.4),3)*38;
      const seam=kind==='stone' ? Math.pow(Math.max(0,(striation-.78)*4.4),3)*52 : 0;
      const value=(noise(x,y,10)-.5)*8+(layers-.5)*32+(striation-.5)*12+bright+seam+(random()-.5)*5;
      const index=(y*512+x)*4;
      for(let c=0;c<3;c++) image.data[index+c]=base[c]+value;
      image.data[index+3]=255;
    }
    ctx.putImageData(image,0,0);
    ctx.fillStyle='rgba(213,207,197,.28)';
    ctx.fillRect(0,0,512,1.8);
    ctx.fillRect(0,0,1.8,512);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  const repeat=muted?1.65:kind==='tile'?1.45:.95;
  tex.repeat.set(repeat,repeat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return standard('#ffffff',{map:tex,roughness:muted?.91:kind==='stone'?.29:.43,envMapIntensity:muted?.20:.56});
}

function slabGeometry(points, thickness=0) {
  const shape = new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
  const geo = thickness
    ? new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false})
    : new T.ShapeGeometry(shape);
  return geo.rotateX(-Math.PI/2);
}

function slab(parent, points, y, material, thickness=0) {
  const object = new T.Mesh(slabGeometry(points,thickness),material);
  object.position.y = y;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

const geometries = new Map();
function box(parent,x,y,z,w,h,d,material,r=0) {
  const key = [w,h,d,r].join(',');
  if (!geometries.has(key)) {
    const geo = r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d);
    geometries.set(key,geo);
  }
  const object=new T.Mesh(geometries.get(key),material);
  object.position.set(x,y,z);
  object.castShadow = !material.transparent;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function cylinder(parent,x,y,z,r1,r2,h,material,scaleZ=1) {
  const object = new T.Mesh(new T.CylinderGeometry(r1,r2,h,24),material);
  object.position.set(x,y,z);
  object.scale.z = scaleZ;
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

const leafGeometry = new T.SphereGeometry(1,8,6);
function oval(parent,x,y,z,sx,sy,sz,material) {
  const object = new T.Mesh(leafGeometry,material);
  object.position.set(x,y,z);
  object.scale.set(sx,sy,sz);
  object.castShadow=true;
  parent.add(object);
  return object;
}

function group(parent,x=0,z=0,angle=0) {
  const object = new T.Group();
  object.position.set(x,0,z);
  object.rotation.y=angle;
  parent.add(object);
  return object;
}

const P = palette;
function makeWall(parent,part) {
  const {x1,z1,x2,z2,kind,sill=0,top=2.20,thickness} = part;
  const host=group(parent,(x1+x2)/2,(z1+z2)/2,-Math.atan2(z2-z1,x2-x1));
  const length=Math.hypot(x2-x1,z2-z1);
  const material = P.wall;
  const segments=[];
  const livingSlider=kind==='sliding'&&z1>8;
  function bulk(low,high,trim=true) {
    const mesh=box(host,0,.5,0,length+.014,1,thickness,material);
    const cap=trim ? box(host,0,0,0,length+.018,.025,thickness+.003,P.cap) : undefined;
    segments.push({mesh,cap,low,high});
  }
  const solid = kind==='wall'||kind==='structure';
  if (solid) bulk(0,height);
  else {
    if(sill>0&&kind!=='balcony-upper') bulk(0,sill,kind!=='rail');
    if(kind!=='rail'&&kind!=='balcony-upper') bulk(top,height,false);
  }
  let opening;
  let panes;
  let span;
  let stiles=[];
  let header;
  if(kind==='kitchen-track') {
    opening=group(host);
    box(opening,0,top-.019,0,length,.037,.108,P.hardware,.005);
    for(const z of [-.024,.024]) box(opening,0,top-.040,z,length-.004,.006,.012,P.screen);
    return {segments,opening,kind};
  }
  if (!solid) {
    opening=group(host);
    if (kind==='door') {
      [-1,1].forEach(sign=>box(opening,sign*(length/2-.022),top/2,0,.044,top,.15,P.walnut));
      box(opening,0,top,0,length,.058,.15,P.walnut);
      if(!part.withLeaf) return {segments,opening,kind};
      const hinge=part.hinge;
      const leafMaterial=z1===0?P.entryDoor:P.foyerJoinery;
      const hinged=group(opening,hinge*(length/2-.034),0,part.angle);
      box(hinged,-hinge*(length-.07)/2,1.04,0,length-.07,2.08,.038,leafMaterial,.009);
      for(const side of [-1,1]) {
        const edge=-hinge*(length-.15);
        if(z1===0) {
          box(hinged,edge,1.106,side*.031,.058,.355,.032,P.hardware,.009);
          box(hinged,edge-hinge*.028,1.084,side*.056,.036,.197,.034,P.screen,.007);
          box(hinged,edge,1.227,side*.051,.043,.083,.013,P.controlPanel,.004);
        } else {
          box(hinged,-hinge*(length-.19),1.00,side*.028,.083,.019,.024,P.metal,.004);
          box(hinged,edge,1.00,side*.025,.016,.119,.014,P.hardware,.003);
        }
      }
    } else {
      const count = kind==='balcony-upper'?2:Math.max(1,Math.round(length / (kind==='rail'?1.58:1.15)));
      const paneMaterial = kind==='rail'?P.rail:P.glass;
      panes = box(opening,0,0,0,length-.03,1,.025,paneMaterial);
      box(opening,0,sill+.025,0,length,.035,.082,P.hardware);
      header = box(opening,0,0,0,length,.052,kind==='rail'?.086:.070,P.hardware);
      const stops=part.stops??Array.from({length:count+1},(_,index)=>index/count);
      for(const stop of stops) {
        stiles.push(box(opening,length*(stop-.5),0,0,kind==='balcony-upper'?.013:.035,1,.054,P.hardware));
      }
      span = top-sill;
    }
  }
  return {segments,opening,panes,span,stiles,header,kind,sill,top,livingSlider};
}

function plant(parent,x,z,size=1,y=0,detail=false) {
  const g=group(parent,x,z);
  g.position.y=y;
  g.scale.setScalar(size);
  if(detail) {
    g.userData.detail=y>0?'Small_Plant':'Potted_Plant';
    g.userData.objectHeight=y>0?.46:1.24;
  }
  cylinder(g,0,.15,0,.17,.13,.30,P.sand);
  cylinder(g,0,.30,0,.146,.146,.012,P.walnut);
  const random=randomSource(1425);
  for(let i=0;i<11;i++) {
    const angle=i*2.399;
    const stem=cylinder(g,Math.cos(angle)*.045,.49,Math.sin(angle)*.045,.008,.011,.42,P.leaf);
    stem.rotation.z=Math.sin(angle)*.38;
    stem.rotation.x=Math.cos(angle)*.38;
    const leaf=oval(g,Math.cos(angle)*(.14+random()*.10),.58+random()*.31,Math.sin(angle)*.20,.095,.023,.19,i%3?P.leaf:P.leafLight);
    leaf.rotation.y=-angle+Math.PI/2;
    leaf.rotation.x=(.30+random())*.65;
  }
}

function couch(parent,x,z,w,d,angle=0,cloth=P.linen) {
  const g=group(parent,x,z,angle);
  box(g,0,.17,0,w-.12,.20,d-.1,P.walnut,.06);
  box(g,0,.33,0,w,.31,d,cloth,.10);
  box(g,0,.64,-d/2+.13,w,.45,.26,cloth,.105);
  for(const sign of [-1,1]) box(g,sign*(w/2-.11),.55,.045,.21,.37,d-.14,cloth,.095);
  const pads=Math.max(1,Math.round(w/.85));
  for(let i=0;i<pads;i++){
    const px=(w-.5)*((i+.5)/pads-.5);
    box(g,px,.487,.09,(w-.53)/pads,.15,d-.36,cloth,.065);
    const pillow=box(g,px,.67,-d/2+.31,Math.min(.48,w*.44),.36,.15,i%2?P.clay:P.ivory,.065);
    pillow.rotation.z=(i%2?-.22:.15);
    pillow.rotation.x=-.15;
  }
  return g;
}

function table(parent,x,z,w,d,h,angle=0,mat=P.oak) {
  const g=group(parent,x,z,angle);
  box(g,0,h,0,w,.082,d,mat,.035);
  for(const dx of [-1,1]) for(const dz of [-1,1])
    box(g,dx*(w/2-.12),h/2,dz*(d/2-.11),.057,h,.057,P.walnut,.015);
  return g;
}

function chair(parent,x,z,angle=0,cloth=P.linen) {
  const g=group(parent,x,z,angle);
  for(const dx of [-.17,.17]) for(const dz of [-.155,.155])
    box(g,dx,.22,dz,.035,.44,.035,P.oak,.01);
  box(g,0,.45,0,.46,.11,.45,cloth,.05);
  box(g,0,.67,-.20,.44,.40,.09,cloth,.043);
  return g;
}
function roundTable(parent,x,z,w,h,mat=P.ivory) {
  cylinder(parent,x,h-.025,z,w,w,.058,mat);
  cylinder(parent,x,h*.48,z,w*.26,w*.60,h*.91,P.oak);
}
function book(parent,x,z,y,color=P.green) {
  box(parent,x,y,z,.23,.045,.17,color,.008);
  box(parent,x+.005,y,z,.22,.023,.165,P.ivory,.006);
}
function roundedPath(path,w,d,r,x=0,z=0) {
  const left=x-w/2,right=x+w/2,bottom=-z-d/2,top=-z+d/2;
  path.moveTo(left+r,bottom);
  path.lineTo(right-r,bottom);
  path.quadraticCurveTo(right,bottom,right,bottom+r);
  path.lineTo(right,top-r);
  path.quadraticCurveTo(right,top,right-r,top);
  path.lineTo(left+r,top);
  path.quadraticCurveTo(left,top,left,top-r);
  path.lineTo(left,bottom+r);
  path.quadraticCurveTo(left,bottom,left+r,bottom);
  return path;
}

function counterWithBasin(parent,width,depth,top,thickness,bowl,materials) {
  const [w,d,x,z,drop]=bowl;
  const [surface,enamel]=materials;
  const shape=roundedPath(new T.Shape(),width,depth,.013);
  shape.holes.push(roundedPath(new T.Path(),w,d,.031,x,z));
  const deck=new T.Mesh(
    new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:6}).rotateX(-Math.PI/2),
    surface,
  );
  deck.position.y=top-thickness;
  deck.castShadow=true;
  deck.receiveShadow=true;
  parent.add(deck);
  const positions=[];
  const indices=[];
  const outline=roundedPath(new T.Shape(),w,d,.031).getPoints(6);
  const count=outline.length;
  for(const [scale,y] of [[1,top],[.967,top-.027],[.736,top-drop],[0,top-drop-.003]])
    for(const point of outline) positions.push(x+point.x*scale,y,z-point.y*scale);
  for(let ring=0;ring<3;ring++)
    for(let k=0;k<count-1;k++) {
      const a=ring*count+k, b=a+1, c=a+count, d=c+1;
      indices.push(a,b,d,a,d,c);
    }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const sink=new T.Mesh(geometry,enamel);
  sink.receiveShadow=true;
  parent.add(sink);
  cylinder(parent,x,top-drop+.005,z+.018,.025,.026,.008,P.chrome);
  for(let i=0;i<4;i++) cylinder(parent,x-.009+i*.006,top-drop+.010,z+.018,.0018,.0018,.0018,P.hardware);
}

function mixer(parent,x,z,worktop,tall=false) {
  const mount=group(parent,x,z);
  const metal=P.chrome;
  cylinder(mount,0,worktop+.013,0,.028,.029,.025,metal);
  if(tall) {
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(0,worktop+.02,0),new T.Vector3(0,worktop+.228,0),new T.Vector3(0,worktop+.296,.027),
      new T.Vector3(0,worktop+.285,.112),new T.Vector3(0,worktop+.220,.134),
    ]);
    mount.add(new T.Mesh(new T.TubeGeometry(curve,24,.013,12,false),metal));
    cylinder(mount,0,worktop+.223,.134,.018,.018,.036,metal);
  } else {
    cylinder(mount,0,worktop+.069,0,.020,.024,.112,metal);
    box(mount,0,worktop+.109,.045,.039,.033,.115,metal,.013);
    box(mount,0,worktop+.133,.018,.026,.012,.073,metal,.004);
  }
  rod(mount,.012,worktop+.046,0,.056,worktop+.046,0,.010,metal);
  rod(mount,.056,worktop+.046,0,.056,worktop+.086,0,.006,metal);
}

function bathAccessories(parent,x,y,z,scale=1) {
  const tray=group(parent,x,z);
  tray.position.y=y;
  tray.scale.setScalar(scale);
  cylinder(tray,0,.009,0,.107,.105,.017,P.sand,.65);
  cylinder(tray,-.046,.043,.009,.040,.040,.063,P.walnut);
  cylinder(tray,-.046,.077,.009,.041,.041,.009,P.metal);
  box(tray,-.046,.043,.048,.051,.022,.003,P.ivory,.002);
  cylinder(tray,.041,.073,-.008,.031,.030,.121,P.trim);
  cylinder(tray,.041,.141,-.008,.011,.011,.022,P.chrome);
  box(tray,.044,.156,.001,.030,.011,.024,P.chrome,.004);
}

function bathVanity(parent,{vanity,basinWidth,angle}) {
  const g=group(parent,...vanity,angle);
  box(g,0,.443,-.016,basinWidth-.030,.571,.458,P.bathJoinery,.016);
  const doorWidth=(basinWidth-.034)/2;
  for(const side of [-1,1]){
    box(g,side*doorWidth/2,.481,.222,doorWidth-.006,.505,.026,P.bathJoinery,.008);
  }
  box(g,0,.745,.223,basinWidth-.021,.023,.022,P.hardware,.003);
  counterWithBasin(g,basinWidth,.506,.882,.113,[basinWidth-.168,.315,.016,.038,.120],[P.stonePanel,P.basin]);
  mixer(g,.012,-.171,.882);
  bathAccessories(g,-basinWidth*.322,.885,-.094,.68);
  const card=box(g,basinWidth*.325,.960,-.186,.141,.141,.012,P.ivory,.003);
  card.rotation.x=-.22;
  for(let i=0;i<3;i++) box(g,basinWidth*.325,.950+i*.014,-.175,.095,.002,.002,P.trim);
}

function bathMirror(parent,{mirror,angle,mirrorWidth,shelf}) {
  const unit=group(parent,...mirror,angle);
  const y=2.014,h=1.307;
  box(unit,0,y,-.043,mirrorWidth,h,.132,P.track,.004);
  const reflection=new Reflector(new T.PlaneGeometry(mirrorWidth-.012,h-.013),{
    color:0xc9c7c2,clipBias:.003,textureWidth:512,textureHeight:448,
  });
  reflection.position.set(0,y,.026);
  reflection.visible=false;
  unit.add(reflection);
  box(unit,0,y,-.006,mirrorWidth-.012,h-.013,.019,P.mirror,.005);
  const niche=group(unit,shelf,.045);
  box(niche,0,y,-.001,.173,h-.018,.022,P.controlPanel,.002);
  for(const side of [-1,1]) box(niche,side*.083,y,.035,.016,h-.007,.081,P.hardware,.002);
  box(niche,.098,y,.079,.013,h-.023,.010,P.glow,.002);
  for(const y of [1.375,1.646,1.964,2.272,2.655])
    box(niche,0,y,.040,.155,.013,.074,P.hardware,.002);
  for(const [x,y,w,h,mat] of [[-.036,1.449,.035,.10,P.sand],[.035,1.435,.043,.082,P.walnut],[-.038,1.802,.052,.240,P.linen],[.032,1.774,.041,.184,P.ivory],[-.021,2.026,.066,.10,P.trim]]) {
    box(niche,x,y,.057,w,h,.036,mat,.005);
    box(niche,x,y-.010,.076,w*.66,.020,.002,P.ivory,.002);
  }
  for(const x of [shelf+.284,mirrorWidth/2-.013,-mirrorWidth/2+.012])
    box(unit,x,y,.033,.004,h-.009,.005,P.track);
  return reflection;
}

function shower(parent,room,isSuite) {
  const [x,z]=room.shower;
  const w=room.glassWidth,left=x-w/2,right=x+w/2;
  const panelTop=2.315;
  const north=isSuite?2.994:1.802;
  const side=isSuite?11.467:3.929;
  const direction=isSuite?-1:1;
  const glassMiddle=x-w*.185*direction;
  box(parent,x,.013,(north+z)*.5,w,.024,z-north,P.bathFloor,.006);
  box(parent,x,.024,z,w,.045,.021,P.hardware,.002);
  box(parent,x,panelTop,z,w,.025,.037,P.hardware,.003);
  for(const edge of [left,right]) box(parent,edge,panelTop/2,z,.023,panelTop,.033,P.hardware,.003);
  const glassHalves=[[left,glassMiddle],[glassMiddle,right]];
  for(const [start,end] of glassHalves) {
    box(parent,(start+end)/2,panelTop/2,z,end-start-.014,panelTop-.056,.012,P.showerGlass);
  }
  box(parent,glassMiddle,1.174,z,.008,panelTop-.055,.019,P.chrome,.002);
  const handleX=glassMiddle+direction*.255;
  for(const offset of [-.141,.141])
    rod(parent,handleX+offset,.965,z,handleX+offset,.965,z+.040,.007,P.chrome);
  rod(parent,handleX-.141,.965,z+.038,handleX+.141,.965,z+.038,.009,P.chrome);
  const riser=side+direction*.071;
  const centerZ=north+.431;
  rod(parent,riser,1.03,centerZ,riser,2.23,centerZ,.011,P.chrome);
  rod(parent,riser,2.23,centerZ,riser+direction*.242,2.23,centerZ,.011,P.chrome);
  const outlet=riser+direction*.243;
  cylinder(parent,outlet,2.207,centerZ,.111,.109,.023,P.chrome);
  cylinder(parent,outlet,2.194,centerZ,.104,.103,.005,P.screen);
  for(const delta of [-.125,.125])
    cylinder(parent,riser,.999,centerZ+delta,.024,.022,.092,P.chrome);
  rod(parent,riser,.996,centerZ-.162,riser,.996,centerZ+.156,.020,P.chrome);
  const wand=rod(parent,riser+direction*.051,1.445,centerZ-.113,riser+direction*.092,1.635,centerZ-.073,.016,P.chrome);
  wand.castShadow=false;
  const hose=new T.CatmullRomCurve3([
    new T.Vector3(riser,.969,centerZ-.105),new T.Vector3(riser+direction*.035,.778,centerZ-.177),
    new T.Vector3(riser+direction*.095,.731,centerZ-.205),new T.Vector3(riser+direction*.131,.889,centerZ-.218),
    new T.Vector3(riser+direction*.050,1.445,centerZ-.113),
  ]);
  parent.add(new T.Mesh(new T.TubeGeometry(hose,20,.006,8,false),P.chrome));
  box(parent,side+direction*.084,1.197,north+.170,.152,.041,.293,P.bathTile,.012);
  for(const [delta,h,color] of [[.084,.123,P.trim],[.169,.181,P.walnut],[.228,.145,P.sand]]) {
    cylinder(parent,side+direction*.081,1.221+h/2,north+delta,.026,.026,h,color);
  }
  box(parent,x+direction*.56,.029,north+.110,.212,.006,.060,P.chrome,.006);
  for(let i=0;i<7;i++) box(parent,x+direction*.56+(i-3)*.024,.033,north+.110,.010,.004,.041,P.hardware);
}

function bathMat(parent,x,z) {
  box(parent,x,.022,z,.674,.026,.389,P.ivory,.021);
  for(let i=0;i<33;i++)
    box(parent,x+(i-16)*.016,.037,z,.006,.005,.256,P.sand,.002);
  for(const side of [-1,1]) {
    const slipper=group(parent,x+side*.061,z-.027,Math.PI+.13*side);
    box(slipper,0,.053,0,.092,.025,.187,P.linen,.011);
    oval(slipper,0,.066,.042,.046,.028,.062,P.sand);
    for(const offset of [-.024,0,.024])
      box(slipper,offset,.091,.052,.008,.004,.054,P.linen,.002);
  }
}

function addBathrooms(parent) {
  const mirrors={};
  for(const [id,room] of Object.entries(bathroomFurniture)) {
    const fixed=group(parent);
    fixed.userData.fixed=true;
    bathVanity(fixed,room);
    mirrors[id]=bathMirror(fixed,room);
    shower(fixed,room,id==='suite');
    const seat=group(fixed,...room.toilet,room.angle);
    seat.userData.detail='Bathroom_Toilet';
    bathMat(parent,...room.bathmat);
  }
  return mirrors;
}

function art(parent,x,z,y,angle,w=.75,h=.62) {
  const g=group(parent,x,z,angle);
  box(g,0,y,0,w+.035,h+.035,.035,P.oak);
  box(g,0,y,.021,w,h,.015,P.ivory);
  for(let i=0;i<4;i++){
    const shape=oval(g,(-.23+i*.14)*w,y+Math.sin(i*2.6)*h*.18,.033,w*(.16+i*.028),h*.27,.007,[P.sand,P.clay,P.green,P.trim][i]);
    shape.rotation.z=.40-i*.17;
  }
}
function primaryBed(parent,{bed,width,length}) {
  const g=group(parent,...bed,Math.PI/2);
  box(g,.034,.010,.16,width+.63,.019,length+.68,P.rug,.032);
  box(g,0,.100,0,width-.11,.176,length-.10,P.walnut,.031);
  box(g,0,.237,.018,width+.082,.289,length,P.wallFabric,.060);
  box(g,0,.428,.014,width,.249,length-.028,P.ivory,.064);
  box(g,0,.591,-length/2+.011,width+.16,.71,.112,P.wallFabric,.045);
  box(g,0,.162,length/2-.044,width*.96,.011,.019,P.glow,.003);
  for(const side of [-1,1]){
    box(g,side*(width/2-.037),.158,.022,.014,.013,length*.89,P.glow,.003);
    const px=side*(width/2+.247);
    box(g,px,.235,-.718,.426,.326,.425,P.trim,.059);
    box(g,px,.311,-.504,.361,.111,.016,P.cabinet,.009);
    box(g,px,.319,-.494,.077,.022,.012,P.hardware,.003);
    if(side===1){
      cylinder(g,px,.469,-.718,.036,.046,.151,P.ivory);
      oval(g,px,.575,-.718,.125,.071,.123,P.glow).castShadow=false;
    }
  }
  const covers=group(g);
  covers.userData.detail='Primary_Duvet';
  covers.scale.x=width/1.84;
  box(covers,0,.549,.34,width,.084,1.28,P.linen,.046);
}

function cabinet(parent,x,z,w,d,h,angle=0,color=P.cabinet) {
  const g=group(parent,x,z,angle);
  g.userData.fixed=true;
  box(g,0,h/2,0,w,h,d,color,.02);
  const doors=Math.max(1,Math.round(w/.46));
  for(let i=0;i<doors;i++){
    const dx=w*((i+.5)/doors-.5);
    box(g,dx,h/2,d/2,w/doors-.018,h-.04,.025,color,.014);
    const tall=h>1.45;
    box(g,dx+w/doors*.37,Math.min(h*.75,1.13),d/2+.020,tall?.016:.042,tall?.23:.015,.020,P.hardware,.004);
  }
  return g;
}

function linenTexture(material) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(128,128);
  const random=randomSource(796);
  for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
    const shade=195+(x%3)*9+(y%3)*9+random()*16;
    const i=(y*128+x)*4;
    pixels.data.set([shade,shade,shade,255],i);
  }
  ctx.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(5,5);
  material.bumpMap=texture;
  material.bumpScale=.010;
}
linenTexture(P.linen);
linenTexture(P.ivory);
linenTexture(P.rug);

function cushion(parent,x,z,y,w,h,d,mat,tilt=0) {
  const c=box(parent,x,y,z,w,h,d,mat,Math.min(w,h,d)*.42);
  c.rotation.z=tilt;
  return c;
}
function consoleTable(parent,x,z,w,d,h,mat) {
  const g=group(parent,x,z);
  const top=cylinder(g,0,h,0,w/2,w/2,.068,mat,d/w);
  top.rotation.y=.08;
  cylinder(g,0,h*.49,0,d*.22,d*.27,h*.94,P.ivory,1.22);
  return g;
}
function arrangement(parent,x,z,y,scale=1,tall=false) {
  const g=group(parent,x,z);
  g.position.y=y;
  g.scale.setScalar(scale);
  if(tall) {
    cylinder(g,0,.176,0,.037,.066,.352,P.clay);
    cylinder(g,0,.303,0,.059,.038,.075,P.clay);
  } else {
    oval(g,0,.15,0,.118,.16,.105,P.clay);
    cylinder(g,0,.249,0,.049,.046,.087,P.clay);
  }
  const random=randomSource(276);
  for(let i=0;i<18;i++) {
    const a=i*2.399;
    const r=.04+random()*.17;
    const px=Math.cos(a)*r,pz=Math.sin(a)*r;
    const base=tall?.329:.23;
    const py=(tall?.55:.42)+random()*.14;
    const end=new T.Vector3(px,py,pz);
    const stem=cylinder(g,px/2,(py+base)/2,pz/2,.003,.005,end.distanceTo(new T.Vector3(0,base,0)),P.branches);
    stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(new T.Vector3(0,base,0)).normalize());
    for(let j=0;j<4;j++){
      const b=j*Math.PI/2+a;
      oval(g,px+Math.cos(b)*.025,py,pz+Math.sin(b)*.025,.030,.015,.023,i%4?P.petal:P.ivory);
    }
    oval(g,px,py,pz,.012,.020,.012,P.sand);
  }
}
function lounge(parent,x,z,angle) {
  const g=group(parent,x,z,angle);
  box(g,0,.38,0,.61,.095,.66,P.oak,.035);
  box(g,0,.44,.025,.54,.135,.57,P.linen,.053);
  const back=box(g,0,.69,-.25,.57,.43,.14,P.linen,.055);
  back.rotation.x=-.15;
  for(const side of [-.29,.29]){
    box(g,side,.58,-.014,.046,.052,.65,P.oak,.023);
    for(const front of [-.22,.24]) box(g,side,.285,front,.036,.57,.041,P.oak,.015);
  }
  cushion(g,.032,-.17,.68,.32,.26,.12,P.clay,.21);
  return g;
}
function shelf(parent,x,z,w,d,h,angle=0) {
  const g=group(parent,x,z,angle);
  box(g,0,h/2,-d*.43,w,h,.038,P.walnut);
  for(const side of [-1,1]) box(g,side*(w/2-.02),h/2,0,.04,h,d,P.oak);
  for(let row=0;row<5;row++){
    const y=.15+row*(h-.15)/4;
    box(g,0,y,0,w,.040,d,P.oak);
    if(row===4) continue;
    if(row%2===0){
      for(let i=0;i<4;i++){
        const book=box(g,-w*.23+i*.043,y+.11,0,.030,.18+i*.018,.15,i%2?P.linen:P.clay,.004);
        book.rotation.z=i*.045;
      }
    }else{
      cylinder(g,.10,y+.105,0,.054,.061,.18,P.ivory);
      oval(g,-.08,y+.084,0,.073,.063,.052,P.stonePanel);
    }
  }
  return g;
}
function contactShadow(parent,x,z,w,d,level=.023,opacity=.28) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const falloff=ctx.createRadialGradient(32,32,4,32,32,32);
  falloff.addColorStop(0,'rgba(47,33,21,.73)');
  falloff.addColorStop(.42,'rgba(47,33,21,.56)');
  falloff.addColorStop(1,'rgba(47,33,21,0)');
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,64,64);
  const material=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity,depthWrite:false});
  const mesh=new T.Mesh(new T.PlaneGeometry(w,d),material);
  mesh.position.set(x,level,z);
  mesh.rotation.x=-Math.PI/2;
  parent.add(mesh);
}
function finishLiving(host) {
  const living=group(host);
  const {rug,sofa,lounge:accent,mainTable,smallTable,ottoman:foot,drinkTable,easel}=livingFurniture;
  const rugSlot=group(living,...rug);
  rugSlot.position.y=.011;
  rugSlot.userData.detail='Living_Rug';
  const carpet=new T.Mesh(new T.CircleGeometry(1,80),P.rug);
  carpet.rotation.x=-Math.PI/2;
  carpet.position.y=.006;
  carpet.scale.set(1.75,2.05,1);
  carpet.receiveShadow=true;
  rugSlot.add(carpet);
  const inner=new T.Mesh(new T.RingGeometry(.61,.65,64),P.linen);
  inner.rotation.x=-Math.PI/2;
  inner.position.set(.07,.008,.020);
  inner.scale.set(1.75,2.05,1);
  inner.receiveShadow=true;
  rugSlot.add(inner);
  contactShadow(living,...sofa,1.58,3.21,.024,.60);
  contactShadow(living,...mainTable,1.09,1.54,.022,.43);
  contactShadow(living,...accent,1.03,1.05,.029,.54);
  contactShadow(living,.35,6.50,1.20,4.13,.021,.54);
  couch(living,...sofa,2.68,.89,-Math.PI/2,P.linen).userData.detail='Living_Sofa';
  lounge(living,...accent,2.80).userData.detail='Living_Accent_Chair';
  const longTable=consoleTable(living,...mainTable,1.19,.72,.38,P.counter);
  longTable.rotation.y=Math.PI/2-.14;
  longTable.userData.detail='Main_Coffee_Table';
  consoleTable(living,...smallTable,.61,.47,.29,P.oak).userData.detail='Small_Coffee_Table';
  const ottoman=group(living,...foot,.33);
  ottoman.userData.detail='Pebble_Ottoman';
  oval(ottoman,0,.17,0,.26,.17,.27,P.ivory);
  arrangement(living,mainTable[0]+.025,mainTable[1]+.36,.409,.88);
  book(living,smallTable[0]+.027,smallTable[1]-.043,.328,P.walnut);
  book(living,smallTable[0]+.007,smallTable[1]-.033,.360,P.linen);
  const tea=group(living,mainTable[0]-.045,mainTable[1]-.24,.23);
  tea.position.y=.408;
  tea.userData.detail='Tea_Set';
  tea.userData.objectWidth=.30;
  cylinder(tea,0,.014,0,.073,.070,.023,P.ivory);
  cylinder(tea,0,.038,0,.039,.030,.040,P.counter);
  roundTable(living,...drinkTable,.168,.515,P.counter);
  shelf(living,4.67,8.33,.73,.29,2.35,-Math.PI/2);
  const mountedArt=group(living,4.776,7.57,-Math.PI/2);
  pictureSurface(mountedArt,0,1.553,0,.35,.43,sofaWallArt,P.oak,0);
  cylinder(living,3.87,.74,8.31,.018,.031,1.40,P.metal);
  cylinder(living,3.87,1.46,8.31,.115,.147,.235,P.ivory);
  cylinder(living,3.87,.042,8.31,.152,.152,.033,P.oak);
  plant(living,3.78,9.60,.77,0,true);
  addEasel(living,...easel);
}

function addEasel(parent,x,z) {
  const holder=group(parent,x,z,2.89);
  for(const side of [-1,1]) {
    const leg=box(holder,side*.242,.71,.055,.035,1.45,.037,P.oak,.005);
    leg.rotation.x=-.11;
    leg.rotation.z=side*.13;
  }
  const back=box(holder,0,.675,-.19,.034,1.39,.043,P.walnut,.004);
  back.rotation.x=.405;
  box(holder,0,.718,.139,.502,.030,.095,P.oak,.006);
  box(holder,0,1.227,.072,.265,.034,.044,P.oak,.005);
  box(holder,0,.973,.077,.023,.598,.024,P.walnut,.004);
  pictureSurface(holder,0,.955,.117,.46,.43,easelArt,P.walnut,-.12);
}

function addFurniture(host) {
  finishLiving(host);

  const dining=group(host,2.72,3.59,Math.PI/2);
  table(dining,0,0,1.62,.86,.77,0,P.counter).userData.detail='Dining_Table';
  for(const z of [3.20,3.95]) chair(host,2.00,z,Math.PI/2).userData.detail='Dining_Horseshoe_Chair';
  const bench=group(host,3.48,3.59,Math.PI/2);
  bench.userData.detail='Dining_Banquette';
  box(bench,0,.42,0,1.28,.15,.40,P.linen,.055);
  for (const px of [-.38,.38]) for (const pz of [-.23,.23])
    cylinder(dining,px,.823,pz,.095,.085,.019,P.ivory);
  arrangement(dining,.23,0,.817,.65);
  box(host,3.682,.688,3.59,.057,.43,1.19,P.linen,.026);
  art(host,3.68,3.67,1.57,-Math.PI/2,1.03,.67);
  const fixture=group(host,2.72,3.59,Math.PI/2);
  fixture.name='ceilingFixture';
  box(fixture,0,2.61,0,.77,.035,.075,P.metal);
  for(const dx of [-.30,.30]) {
    const pendant=group(fixture,dx,0);
    pendant.position.y=2.255;
    pendant.userData.detail='Dining_Pendant';
    oval(pendant,0,0,0,.184,.088,.153,P.ivory);
  }

  addEntryCabinet(host);
  addKitchenCabinets(host);
  cabinet(host,.39,9.60,1.42,.44,.94,Math.PI/2);
  addStudyFurniture(host);
  addSecondaryFurniture(host);
  addPrimaryFurniture(host);
  return addBathrooms(host);
}

function addEntryCabinet(host) {
  const fixed=group(host,.057,0,Math.PI/2);
  fixed.userData.fixed=true;
  const face=.374;
  const joinery=P.foyerJoinery;
  box(fixed,-1.041,1.361,.160,1.592,2.675,.412,joinery,.006);
  for(const [center,w] of [[-1.041,1.592],[-2.349,1.248]]) {
    box(fixed,center,.030,.349,w,.056,.023,P.hardware,.003);
  }
  for(const [start,end] of [[-.253,-.788],[-.797,-1.285],[-1.296,-1.837]]) {
    box(fixed,(start+end)/2,1.363,face,Math.abs(end-start),2.660,.032,joinery,.006);
  }
  box(fixed,-1.848,1.358,face+.008,.012,2.642,.009,P.hardware,.003);
  const niche=group(fixed,-2.337);
  box(niche,-.072,.479,.173,.953,.816,.392,joinery,.006);
  box(niche,-.072,2.150,.172,.955,1.069,.393,joinery,.007);
  box(niche,-.072,1.255,-.016,.953,.661,.044,P.stonePanel,.009);
  for(const side of [-1,1]) box(niche,side*.453,1.32,.182,.029,.769,.375,joinery,.006);
  box(niche,-.072,.909,.191,.947,.042,.429,P.stonePanel,.008);
  box(niche,-.072,.729,face,.946,.304,.035,joinery,.005);
  box(niche,-.072,.560,face+.013,.941,.016,.009,P.hardware,.002);
  for(const px of [-.304,.165]) {
    box(niche,px,.316,face,.463,.468,.040,joinery,.006);
    box(niche,px,2.139,face,.461,1.053,.040,joinery,.007);
  }
  box(niche,-.073,1.60,.083,.918,.017,.215,P.stonePanel,.008);
  box(niche,-.073,1.598,.256,.876,.010,.027,P.glow,.003);
  const light=new T.PointLight('#ffd397',.76,1.16);
  light.position.set(-.24,1.562,.178);
  niche.add(light);
  pictureSurface(niche,-.062,1.094,.093,.462,.337,entryArt,P.ochreFrame,-.15);
  const sculpture=group(niche,-.363,.213);
  const silhouette=new T.CatmullRomCurve3([
    new T.Vector3(-.065,.937,0),new T.Vector3(-.082,1.093,0),new T.Vector3(0,1.105,0),
    new T.Vector3(.079,1.082,0),new T.Vector3(.082,.952,0),new T.Vector3(0,.937,0),
  ],true);
  sculpture.add(new T.Mesh(new T.TubeGeometry(silhouette,24,.027,10,true),P.ceramic));
  oval(sculpture,.016,1.133,.003,.042,.058,.026,P.ceramic);
  box(niche,.186,.939,.262,.316,.024,.174,P.walnut,.010);
  cylinder(niche,.190,.966,.257,.061,.048,.030,P.ceramic,.78);
  box(niche,.183,.985,.262,.031,.011,.056,P.hardware,.005);
  for(const side of [-1,1]) oval(niche,.274+side*.034,.961,.308,.031,.007,.023,P.screen);
  rod(niche,.271,.962,.305,.276,.962,.305,.003,P.metal);
  oval(niche,.287,.987,.219,.044,.042,.040,P.ceramic);
  for(const skew of [-.023,.01,.019]) rod(niche,.288,1.01,.219,.28+skew,1.14,.198,.0025,P.oak);
}

function addKitchenCabinets(host) {
  const fixed=group(host);
  fixed.userData.fixed=true;
  const enamel=P.kitchenLacquer;
  const north=group(fixed,2.685,.419);
  box(north,0,.448,-.019,1.649,.741,.602,enamel,.011);
  box(north,0,.087,.255,1.63,.122,.031,P.hardware,.003);
  box(north,0,.901,0,1.714,.044,.652,P.stonePanel,.008);
  for(const [x,w] of [[-.67,.286],[.612,.42]])
    box(north,x,.489,.301,w,.733,.026,enamel,.006);
  box(north,-.193,.542,.301,.640,.45,.038,P.hardware,.009);
  box(north,-.193,.547,.325,.599,.374,.012,P.screen,.006);
  box(north,-.193,.681,.358,.557,.022,.060,P.chrome,.005);
  box(north,-.193,.819,.312,.673,.110,.029,enamel,.006);

  box(north,-.046,.929,.011,.784,.016,.524,P.hardware,.012);
  for(const [offset,scale] of [[-.253,1],[.205,.81]]) {
    cylinder(north,offset,.950,.013,.127*scale,.138*scale,.022,P.hardware);
    const dinner=group(north,offset,.016);
    dinner.position.y=.960;
    dinner.scale.setScalar(scale);
    dinner.userData.detail='Kitchen_Lidded_Pot';
    cylinder(north,offset,.947,.202,.020,.022,.027,P.chrome);
  }
  box(north,-.056,1.373,-.267,1.618,.870,.023,P.stonePanel);
  box(north,-.180,1.452,-.248,1.134,.438,.058,P.screen,.005);
  box(north,-.180,1.539,-.215,1.128,.086,.016,P.hardware,.004);
  box(north,-.180,1.230,-.200,1.100,.012,.030,P.glow,.003);
  box(north,0,2.125,-.124,1.663,.942,.407,enamel,.007);
  for(const x of [-.552,0,.552]) box(north,x,2.131,.091,.544,.930,.027,enamel,.008);
  box(north,-.058,2.528,.106,1.429,.127,.019,P.trim,.004);
  for(const [x,y,w,d,angle] of [[.50,1.076,.241,.279,.20],[.631,1.124,.207,.353,-.04]]) {
    const board=box(north,x,y,-.190,w,d,.020,P.oak,.014);
    board.rotation.x=-.14;
    board.rotation.z=angle;
    box(north,x,y+d/2-.005,-.196,.057,.090,.020,P.oak,.017);
  }

  const sink=group(fixed,3.382,1.399,-Math.PI/2);
  box(sink,0,.411,-.025,1.350,.666,.594,enamel,.005);
  box(sink,0,.823,.192,1.364,.107,.090,enamel,.005);
  box(sink,0,.091,.248,1.340,.124,.030,P.track,.003);
  for(const x of [-.333,.333]) box(sink,x,.468,.313,.656,.742,.028,enamel,.008);
  counterWithBasin(sink,1.466,.680,.921,.041,[.707,.435,-.019,-.004,.137],[P.stonePanel,P.sinkSteel]);
  mixer(sink,.011,-.258,.921,true);
  cylinder(sink,-.352,.986,-.224,.011,.013,.132,P.screen);
  rod(sink,-.352,1.041,-.229,-.352,1.074,-.179,.007,P.chrome);
  for(let i=0;i<6;i++) box(sink,.392+i*.027,.920,.001,.006,.004,.256,P.chrome,.002);
  const upper=group(fixed,3.493,2.254,-Math.PI/2);
  box(upper,0,2.123,-.012,.914,.983,.404,enamel,.006);
  for(const x of [-.228,.228]) box(upper,x,2.123,.205,.446,.969,.029,enamel,.006);
  box(upper,.08,1.332,-.186,.109,.073,.017,P.hardware,.003);
  box(upper,-.076,1.332,-.186,.128,.073,.017,P.trim,.003);

  const peninsula=group(fixed,2.775,2.345);
  box(peninsula,0,.462,-.008,1.694,.814,.574,enamel,.008);
  box(peninsula,0,.093,-.257,1.648,.131,.033,P.track,.004);
  box(peninsula,0,.898,.029,1.739,.053,.658,P.stonePanel,.010);
  box(peninsula,-.862,.453,.030,.046,.901,.657,P.stonePanel,.008);
  for(const [x,w] of [[.041,.580],[.587,.497]]) {
    box(peninsula,x,.487,-.294,w,.708,.028,enamel,.007);
    box(peninsula,x,.795,-.309,w-.021,.018,.011,P.metal,.004);
  }
  for(const [y,h] of [[.264,.256],[.495,.188],[.722,.240]]) {
    box(peninsula,-.537,y,-.295,.556,h,.030,enamel,.007);
    box(peninsula,-.537,y+h/2-.017,-.313,.529,.013,.009,P.metal,.003);
  }
  const binder=box(peninsula,-.540,1.046,.069,.217,.230,.015,P.ivory,.007);
  binder.rotation.x=-.24;
  cylinder(peninsula,.156,.991,.072,.061,.052,.142,P.clay);
  cylinder(peninsula,.156,1.066,.072,.020,.025,.023,P.clay);
  const kettle=group(peninsula,.566,-.028,.27);
  oval(kettle,0,.994,0,.090,.088,.079,P.ivory);
  cylinder(kettle,0,1.071,0,.044,.050,.015,P.metal);
  for(const side of [-1,1]) rod(kettle,.042,1.015+side*.047,0,.109,1.015+side*.047,0,.009,P.chrome);
  rod(kettle,.109,.966,0,.109,1.067,0,.009,P.chrome);
  arrangement(fixed,3.345,.710,.921,.59,true);

  // The sliding leaves are parked at the ends of the ceiling track in the footage.
  for(const [x,z,angle,w,bottom] of [[1.814,.718,Math.PI/2,.57,.025],[3.443,2.650,0,.543,.933]]) {
    const parked=group(fixed,x,z,angle);
    for(const offset of [-.040,0,.040]){
      const leaf=group(parked,0,offset);
      const top=2.640;
      box(leaf,0,(top+bottom)*.5,0,w-.029,top-bottom-.037,.008,P.showerGlass);
      for(const side of [-1,1]) box(leaf,side*(w/2-.009),(top+bottom)*.5,0,.018,top-bottom,.025,P.hardware);
      for(const y of [bottom+.015,top-.018]) box(leaf,0,y,0,w,.027,.025,P.hardware);
    }
  }
}

function rod(parent,x1,y1,z1,x2,y2,z2,r,material=P.metal) {
  const direction=new T.Vector3(x2-x1,y2-y1,z2-z1);
  const bar=cylinder(parent,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,r,r,direction.length(),material);
  bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
  return bar;
}

function hangingItem(parent,name,x,y,z,angle=0,scale=1) {
  const item=group(parent,x,z,angle);
  item.position.y=y;
  item.scale.setScalar(scale);
  item.userData.detail=name;
  return item;
}

function openClothesCabinet(parent,x,z,run,angle,displayExtras=false) {
  const unit=group(parent,x,z,angle);
  unit.userData.fixed=true;
  box(unit,0,1.294,-.228,run,2.53,.029,P.cabinet,.011);
  box(unit,0,.288,.004,run,.512,.498,P.cabinet,.013);
  box(unit,0,.555,.014,run+.026,.039,.543,P.counter,.009);
  box(unit,0,2.390,.020,run+.019,.081,.52,P.oak,.008);
  box(unit,0,2.345,.239,run-.08,.010,.026,P.glow,.003);
  box(unit,0,.059,.246,run-.066,.012,.024,P.glow,.003);
  for(const sign of [-1,1]) {
    box(unit,sign*(run/2-.017),1.468,.011,.036,1.82,.466,P.oak,.006);
    for(const y of [.173,.396]) {
      box(unit,sign*run*.253,y,.267,run*.47,.204,.022,P.trim,.006);
      box(unit,sign*run*.253,y+.018,.288,.059,.016,.019,P.metal,.005);
    }
  }
  rod(unit,-run*.45,2.185,.129,run*.45,2.185,.129,.014);
  hangingItem(unit,'Bedroom_Jacket',displayExtras?.17:-.16,2.19,.125,0,displayExtras?.99:1.0);
  if(!displayExtras) hangingItem(unit,'Bedroom_Hanging_Bag',run*.29,2.18,.106,.11,.63);
  const light=new T.PointLight('#ffd6a2',.72,1.62);
  light.position.set(0,2.237,.211);
  unit.add(light);
  if(displayExtras) {
    const mat=P.walnut;
    const end=-run*.39;
    for(const px of [end-.096,end+.096])
      box(unit,px,1.419,-.112,.026,1.815,.232,mat,.004);
    for(const y of [.69,1.158,1.62,2.075])
      box(unit,end,y,-.10,.198,.037,.254,mat,.003);
    for(const [y,r] of [[.617,.19],[.679,.163]]) {
      cylinder(unit,.357,y,.068,r,r,.056,P.trim,.82);
      cylinder(unit,.357,y+.025,.068,r+.004,r+.004,.012,P.metal,.82);
    }
    cylinder(unit,.348,.726,.071,.143,.148,.027,P.sand,.89);
    cylinder(unit,.348,.772,.071,.083,.107,.081,P.sand,.86);
  }
  return unit;
}

function addStudyFurniture(host) {
  const {bed,width,length,desk,stool}=bedroomFurniture.study;
  const fixed=group(host);
  fixed.userData.fixed=true;
  box(fixed,8.665,.092,3.052,1.86,.174,1.53,P.oak,.022);
  box(fixed,7.739,.131,3.053,.010,.031,1.45,P.glow,.003);
  box(fixed,8.661,.133,3.798,1.78,.022,.016,P.glow,.003);
  box(fixed,9.577,.652,3.074,.040,.59,1.40,P.wallFabric,.019);
  box(fixed,9.548,.956,3.074,.015,.023,1.36,P.glow,.003);
  const bedding=group(host,...bed,-Math.PI/2);
  box(bedding,0,.309,0,width+.09,.253,length+.05,P.oak,.022);
  box(bedding,0,.503,0,width,.262,length,P.ivory,.055);
  box(bedding,0,.634,-.271,width+.025,.086,1.31,P.linen,.032);
  const throwSlot=group(bedding,-.075,.008);
  throwSlot.userData.detail='Study_Throw';
  box(throwSlot,0,.656,.35,.66,.047,1.0,P.linen,.020);
  for(const [offset,material] of [[-.24,P.sand],[.22,P.ivory]])
    cushion(bedding,offset,-.721,.724,.44,.166,.36,material,offset*.6);

  const floatingDesk=group(fixed,...desk);
  box(floatingDesk,0,.755,0,1.92,.049,.655,P.counter,.012);
  box(floatingDesk,0,.676,.015,1.89,.101,.625,P.oak,.007);
  for(const px of [-.62,0,.62]) {
    box(floatingDesk,px,.701,.331,.599,.087,.028,P.cabinet,.009);
    box(floatingDesk,px,.647,.337,.164,.012,.015,P.walnut,.003);
  }
  for(const px of [-.908,.895]) box(floatingDesk,px,.364,-.087,.054,.69,.49,P.oak,.007);
  box(floatingDesk,0,.359,-.273,1.86,.68,.029,P.cabinet,.009);
  const seat=group(host,...stool);
  cylinder(seat,0,.169,0,.177,.143,.327,P.trim);
  box(seat,.004,.122,.156,.013,.220,.019,P.walnut,.006);
  box(seat,0,.342,0,.388,.095,.309,P.linen,.046);
  book(host,desk[0]+.12,desk[1]+.026,.805,P.clay);
  book(host,desk[0]+.087,desk[1]-.025,.834,P.oak);
  cylinder(host,desk[0]-.18,.809,desk[1]+.10,.108,.102,.016,P.trim,.91);
  cylinder(host,desk[0]-.18,.837,desk[1]+.10,.048,.037,.052,P.clay);
  box(floatingDesk,-.16,.339,-.248,.144,.047,.010,P.hardware,.007);
  plant(host,6.68,2.134,.58,.781,true);
  openClothesCabinet(host,6.060,3.207,1.62,Math.PI/2,true);
  const nightstand=group(host,8.97,4.026);
  cylinder(nightstand,0,.224,0,.191,.161,.439,P.trim);
  cylinder(nightstand,0,.463,0,.220,.212,.051,P.ivory);
}

function addSecondaryFurniture(host) {
  const {daybed,width,depth,desk,chair:chairAt,bag,books}=bedroomFurniture.secondary;
  const exteriorWall=group(host);
  exteriorWall.userData.fixed=true;
  box(exteriorWall,6.39,.092,8.794,2.40,.17,1.455,P.oak,.015);
  box(exteriorWall,6.39,.105,8.071,2.35,.024,.014,P.glow,.004);
  const platform=group(exteriorWall,...daybed);
  box(platform,0,.398,.424,width,.43,.181,P.oak,.014);
  box(platform,0,.563,-.003,width,.072,depth,P.oak,.012);
  box(platform,0,.231,-.049,width,.071,depth,P.trim,.008);
  for(const edge of [-.485,-.159,.159,.485]) box(platform,width*edge,.392,-.053,.038,.273,.963,P.oak,.009);
  box(platform,0,.278,-depth/2+.015,width-.05,.028,.014,P.glow,.004);
  for (const side of [-.32,.32]) {
    box(platform,side*width,.313,-.331,.53,.076,.390,P.oak,.009);
    for(let i=0;i<2;i++) book(platform,side*width-.06,-.31,.366+i*.034,i?P.sand:P.linen);
  }
  const daybedSoft=group(host,...daybed);
  box(daybedSoft,0,.707,-.010,width-.025,.220,depth-.027,P.linen,.041);
  for(const [z,mat] of [[-.299,P.sand],[-.045,P.ivory],[.218,P.linen]]) {
    const cushionItem=cushion(daybedSoft,-.845,z,.925,.285,.307,.267,mat,-.12);
    cushionItem.rotation.y=.09;
  }
  const daybedThrow=group(daybedSoft,.205,.041,-.04);
  daybedThrow.userData.detail='Secondary_Daybed_Throw';
  box(daybedThrow,0,.839,-.06,.43,.042,.93,P.clay,.018);

  const rug=group(host,5.998,7.075,.015);
  box(rug,0,.015,0,1.74,.023,2.16,P.rug,.018);
  for(const offset of [-.60,.64]) box(rug,offset,.029,0,.018,.006,1.99,P.clay);
  for(const offset of [-.87,.05,.86]) box(rug,0,.03,offset,1.65,.005,.015,P.clay);

  cabinet(host,5.73,5.86,.97,.46,2.46,0,P.cabinet);
  const shelves=group(host,...desk,Math.PI/2);
  shelves.userData.fixed=true;
  box(shelves,0,1.289,-.159,1.98,2.43,.042,P.trim,.008);
  for(const column of [-.967,-.344,.344,.967]) box(shelves,column,1.283,.002,.041,2.49,.389,P.oak,.010);
  for(const y of [.273,1.35,1.79,2.27]) box(shelves,0,y,.006,1.99,.036,.375,P.counter,.009);
  box(shelves,0,.742,.104,1.97,.070,.554,P.counter,.018);
  box(shelves,0,.682,.203,1.92,.095,.253,P.cabinet,.009);
  for(const px of [-.64,0,.64]) {
    const led=box(shelves,px,1.326,.154,.59,.010,.023,P.glow,.004);
    led.castShadow=false;
    for(let i=0;i<4;i++) box(shelves,px-.107+i*.057,1.486,.041,.043,.232,.141,i%2?P.clay:P.sand,.006);
    const a=new T.CatmullRomCurve3([
      new T.Vector3(px,2.159,-.117),new T.Vector3(px,2.344,-.071),
      new T.Vector3(px,2.367,.109),new T.Vector3(px,2.208,.171),
    ]);
    const hook=new T.Mesh(new T.TubeGeometry(a,12,.010,8,false),P.metal);
    shelves.add(hook);
    oval(shelves,px,2.174,.172,.076,.064,.076,P.glow).castShadow=false;
  }
  const drawing=group(shelves,0,.194);
  drawing.rotation.x=-.15;
  art(drawing,0,0,1.080,0,.589,.57);
  box(shelves,0,.762,.276,.61,.024,.075,P.oak,.006);

  chair(host,...chairAt,-Math.PI/2,P.linen).userData.detail='Secondary_Desk_Chair';
  const beanBag=group(host,...bag,-2.08);
  beanBag.userData.detail='Secondary_Animal_Ottoman';
  oval(beanBag,0,.167,0,.26,.16,.34,P.ivory);
  hangingItem(host,'Secondary_Ukulele',bag[0]+.23,.025,bag[1]-.31,2.78,.97);
  for(let i=0;i<5;i++){
    const volume=group(host,books[0]+i*.006,books[1],.12+i*.17);
    book(volume,0,0,.039+i*.026,[P.oak,P.green,P.clay,P.linen,P.walnut][i]);
  }
  for (const [z,y,w,h] of [[6.77,1.52,.34,.47],[7.21,1.87,.32,.42],[7.43,1.41,.29,.36]])
    art(host,7.584,z,y,-Math.PI/2,w,h);
}

function addPrimaryFurniture(host) {
  primaryBed(host,bedroomFurniture.primary);
  const room=group(host);
  room.userData.fixed=true;
  for(let i=0;i<6;i++){
    const z=6.16+i*.414;
    box(room,7.812,1.842,z,.037,1.65,.405,P.trim,.006);
  }
  box(room,7.841,1.006,7.28,.055,.237,2.50,P.clay,.009);
  box(room,7.849,1.131,7.28,.019,.016,2.50,P.glow,.004);
  cylinder(room,8.12,2.008,8.37,.009,.009,1.31,P.metal);
  oval(room,8.12,1.366,8.37,.077,.142,.083,P.glow).castShadow=false;
  openClothesCabinet(host,8.001,5.604,.91,Math.PI/2);
  // The plain white panel in MOV 59 s aligns with the bathroom return. The millwork is shallow here.
  box(room,10.17,1.265,5.595,.932,2.50,.036,P.trim,.015);
  box(room,11.084,1.265,5.844,.804,2.50,.039,P.trim,.014);
  for(const [x,z,w] of [[10.17,5.629,.93],[11.084,5.875,.80]])
    box(room,x,.040,z,w,.053,.017,P.hardware,.004);
  pictureSurface(room,9.143,1.48,4.536,.49,.655,passageArt,P.oak,0);

  const top=new T.MeshPhysicalMaterial({color:'#707d84',metalness:.55,roughness:.13,clearcoat:.75});
  const display=group(room,11.15,7.36,-Math.PI/2);
  const eastLength=2.86;
  box(display,0,.282,-.031,eastLength,.545,.675,P.trim,.012);
  box(display,0,.556,.005,eastLength+.012,.026,.678,P.counter,.009);
  for(const offset of [-.946,0,.946]){
    box(display,offset,.581,.005,.931,.019,.609,top,.008);
    box(display,offset,.437,.329,.932,.192,.021,P.cabinet,.005);
    box(display,offset,.512,.347,.253,.019,.017,P.hardware,.004);
    box(display,offset,.283,.327,.166,.076,.019,P.metal,.004);
  }
  for(const a of [-1.26,-.18,.96]){
    rod(display,a,.59,.159,a,2.42,.159,.014);
    cylinder(display,a,2.411,.159,.028,.028,.037,P.metal);
  }
  rod(display,-1.26,2.135,.172,.959,2.135,.172,.013);
  box(display,-.655,2.194,.021,1.27,.019,.55,P.glass,.006);
  hangingItem(display,'Bedroom_Jacket',-1.10,2.145,.161,0,.92);
  hangingItem(display,'Bedroom_Hanging_Bag',-.75,2.144,.167,.17,.80);

  box(room,9.65,.248,9.144,3.22,.477,.773,P.trim,.023);
  box(room,9.66,.528,9.145,3.19,.123,.738,P.linen,.048);
  box(room,9.67,.286,8.754,3.14,.031,.015,P.metal,.004);
  for(const [x,z,y,w,mat] of [[8.31,9.26,.674,.40,P.ivory],[8.63,9.32,.661,.36,P.ivory],[10.78,9.28,.662,.43,P.sand],[11.06,9.35,.658,.395,P.linen]])
    cushion(room,x,z,y,w,.216,.265,mat,(x-9.1)*.11);
  box(room,10.98,.589,8.82,.353,.019,.307,P.counter,.013);
  plant(host,10.99,8.83,.62,.606,true);
  book(room,10.93,8.87,.618,P.clay);
  const bayThrow=group(host,9.819,9.09,Math.PI);
  bayThrow.userData.detail='Primary_Bay_Throw';
  box(bayThrow,0,.602,0,.55,.052,.64,P.clay,.021);
}

function curtain(parent,x,z,w,h,angle=0,phase=0) {
  const g=group(parent,x,z,angle);
  const geo=new T.PlaneGeometry(w,h,36,7);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    pos.setZ(i,Math.cos((x/w+.5)*Math.PI*12+phase)*(.024+.006*Math.cos(y*2.3)));
    pos.setX(i,x*(1.0-(y/h)*.12));
    pos.setY(i,y+(y<-.4?Math.sin(x*13)*.017:0));
  }
  pos.needsUpdate=true;
  geo.computeVertexNormals();
  const folds=new T.Mesh(geo,P.curtain);
  folds.position.y=h/2+.025;
  folds.castShadow=true;
  folds.receiveShadow=true;
  g.add(folds);
}

function coveMap() {
  const canvas=document.createElement('canvas');
  canvas.width=4;
  canvas.height=96;
  const ctx=canvas.getContext('2d');
  const grad=ctx.createLinearGradient(0,0,0,96);
  grad.addColorStop(0,'rgba(255,205,153,0)');
  grad.addColorStop(.74,'rgba(255,197,132,.36)');
  grad.addColorStop(1,'rgba(255,197,132,.68)');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,4,96);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,toneMapped:false,depthWrite:false,side:T.DoubleSide});
}

const displayArt = new Map();
function pictureSurface(parent,x,y,z,w,h,media,frame=P.trim,tilt=-.09) {
  const item=group(parent,x,z);
  item.position.y=y;
  item.rotation.x=tilt;
  box(item,0,0,0,w,h,.026,frame,.008);
  if(!displayArt.has(media)) displayArt.set(media,standard('#e0d7ca',{roughness:.93}));
  const artwork=new T.Mesh(new T.PlaneGeometry(w*.86,h*.88),displayArt.get(media));
  artwork.position.z=.015;
  artwork.receiveShadow=true;
  item.add(artwork);
  return item;
}
function featureWall(parent,interiorTrim,interiorJoinery) {
  const fixed=group(parent,.125,6.45,Math.PI/2);
  const wall=group(interiorTrim,.125,6.45,Math.PI/2);
  const sideUnits=group(interiorJoinery,.125,6.45,Math.PI/2);
  const span=4.20;
  box(wall,0,1.29,-.006,span,2.55,.094,P.tvStone,.041);
  box(wall,-2.075,1.30,.056,.128,2.57,.19,P.tvStone,.048);
  box(wall,2.075,1.30,.056,.128,2.57,.19,P.tvStone,.048);
  const sideLeft=cabinet(sideUnits,-2.36,.04,.45,.27,2.56,0,P.cabinet);
  sideLeft.userData.fixed=false;
  box(sideUnits,2.92,1.311,.352,1.587,2.609,.274,P.foyerJoinery,.008);
  for(const x of [2.326,2.722,3.118,3.514])
    box(sideUnits,x,1.315,.50,.388,2.601,.029,P.foyerJoinery,.004);
  box(sideUnits,2.66,1.35,.526,.231,.103,.020,P.controlPanel,.005);
  for(const y of [1.32,1.35,1.378])
    for(const x of [2.615,2.66,2.705]) box(sideUnits,x,y,.545,.013,.011,.003,P.metal,.001);

  box(fixed,0,.411,.158,span,.047,.362,P.tvStone,.015);
  box(fixed,0,.043,.137,span,.072,.304,P.walnut,.010);
  box(fixed,0,.246,-.005,span,.327,.063,P.oak,.008);
  for(const x of [-2.07,-1.30,.86,1.55,2.07])
    box(fixed,x,.238,.144,.028,.348,.314,P.cabinet,.004);
  box(fixed,-1.685,.238,.292,.741,.335,.031,P.cabinet,.007);
  for(const y of [.151,.321]) box(fixed,1.809,y,.292,.486,.161,.031,P.cabinet,.006);
  box(fixed,-.226,.113,.285,2.13,.017,.015,P.hardware,.004);
  box(fixed,-.224,.382,.198,2.12,.013,.023,P.glow,.003);
  for(const [index,media] of [tvBook1,tvBook2,tvBook3,tvBook4,tvBook5].entries())
    pictureSurface(fixed,-1.105+index*.415,.226,.195,.218,.273,media,P.ivory,-.178);
  for(let i=0;i<9;i++){
    const book=box(fixed,.901+i*.070,.223,.190,.052,.276,.152,i%3===0?P.walnut:P.linen,.004);
    book.rotation.z=i<3?.21:i>5?-.20:.02;
    box(fixed,book.position.x,.226,.270,.024,.071,.004,i%2?P.clay:P.trim,.002);
  }

  pictureSurface(fixed,-.555,.938,.148,.82,1.00,tvRelief,P.trim,-.12);
  pictureSurface(fixed,.115,.725,.177,.473,.584,tvOchre,P.metal,-.12);
  arrangement(fixed,-1.395,.16,.435,1.32,true);
  oval(fixed,-1.100,.545,.206,.048,.114,.050,P.ivory);
  oval(fixed,-1.103,.667,.213,.038,.042,.036,P.sand);
  box(fixed,1.01,.479,.172,.64,.081,.190,P.glass,.004);
  box(fixed,1.01,.442,.172,.647,.014,.194,P.oak,.004);
  for(let i=0;i<5;i++){
    const miniature=box(fixed,.773+i*.091,.459,.172,.071,.010,.076,i%2?P.ivory:P.walnut,.003);
    miniature.rotation.y=i*.37;
  }
  for(let i=0;i<6;i++){
    const book=box(fixed,1.58+i*.044,.570,.129,.034,.259,.152,i%2?P.linen:P.walnut,.003);
    book.rotation.z=.14+i*.021;
  }
  box(wall,1.445,1.64,.087,.092,.781,.059,P.hardware,.027);
  box(wall,1.445,1.575,.128,.061,.599,.066,P.glow,.027);
  const light=new T.PointLight('#ffe0ac',1.2,1.03);
  light.position.set(1.445,1.56,.19);
  wall.add(light);
  for(const [x,z] of [[.40,4.88],[.40,6.48],[.40,8.10]]) {
    cylinder(interiorTrim,x,2.536,z,.027,.027,.014,P.glow);
  }
}

function interiorFinish(parent) {
  const bounced=coveMap();
  function strip(x1,z1,x2,z2,led=true) {
    const span=Math.hypot(x2-x1,z2-z1);
    const angle=-Math.atan2(z2-z1,x2-x1);
    const g=group(parent,(x1+x2)/2,(z1+z2)/2,angle);
    box(g,0,2.634,-.114,span,.176,.250,P.ceiling);
    if(!led) return;
    box(g,0,2.712,-.022,span,.010,.015,P.glow);
    const wash=new T.Mesh(new T.PlaneGeometry(span,.305),bounced);
    wash.rotation.x=Math.PI/2;
    wash.position.set(0,2.745,.166);
    g.add(wash);
  }
  function ceilingTrack(x,z,length,angle=0) {
    const g=group(parent,x,z,angle);
    box(g,0,2.727,0,length,.026,.033,P.track);
    for(const px of [-.30,-.22,.23,.31])
      box(g,px*length,2.711,0,.064,.009,.013,P.glow);
  }
  function tray(x0,z0,x1,z1) {
    strip(x0,z0,x1,z0);
    strip(x1,z0,x1,z1);
    strip(x1,z1,x0,z1);
    strip(x0,z1,x0,z0);
  }
  tray(.29,4.44,4.71,8.55);
  ceilingTrack(.55,6.29,3.80,Math.PI/2);
  ceilingTrack(4.40,6.62,3.21,Math.PI/2);
  ceilingTrack(2.51,7.15,.72,Math.PI/2);
  box(parent,4.682,2.485,7.07,.103,.056,2.59,P.hardware);
  for(const offset of [-.007,.007]) box(parent,4.624,2.486+offset,7.07,.013,.006,2.54,P.metal);

  tray(7.98,5.82,11.34,9.35);
  ceilingTrack(9.27,7.52,.76,Math.PI/2);
  tray(5.24,5.79,7.48,8.46);
  ceilingTrack(6.27,7.28,.53,Math.PI/2);
  tray(6.06,2.01,9.34,4.05);
  ceilingTrack(7.41,3.05,.50,Math.PI/2);
  for(const [x,z,w,d] of [[2.762,.356,1.54,.020],[2.762,2.422,1.54,.020],[2.008,1.39,.020,2.08],[3.531,1.39,.020,2.08]])
    box(parent,x,2.735,z,w,.010,d,P.glow,.004);
  cylinder(parent,2.727,2.714,1.356,.043,.045,.019,P.trim);
  cylinder(parent,2.727,2.703,1.356,.026,.028,.008,P.ivory);
  box(parent,4.641,2.734,2.919,.369,.011,.079,P.ceiling,.006);
  for(const x of [4.502,4.550,4.601,4.651,4.700,4.749,4.793]) box(parent,x,2.725,2.919,.012,.009,.048,P.hardware,.002);
  for(const [x,z] of [[.92,.98],[.93,2.57],[2.36,.96],[3.35,1.89],[4.99,3.72],[5.02,2.29],[10.69,4.50],[10.83,3.55],[4.02,4.99],[5.68,4.94],[7.08,4.94]])
    cylinder(parent,x,2.732,z,.052,.052,.019,P.glow);
  for(const [x,z] of [[.92,1.49],[2.36,.96],[3.35,1.89],[4.99,3.57],[10.69,4.50],[10.83,3.55]]) {
    const lamp=new T.PointLight('#ffe0b6',4.3,3.0);
    lamp.position.set(x,2.63,z);
    parent.add(lamp);
  }

  for(const [x,z,w,h,angle] of [
    [.99,8.67,.46,2.51,0],[4.50,8.67,.37,2.51,0],
    [8.02,9.43,.34,2.48,0],[11.42,6.03,.39,2.49,Math.PI/2],
    [5.27,9.39,.235,2.40,0],[7.48,9.39,.21,2.40,0],
    [6.54,1.86,.29,2.50,0],[9.42,1.88,.30,2.50,0]
  ]) curtain(parent,x,z,w,h,angle);

  function horizontalBlind(x,z,angle,w,start,end) {
    const g=group(parent,x,z,angle);
    const count=Math.ceil((end-start)/.055);
    for(let i=0;i<count;i++) box(g,0,start+i*.055,0,w,.047,.014,P.curtain,.006);
  }
  horizontalBlind(3.687,1.18,Math.PI/2,.783,1.027,2.315);
  horizontalBlind(4.90,1.795,0,.62,1.421,2.29);
  horizontalBlind(10.51,2.995,0,.63,1.376,2.31);
  horizontalBlind(6.43,9.51,0,2.12,.905,2.365);

  for(const [x,z,w,d] of [[3.914,3.05,.018,2.50],[5.591,3.05,.018,2.50],[9.812,3.70,.018,1.27],[11.490,4.216,.018,2.47]]) {
    const axes=d>w;
    const length=axes?d:w;
    for(const offset of [-length/4,length/4]){
      box(parent,x+(axes?0:offset),1.344,z+(axes?offset:0),axes?w:length*.5-.004,2.67,axes?length*.5-.004:d,P.bathTile,.002);
    }
  }
  for(const [z,left,right,windowLeft,windowRight,sill,top] of [[1.812,3.913,5.591,4.55,5.24,1.34,2.31],[3.001,9.816,11.493,10.15,10.84,1.30,2.35]]){
    box(parent,(left+windowLeft)/2,1.346,z,windowLeft-left,2.681,.022,P.bathTile);
    box(parent,(right+windowRight)/2,1.346,z,right-windowRight,2.681,.022,P.bathTile);
    box(parent,(windowLeft+windowRight)/2,sill/2,z,windowRight-windowLeft,sill,.022,P.bathTile);
    box(parent,(windowLeft+windowRight)/2,(2.70+top)/2,z,windowRight-windowLeft,2.70-top,.022,P.bathTile);
  }
  box(parent,4.29,1.341,4.253,.747,2.66,.021,P.bathTile);
  box(parent,10.69,1.339,5.480,1.733,2.665,.025,P.bathTile);
  for(const [x,z,w,d] of [[4.785,3.05,1.668,2.49],[10.653,4.21,1.677,2.44]]) {
    for(const xOffset of [-w/4,w/4]) for(const zOffset of [-d/3,0,d/3])
      box(parent,x+xOffset,.008,z+zOffset,w/2-.004,.013,d/3-.004,P.bathFloor);
  }
  box(parent,4.899,1.31,7.10,.034,2.58,2.91,P.cabinet,.015);
  box(parent,4.856,1.345,7.11,.047,1.83,2.56,P.wallFabric,.019);
  box(parent,4.823,1.34,7.11,.014,1.86,2.60,P.walnut,.006);
  box(parent,4.805,1.34,7.11,.023,1.826,2.563,P.wallFabric,.014);
  function romanBlind(x,z,angle,w) {
    const shade=group(parent,x,z,angle);
    for (let panel=0;panel<4;panel++){
      box(shade,0,1.48+panel*.252,0,w,.249,.013,P.romanShade,.005);
      box(shade,0,1.357+panel*.252,.009,w,.017,.012,P.romanHem,.004);
    }
    box(shade,0,2.48,.006,w,.054,.050,P.trim,.006);
    for (const side of [-.32,.29]) box(shade,side*w,1.89,.013,.020,1.06,.014,P.romanHem,.003);
  }
  romanBlind(7.26,1.84,0,1.40);
  romanBlind(8.81,1.84,0,1.64);
  romanBlind(9.56,2.23,Math.PI/2,.80);
  for(const [x,z,w,d] of [[2.55,6.78,4.58,3.72],[9.53,7.52,3.42,3.46],[6.25,7.16,2.3,2.7]]) {
    const lamp=new T.PointLight('#ffe2c3',4.7,Math.max(w,d)+.40,2);
    lamp.position.set(x,2.43,z);
    parent.add(lamp);
  }
}

function detailTextures(floors) {
  const loader=new T.TextureLoader();
  async function load(source,{color=false,repeat=[1,1]}={}) {
    const map=await loader.loadAsync(source);
    if(color) map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(...repeat);
    map.anisotropy=8;
    return map;
  }
  return Promise.all([
    load(stoneColor,{color:true,repeat:[.63,.48]}),
    load(marbleColor,{color:true,repeat:[1,1]}),
    load(marbleNormal),
    load(marbleRoughness),
    load(linenNormal,{repeat:[7,6]}),
    load(tvStone,{color:true}),
    load(joineryTexture,{color:true}),
    load(bathStone,{color:true}),
    ...[...displayArt.keys()].map(asset=>load(asset,{color:true})),
  ]).then(([floor,marble,normal,roughness,fabric,wallStone,joinery,wetStone,...artMaps])=>{
    floors.stone.map=floor;
    floors.stone.roughness=.39;
    floors.stone.needsUpdate=true;
    P.stonePanel.map=marble;
    P.stonePanel.normalMap=normal;
    P.stonePanel.roughnessMap=roughness;
    P.stonePanel.normalScale.set(.19,.19);
    P.stonePanel.needsUpdate=true;
    P.bathTile.map=wetStone;
    P.bathTile.needsUpdate=true;
    P.bathFloor.map=floor;
    P.bathFloor.needsUpdate=true;
    P.tvStone.map=wallStone;
    P.tvStone.needsUpdate=true;
    P.cabinet.map=joinery;
    P.cabinet.color.set('#eee5d8');
    P.cabinet.needsUpdate=true;
    [...displayArt.values()].forEach((material,index)=>{
      material.map=artMaps[index];
      material.needsUpdate=true;
    });
    for(const material of [P.linen,P.ivory,P.rug,P.curtain,P.wallFabric]) {
      material.normalMap=fabric;
      material.normalScale.set(.31,.31);
      material.needsUpdate=true;
    }
  });
}
function installFurnishings(...groups) {
  const slots=[];
  for(const host of groups) host.traverse(obj=>{
    if(obj.userData.detail) slots.push(obj);
  });
  return new GLTFLoader().loadAsync(furnishingsKit).then(({scene:kit})=>{
    for(const slot of slots) {
      const original=kit.getObjectByName(slot.userData.detail);
      if(!original) throw new Error('Missing furnishing '+slot.userData.detail);
      const instance=original.clone(true);
      if(slot.userData.objectHeight || slot.userData.objectWidth) {
        const bounds=new T.Box3().setFromObject(instance);
        const size=bounds.getSize(new T.Vector3());
        const scale=slot.userData.objectHeight
          ? slot.userData.objectHeight/size.y
          : slot.userData.objectWidth/size.x;
        const point=bounds.getCenter(new T.Vector3());
        instance.scale.multiplyScalar(scale);
        instance.position.set(-point.x*scale,-bounds.min.y*scale,-point.z*scale);
      }
      instance.traverse(obj=>{
        if(!obj.isMesh) return;
        obj.castShadow=!obj.material.transparent;
        obj.receiveShadow=true;
      });
      slot.clear();
      slot.add(instance);
    }
  });
}

export function createApartment(scene) {
  const shell=group(scene);
  slab(shell,outline,-.265,P.slab,.26);
  slab(shell,outline,-.012,P.trim,.013);
  const floors = Object.fromEntries(['stone','deck','bedroom','tile'].map(kind=>[kind,floorMaterial(kind)]));
  const surfaces = rooms.map(room => {
    const mesh=slab(shell,room.shape,.007,floors[room.floor]);
    mesh.userData.room=room.id;
    return mesh;
  });
  const selected = standard('#bfc68f',{transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide});
  const selections = rooms.map(room => {
    const marker=slab(shell,room.shape,.017,selected);
    marker.userData.room=room.id;
    marker.visible=false;
    return marker;
  });

  const ceilings = group(shell);
  slab(ceilings,outline,height,P.ceiling);
  interiorFinish(ceilings);
  const furniture=group(scene);
  const builtIns=group(scene);
  const bathroomMirrors=addFurniture(furniture);
  const fixed=[];
  furniture.traverse(obj=>{if(obj.userData.fixed) fixed.push(obj);});
  for(const obj of fixed) {
    let ancestor=obj.parent;
    while(ancestor&&ancestor!==furniture&&!ancestor.userData.fixed) ancestor=ancestor.parent;
    if(ancestor===furniture) builtIns.attach(obj);
  }
  const interiorJoinery=group(ceilings);
  featureWall(builtIns,ceilings,interiorJoinery);
  const bays=structuralBays.map(([x1,z1,x2,z2,top])=>
    box(shell,(x1+x2)/2,top/2,(z1+z2)/2,x2-x1,top,z2-z1,P.trim));
  const fixtures = furniture.children.filter(child=>child.name==='ceilingFixture');
  const wallModels=walls.map(wall=>makeWall(shell,wall));

  function configure({mode,room,showFurniture,showCabinetry,showStructure}) {
    const interior=mode==='interior';
    const cut=interior?height:mode==='plan'?.36:1.11;
    ceilings.visible=interior;
    furniture.visible=showFurniture;
    builtIns.visible=showCabinetry;
    interiorJoinery.visible=interior&&showCabinetry;
    for(const [id,mirror] of Object.entries(bathroomMirrors)) {
      mirror.visible=interior&&showCabinetry&&(room===id||(room==='hall'&&id==='suite'));
    }
    fixtures.forEach(fixture=>fixture.visible=interior);
    bays.forEach(bay=>bay.material=showStructure?P.bay:P.trim);
    selections.forEach(mesh=>mesh.visible=!interior&&mesh.userData.room===room);
    for(const wall of wallModels) {
      const {kind,segments,opening,panes,stiles,header,span,sill,livingSlider}=wall;
      for(const {mesh,cap,low,high} of segments) {
        const above = Math.min(cut,high);
        mesh.visible=above>low;
        mesh.scale.y=Math.max(.001,above-low);
        mesh.position.y=(above+low)/2;
        mesh.material=showStructure&&kind==='structure'?P.structure:P.wall;
        if(cap) {
          cap.visible=mesh.visible&&!interior;
          cap.position.y=above;
          cap.material=showStructure&&kind==='structure'?P.structure:P.cap;
        }
      }
      if(!opening) continue;
      if(kind==='door'||kind==='kitchen-track'){
        opening.visible=interior;
        continue;
      }
      const openingHeight = Math.min(span,(interior || kind==='rail' ? height : cut+.19)-sill);
      opening.visible=openingHeight>.075&&(kind==='balcony-upper'?interior:!(interior&&livingSlider));
      panes.scale.y=Math.max(.001,openingHeight);
      panes.position.y=sill+openingHeight/2;
      for(const stile of stiles) {
        stile.scale.y=panes.scale.y;
        stile.position.y=panes.position.y;
      }
      header.position.y=sill+openingHeight;
    }
  }
  const ready=Promise.all([detailTextures(floors),installFurnishings(furniture,builtIns)]);
  return {surfaces,configure,ready};
}
