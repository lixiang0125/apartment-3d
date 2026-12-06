import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import furnishingsKit from './media/furnishings.glb';
import stoneColor from './media/stone-from-video.jpg';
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
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { height, outline, rooms, walls, structuralBays } from './plan.js';

const standard = (color, options={}) => new T.MeshStandardMaterial({ color, roughness:.82, ...options });
const palette = {
  slab:standard('#675e55'), wall:standard('#dcd7cc'), cap:standard('#ddd4c8'), structure:standard('#788052'),
  bay:standard('#a6b18a'),
  hardware:standard('#272a2b', {metalness:.3}), glass:standard('#ccdce0',{transparent:true,opacity:.11,depthWrite:false,roughness:.23,side:T.DoubleSide}),
  rail:standard('#afcfd6',{transparent:true,opacity:.76,depthWrite:false,roughness:.41,side:T.DoubleSide}),
  trim:standard('#c9c1b5'), counter:standard('#dfd8ce',{roughness:.34}), cabinet:standard('#b7aa9a'), walnut:standard('#77604f'),
  oak:standard('#a18b76'), clay:standard('#986956'), linen:standard('#ded8cb'), ivory:standard('#efebe0'),
  sand:standard('#bc9d7c'), green:standard('#747d60'), leaf:standard('#59714c'), leafLight:standard('#7d905e'),
  rug:standard('#c8bda5'), metal:standard('#a29478',{metalness:.55}), ceramic:standard('#f5f3e8',{roughness:.31}),
  screen:standard('#282e2b',{roughness:.35}), mirror:standard('#a6b1aa',{metalness:.45,roughness:.27}),
  darkTile:standard('#9d968a'), ceiling:standard('#e6e3dc',{side:T.DoubleSide,emissive:'#d9d5ca',emissiveIntensity:.29}),
  track:standard('#313132'), glow:new T.MeshBasicMaterial({color:'#ffe4bd',toneMapped:false}),
  curtain:standard('#d3c8b7',{side:T.DoubleSide}), wallFabric:standard('#bdbab0'),
  romanShade:standard('#dedad1',{side:T.DoubleSide,transparent:true,opacity:.78,depthWrite:false}),
  romanHem:standard('#cfc4b2',{side:T.DoubleSide,transparent:true,opacity:.90,depthWrite:false}),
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
  const wood = kind === 'wood';
  ctx.fillStyle = {wood:'#a88f76',deck:'#b6aea4',tile:'#bcb3a5',stone:'#aaa49e'}[kind];
  ctx.fillRect(0,0,512,512);
  if (wood) {
    for (let i=0;i<8;i++) {
      const y=i*64;
      ctx.fillStyle = i%3 ? 'rgba(65,44,32,.09)' : 'rgba(248,230,204,.09)';
      ctx.fillRect(0,y,512,64);
      ctx.fillStyle = 'rgba(70,47,29,.27)';
      ctx.fillRect(0,y,512,1.3);
      ctx.fillRect((i*173)%512,y,1.2,64);
      for (let j=0;j<110;j++) {
        ctx.fillStyle = j%4 ? 'rgba(57,37,22,.055)' : 'rgba(255,242,207,.11)';
        ctx.fillRect(0,y+random()*64,512,.4+random()*1.4);
      }
    }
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
  tex.repeat.set(wood?.56:kind==='tile'?1.45:.95,wood?.64:kind==='tile'?1.45:.95);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return standard('#ffffff',{map:tex,roughness:wood?.71:kind==='stone'?.29:.43,envMapIntensity:wood?.25:.56});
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
    if(sill>0) bulk(0,sill,kind!=='rail');
    if(kind!=='rail') bulk(top,height,false);
  }
  let opening;
  let panes;
  let span;
  let stiles=[];
  let header;
  if (!solid) {
    opening=group(host);
    if (kind==='door') {
      [-1,1].forEach(sign=>box(opening,sign*(length/2-.022),top/2,0,.044,top,.15,P.walnut));
      box(opening,0,top,0,length,.058,.15,P.walnut);
      const hinge=part.hinge;
      const leafMaterial=z1===0?P.walnut:P.cabinet;
      const hinged=group(opening,hinge*(length/2-.034),0,part.angle);
      box(hinged,-hinge*(length-.07)/2,1.04,0,length-.07,2.08,.038,leafMaterial,.009);
      for(const side of [-1,1]) {
        box(hinged,-hinge*(length-.19),1.00,side*.028,.083,.019,.024,P.metal,.004);
        box(hinged,-hinge*(length-.15),1.00,side*.025,.016,.119,.014,P.hardware,.003);
      }
    } else {
      const count = Math.max(1,Math.round(length / (kind==='rail'?1.58:1.15)));
      const paneMaterial = kind==='rail'?P.rail:P.glass;
      panes = box(opening,0,0,0,length-.03,1,.025,paneMaterial);
      box(opening,0,sill+.025,0,length,.035,.082,P.hardware);
      header = box(opening,0,0,0,length,.052,kind==='rail'?.086:.070,P.hardware);
      for(let i=0;i<=count;i++) {
        stiles.push(box(opening,length*(i/count-.5),0,0,.035,1,.054,P.hardware));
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
function bathVanity(parent,x,z,angle) {
  const g=group(parent,x,z,angle);
  box(g,0,.43,0,.70,.68,.46,P.cabinet,.02);
  box(g,0,.80,0,.74,.085,.50,P.counter,.017);
  box(g,0,.872,0,.50,.072,.34,P.ceramic,.024);
  box(g,0,.914,.01,.33,.008,.19,P.darkTile,.02);
  cylinder(g,0,.967,-.17,.018,.018,.19,P.metal);
  box(g,0,1.03,-.132,.04,.03,.10,P.metal,.01);
  box(g,0,1.47,-.26,.71,.79,.036,P.mirror,.022);
}
function wc(parent,x,z,angle) {
  const g=group(parent,x,z,angle);
  box(g,0,.30,-.16,.37,.57,.18,P.ceramic,.052);
  cylinder(g,0,.17,.093,.17,.118,.31,P.ceramic,1.16);
  oval(g,0,.33,.12,.188,.122,.27,P.ceramic);
  oval(g,0,.424,.145,.137,.023,.183,P.cabinet);
  oval(g,0,.421,.145,.106,.009,.153,P.darkTile);
}
function shower(parent,x,z,w,flipped=false) {
  box(parent,x,.026,z-.45,w,.05,.92,P.darkTile);
  box(parent,x,.06,z,w,.09,.040,P.trim);
  box(parent,x,1.02,z,w,1.9,.020,P.glass);
  box(parent,x,1.98,z,w,.036,.036,P.hardware);
  for (const dx of [-.48,.03,.48]) box(parent,x+w*dx,1.01,z,.031,1.97,.038,P.hardware);
  const pipe=x+(flipped?.55:-.55);
  cylinder(parent,pipe,1.33,z-.66,.015,.015,1.17,P.metal);
  cylinder(parent,pipe,1.925,z-.62,.104,.104,.026,P.metal);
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
function bed(parent,x,z,w,angle,accent) {
  const g=group(parent,x,z,angle);
  box(g,0,.009,.19,w+.76,.02,2.57,P.rug,.045);
  box(g,0,.16,0,w+.085,.30,2.10,P.oak,.062);
  box(g,0,.36,.025,w,.34,2.03,P.ivory,.075);
  box(g,0,.57,-1.059,w+.19,.96,.13,accent,.058);
  const covers=group(g);
  covers.userData.detail='Primary_Duvet';
  box(covers,0,.51,.41,w+.03,.13,1.29,P.linen,.052);
  box(covers,0,.594,.63,w+.039,.07,.51,accent,.026);
  for(const sign of [-1,1]){
    const p=box(covers,sign*w*.255,.565,-.58,w*.39,.14,.38,P.ivory,.06);
    p.rotation.z=sign*.08;
    const px=sign*(w/2+.25);
    box(g,px,.242,-.72,.44,.34,.43,P.trim,.062);
    box(g,px,.303,-.489,.36,.126,.016,P.cabinet,.010);
    box(g,px,.319,-.479,.076,.021,.013,P.hardware,.003);
    if(sign===1) {
      cylinder(g,px,.481,-.72,.038,.047,.18,P.ivory);
      const mushroom=oval(g,px,.591,-.72,.128,.075,.125,P.glow);
      mushroom.castShadow=false;
    }
  }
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
  const rugSlot=group(living,2.59,7.14);
  rugSlot.position.y=.011;
  rugSlot.userData.detail='Living_Rug';
  const carpet=new T.Mesh(new T.CircleGeometry(1,80),P.rug);
  carpet.rotation.x=-Math.PI/2;
  carpet.position.y=.006;
  carpet.scale.set(1.81,1.48,1);
  carpet.receiveShadow=true;
  rugSlot.add(carpet);
  const inner=new T.Mesh(new T.RingGeometry(.61,.65,64),P.linen);
  inner.rotation.x=-Math.PI/2;
  inner.position.set(.07,.008,.020);
  inner.scale.set(1.81,1.48,1);
  inner.receiveShadow=true;
  rugSlot.add(inner);
  contactShadow(living,4.20,7.10,1.75,3.55,.024,.60);
  contactShadow(living,2.70,7.17,1.43,1.32,.022,.43);
  contactShadow(living,3.02,8.25,1.13,1.12,.029,.54);
  contactShadow(living,.32,7.17,1.20,3.49,.021,.54);
  couch(living,4.30,7.12,2.70,.89,-Math.PI/2,P.linen).userData.detail='Living_Sofa';
  lounge(living,2.96,8.26,2.68).userData.detail='Living_Accent_Chair';
  consoleTable(living,2.55,7.28,1.02,.64,.38,P.counter).userData.detail='Main_Coffee_Table';
  consoleTable(living,2.08,7.12,.61,.47,.29,P.oak).userData.detail='Small_Coffee_Table';
  const ottoman=group(living,2.41,6.39,.33);
  ottoman.userData.detail='Pebble_Ottoman';
  oval(ottoman,0,.17,0,.26,.17,.27,P.ivory);
  arrangement(living,2.65,7.30,.42,.88);
  book(living,2.10,7.12,.328,P.walnut);
  book(living,2.08,7.11,.360,P.linen);
  const tea=group(living,2.26,7.14,.23);
  tea.position.y=.419;
  tea.userData.detail='Tea_Set';
  tea.userData.objectWidth=.30;
  cylinder(tea,0,.014,0,.073,.070,.023,P.ivory);
  cylinder(tea,0,.038,0,.039,.030,.040,P.counter);
  roundTable(living,2.37,8.24,.16,.54,P.counter);
  shelf(living,4.67,8.33,.73,.29,2.35,-Math.PI/2);
  const mountedArt=group(living,4.776,7.57,-Math.PI/2);
  pictureSurface(mountedArt,0,1.553,0,.35,.43,sofaWallArt,P.oak,0);
  cylinder(living,3.87,.74,8.31,.018,.031,1.40,P.metal);
  cylinder(living,3.87,1.46,8.31,.115,.147,.235,P.ivory);
  cylinder(living,3.87,.042,8.31,.152,.152,.033,P.oak);
  plant(living,3.85,8.56,.95,0,true);
}

function plushStool(parent) {
  cylinder(parent,0,.089,0,.145,.143,.166,P.oak);
  oval(parent,0,.188,0,.180,.113,.165,P.linen);
}

function addFurniture(host) {
  finishLiving(host);

  const dining=group(host,2.47,3.78);
  table(dining,0,0,1.52,.79,.77,0,P.counter).userData.detail='Dining_Table';
  for(const cx of [2.08,2.85]) chair(host,cx,4.41,Math.PI).userData.detail='Dining_Horseshoe_Chair';
  chair(host,1.49,3.78,Math.PI/2).userData.detail='Dining_Horseshoe_Chair';
  const bench=group(host,2.47,3.12);
  bench.userData.detail='Dining_Banquette';
  box(bench,0,.42,0,1.28,.15,.40,P.linen,.055);
  for (const px of [-.38,.38]) for (const pz of [-.23,.23])
    cylinder(dining,px,.823,pz,.095,.085,.019,P.ivory);
  arrangement(dining,.23,0,.817,.65);
  cabinet(host,3.48,3.78,.95,.36,.86,-Math.PI/2);
  art(host,3.68,3.67,1.57,-Math.PI/2,1.03,.67);
  const fixture=group(host,2.47,3.78);
  fixture.name='ceilingFixture';
  box(fixture,0,2.61,0,.77,.035,.075,P.metal);
  for(const dx of [-.30,.30]) {
    const pendant=group(fixture,dx,0);
    pendant.position.y=2.255;
    pendant.userData.detail='Dining_Pendant';
    oval(pendant,0,0,0,.184,.088,.153,P.ivory);
  }

  cabinet(host,.20,.91,1.52,.39,2.62,Math.PI/2);
  const niche=group(host,.045,2.30,Math.PI/2);
  niche.userData.fixed=true;
  cabinet(niche,0,0,1.00,.46,.91);
  cabinet(niche,0,0,1.00,.46,1.03).position.y=1.61;
  box(niche,0,1.28,-.21,1.00,.72,.036,P.walnut);
  box(niche,0,1.60,.093,.93,.016,.047,P.glow);
  box(niche,0,.93,.018,1.00,.048,.47,P.counter,.012);
  art(niche,.15,-.141,1.21,0,.43,.42);
  oval(niche,-.25,1.08,.045,.111,.13,.09,P.ivory);
  book(niche,.20,.067,.974,P.walnut);

  const kitchen=group(host);
  kitchen.userData.fixed=true;
  for(const [x,z,w,d] of [[2.72,.43,1.67,.61],[3.40,1.33,.63,1.61],[2.76,2.34,1.66,.54]]) {
    box(kitchen,x,.43,z,w,.84,d,P.cabinet,.022);
    box(kitchen,x,.896,z,w+.026,.074,d+.026,P.counter,.012);
  }
  cabinet(kitchen,2.78,.27,1.52,.38,.67).position.y=1.87;
  box(kitchen,2.62,1.53,.265,.74,.23,.37,P.hardware,.012);
  box(kitchen,2.62,1.408,.30,.71,.012,.24,P.glow);
  box(kitchen,2.78,1.32,.113,1.65,.83,.021,P.stonePanel);
  cabinet(kitchen,3.47,2.20,.44,.39,1.62,Math.PI).position.y=.93;
  for(const x of [2.08,2.54,3.0]) box(kitchen,x,.44,.729,.43,.70,.024,P.cabinet,.01);
  box(kitchen,2.65,.943,.43,.62,.020,.41,P.hardware,.019);
  box(kitchen,2.65,.46,.749,.59,.55,.036,P.hardware,.012);
  box(kitchen,2.65,.44,.769,.48,.31,.018,P.controlPanel,.01);
  box(kitchen,2.65,.641,.794,.48,.021,.047,P.metal,.01);
  for(const x of [2.49,2.80]) {
    cylinder(kitchen,x,.97,.43,.112,.112,.015,P.screen);
    cylinder(kitchen,x,.986,.43,.074,.074,.008,P.metal);
  }
  box(kitchen,3.40,.942,1.32,.44,.013,.57,P.metal,.025);
  box(kitchen,3.40,.951,1.31,.34,.008,.45,P.screen,.023);
  cylinder(kitchen,3.60,1.048,1.35,.019,.019,.206,P.metal);
  box(kitchen,3.54,1.14,1.35,.147,.030,.040,P.metal,.011);
  plant(kitchen,3.46,1.87,.29,.94);
  box(kitchen,2.04,.965,2.26,.24,.043,.37,P.oak,.02);


  cabinet(host,.39,9.60,1.42,.44,.94,Math.PI/2);
  plant(host,4.54,10.00,.76,0,true);

  const study=group(host);
  box(study,8.76,.063,2.78,1.60,.104,2.04,P.oak,.019);
  box(study,7.966,.063,2.78,.010,.025,1.85,P.glow,.003);
  box(study,8.92,.206,2.68,1.12,.37,1.87,P.oak,.024);
  box(study,8.92,.448,2.68,1.12,.29,1.83,P.ivory,.064);
  box(study,8.92,.60,2.31,1.12,.082,1.05,P.linen,.035);
  cushion(study,8.70,1.96,.678,.42,.19,.33,P.sand,.14);
  cushion(study,9.14,1.95,.665,.42,.174,.33,P.ivory,-.15);
  const studyThrow=group(study,8.92,2.71,-.08);
  studyThrow.userData.detail='Study_Throw';
  box(studyThrow,0,.615,.37,1.13,.053,.29,P.clay,.021);
  const floatingDesk=group(study,7.17,2.31);
  floatingDesk.userData.fixed=true;
  box(floatingDesk,0,.741,0,1.63,.053,.64,P.counter,.010);
  box(floatingDesk,0,.669,.024,1.60,.092,.603,P.oak,.010);
  for(const px of [-.52,0,.52]) {
    box(floatingDesk,px,.682,.337,.508,.096,.028,P.cabinet,.008);
    box(floatingDesk,px,.628,.335,.22,.015,.018,P.walnut,.003);
  }
  box(floatingDesk,-.729,.37,-.08,.058,.69,.51,P.oak,.007);
  const seat=group(study,7.28,2.96);
  plushStool(seat);
  book(study,7.28,2.31,.791,P.clay);
  plant(study,6.80,2.36,.50,.775,true);
  shelf(study,6.02,3.14,1.34,.37,2.39,Math.PI/2);
  cabinet(study,9.40,3.92,.47,.34,2.45,Math.PI);
  const secondaryRug=group(host,6.29,7.35,.015);
  box(secondaryRug,0,.016,0,1.61,.024,1.83,P.rug,.010);
  for(const stripe of [-.64,.64]){
    box(secondaryRug,stripe,.03,0,.015,.004,1.68,P.clay);
    box(secondaryRug,0,.03,stripe*1.32,1.59,.004,.015,P.clay);
  }
  box(secondaryRug,0,.030,0,1.59,.003,.015,P.clay);
  box(host,6.38,.46,8.52,2.19,.48,.98,P.oak,.025);
  for(const x of [5.62,6.37,7.10]){
    box(host,x,.444,8.018,.54,.22,.041,P.walnut,.010);
    box(host,x,.372,7.988,.41,.042,.035,P.oak,.004);
    book(host,x,7.974,.42,P.linen);
  }
  box(host,6.37,.262,8.041,2.10,.013,.019,P.glow,.006);
  box(host,6.39,.746,8.53,2.17,.25,.90,P.linen,.056);
  const daybedThrow=group(host,6.34,8.53,-.06);
  daybedThrow.userData.detail='Secondary_Daybed_Throw';
  box(daybedThrow,0,.877,0,.55,.052,.95,P.clay,.019);
  for(const z of [8.32,8.56,8.79])
    cushion(host,5.54,z,.94,.23,.30,.24,P.ivory,.10);
  cabinet(host,5.73,5.86,.98,.48,2.54,0,P.cabinet);
  const desk=group(host,5.32,7.09,Math.PI/2);
  desk.userData.fixed=true;
  for(const px of [-.65,.65]) box(desk,px,1.26,0,.044,2.51,.37,P.oak,.009);
  box(desk,0,1.392,-.16,1.28,2.14,.035,P.trim,.006);
  for(const y of [.76,1.32,1.76,2.21]) box(desk,0,y,.01,1.33,.038,y===.76?.55:.35,P.counter,.012);
  const centerFrame=group(desk,.035,.20);
  art(centerFrame,0,0,1.08,0,.62,.51);
  for(const lampX of [-.49,.02,.52]){
    const elbow=new T.CatmullRomCurve3([
      new T.Vector3(lampX,2.18,-.12),new T.Vector3(lampX,2.36,-.09),
      new T.Vector3(lampX,2.38,.08),new T.Vector3(lampX,2.23,.146),
    ]);
    const hook=new T.Mesh(new T.TubeGeometry(elbow,12,.010,8,false),P.metal);
    desk.add(hook);
    oval(desk,lampX,2.19,.146,.077,.065,.077,P.glow).castShadow=false;
  }
  for(const px of [-.37,.02,.35]) {
    box(desk,px,1.726,.055,.032,.017,.13,P.glow,.006);
    for(let i=0;i<3;i++) box(desk,px-.047+i*.032,1.438,.026,.025,.194,.14,i===0?P.clay:P.sand,.004);
  }
  book(desk,.10,.079,.817,P.walnut);
  chair(host,5.92,7.01,-Math.PI/2,P.linen).userData.detail='Secondary_Desk_Chair';
  const beanBag=group(host,6.891,7.91,-2.18);
  beanBag.userData.detail='Secondary_Animal_Ottoman';
  oval(beanBag,0,.167,0,.26,.16,.34,P.ivory);
  for(let i=0;i<4;i++){
    const volume=group(host,6.54,7.58,.08+i*.17);
    book(volume,0,0,.042+i*.028,[P.oak,P.green,P.clay,P.linen][i]);
  }
  roundTable(host,5.83,7.58,.22,.31);
  box(host,6.45,.575,9.09,1.98,.085,.70,P.linen,.034);
  plant(host,5.60,9.13,.35,.57);

  bed(host,8.96,7.36,1.68,Math.PI/2,P.clay);
  for(let i=0;i<7;i++) {
    const z=5.99+i*.388;
    box(host,7.801,1.84,z,.042,1.65,.377,P.cabinet,.007);
  }
  box(host,7.831,.97,7.15,.066,.252,2.59,P.clay,.011);
  box(host,7.843,1.112,7.15,.019,.014,2.59,P.glow,.004);
  cylinder(host,8.09,2.01,8.41,.009,.009,1.32,P.metal);
  oval(host,8.09,1.38,8.41,.078,.142,.083,P.glow).castShadow=false;
  const wardrobe=cabinet(host,10.43,6.086,1.82,.41,2.56,0,P.trim);
  box(wardrobe,0,.041,.208,1.82,.037,.020,P.hardware,.002);
  art(host,9.43,4.53,1.50,0,.43,.68);
  cabinet(host,8.03,5.40,.78,.43,2.58,Math.PI/2,P.cabinet);
  const openWardrobe=shelf(host,8.02,6.02,.40,.32,2.46,Math.PI/2);
  openWardrobe.userData.fixed=true;
  box(host,9.65,.429,9.14,3.17,.078,.74,P.linen,.036);
  for(const x of [8.53,9.33,10.13,10.93]) {
    box(host,x,.191,8.708,.76,.31,.035,P.trim,.008);
    box(host,x,.245,8.679,.21,.020,.021,P.walnut,.006);
  }
  box(host,11.13,.429,7.44,.71,.078,2.28,P.linen,.036);
  oval(host,10.89,.54,9.08,.18,.10,.16,P.clay);
  oval(host,10.53,.53,9.11,.23,.084,.17,P.sand);
  plant(host,8.25,9.17,.75,.45,true);
  art(host,9.62,4.61,1.49,0,.46,.54);

  const bathKit=group(host);
  bathKit.userData.fixed=true;
  bathVanity(bathKit,4.22,3.85,Math.PI/2);
  wc(bathKit,4.19,3.08,Math.PI/2);
  shower(bathKit,4.76,2.68,1.65);
  bathVanity(bathKit,11.17,4.98,-Math.PI/2);
  box(bathKit,11.44,1.48,4.55,.13,1.34,.26,P.hardware,.011);
  for(const y of [1.04,1.48,1.92]) {
    box(bathKit,11.37,y,4.55,.13,.026,.23,P.metal);
    oval(bathKit,11.32,y+.118,4.55,.043,.104,.055,P.linen);
  }
  wc(bathKit,11.23,4.24,-Math.PI/2);
  shower(bathKit,10.64,3.92,1.62,true);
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
  const fixed=group(parent,.125,7.12,Math.PI/2);
  const wall=group(interiorTrim,.125,7.12,Math.PI/2);
  const sideUnits=group(interiorJoinery,.125,7.12,Math.PI/2);
  const shelfWidth=2.91;
  box(wall,0,1.33,-.006,shelfWidth,2.56,.094,P.tvStone,.041);
  box(wall,-1.460,1.32,.059,.108,2.57,.21,P.tvStone,.049);
  box(wall,1.454,1.32,.059,.108,2.57,.21,P.tvStone,.049);
  const sideLeft=cabinet(sideUnits,-1.66,.03,.42,.28,2.56,0,P.cabinet);
  const sideRight=cabinet(sideUnits,2.01,.05,1.03,.30,2.55,0,P.cabinet);
  sideLeft.userData.fixed=false;
  sideRight.userData.fixed=false;
  box(sideUnits,2.01,1.35,.239,.182,.096,.020,P.controlPanel,.005);
  for(const y of [1.32,1.35,1.378])
    for(const x of [1.965,2.01,2.055]) box(sideUnits,x,y,.251,.013,.011,.003,P.metal,.001);

  box(fixed,0,.314,.165,shelfWidth,.044,.384,P.tvStone,.015);
  box(fixed,0,.036,.14,shelfWidth,.065,.341,P.walnut,.01);
  box(fixed,0,.154,-.005,shelfWidth,.27,.081,P.oak,.009);
  for(const x of [-1.43,-.99,.47,1.14,1.43])
    box(fixed,x,.164,.146,.027,.258,.348,P.cabinet,.004);
  box(fixed,-1.223,.167,.314,.42,.239,.031,P.cabinet,.007);
  for(const y of [.105,.222]) box(fixed,1.284,y,.314,.281,.109,.031,P.cabinet,.006);
  box(fixed,-.249,.074,.296,1.47,.017,.015,P.hardware,.005);
  box(fixed,-.252,.287,.214,1.453,.013,.026,P.glow,.003);
  for(const [index,media] of [tvBook1,tvBook2,tvBook3,tvBook4,tvBook5].entries())
    pictureSurface(fixed,-.866+index*.279,.174,.202,.146,.195,media,P.ivory,-.178);
  for (let i=0;i<8;i++){
    const book=box(fixed,.514+i*.062,.162,.192,.045,.187,.144,i%3===0?P.walnut:P.linen,.004);
    book.rotation.z=i<3?.21:i>5?-.20:.02;
    box(fixed,book.position.x,.166,.268,.023,.054,.004,i%2?P.clay:P.trim,.002);
  }

  pictureSurface(fixed,-.375,.743,.138,.65,.81,tvRelief,P.trim,-.12);
  pictureSurface(fixed,.139,.587,.186,.375,.501,tvOchre,P.metal,-.12);
  arrangement(fixed,-.946,.153,.335,1.20,true);
  oval(fixed,-.745,.430,.216,.035,.089,.039,P.ivory);
  oval(fixed,-.745,.522,.221,.029,.033,.031,P.sand);
  box(fixed,.672,.373,.181,.479,.067,.181,P.glass,.004);
  box(fixed,.672,.338,.181,.483,.014,.184,P.oak,.004);
  for(let i=0;i<4;i++){
    const miniature=box(fixed,.514+i*.09,.356,.18,.072,.010,.079,i%2?P.ivory:P.walnut,.003);
    miniature.rotation.y=i*.37;
  }
  for(let i=0;i<5;i++){
    const book=box(fixed,1.08+i*.042,.433,.127,.033,.191,.15,i%2?P.linen:P.walnut,.003);
    book.rotation.z=.14+i*.021;
  }
  box(wall,.923,1.36,.089,.079,.59,.052,P.hardware,.026);
  box(wall,.923,1.294,.133,.058,.44,.064,P.glow,.025);
  const light=new T.PointLight('#ffe0ac',1.2,1.03);
  light.position.set(.923,1.29,.18);
  wall.add(light);
  for(const [x,z] of [[.40,6.04],[.40,7.18],[.40,8.35]]) {
    cylinder(interiorTrim,x,2.536,z,.027,.027,.014,P.glow);
  }
}

function interiorFinish(parent,floors) {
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
  tray(2.00,.31,3.58,2.44);
  for(const [x,z] of [[.92,1.49],[2.36,.96],[3.35,1.89],[4.34,3.81],[10.69,4.50],[10.83,3.55]]) {
    cylinder(parent,x,2.732,z,.052,.052,.019,P.glow);
    const lamp=new T.PointLight('#ffe0b6',4.3,3.0);
    lamp.position.set(x,2.63,z);
    parent.add(lamp);
  }

  for(const [x,z,w,h,angle] of [
    [.99,8.67,.46,2.51,0],[4.50,8.67,.37,2.51,0],
    [8.02,9.43,.34,2.48,0],[11.42,6.03,.39,2.49,Math.PI/2],
    [5.25,8.63,.25,2.40,0],[7.47,8.63,.23,2.40,0],
    [6.54,1.86,.29,2.50,0],[9.42,1.88,.30,2.50,0]
  ]) curtain(parent,x,z,w,h,angle);

  function horizontalBlind(x,z,angle,w,start,end) {
    const g=group(parent,x,z,angle);
    const count=Math.ceil((end-start)/.055);
    for(let i=0;i<count;i++) box(g,0,start+i*.055,0,w,.047,.014,P.curtain,.006);
  }
  horizontalBlind(3.706,1.18,Math.PI/2,.72,1.48,2.30);
  horizontalBlind(4.90,1.80,0,.62,1.49,2.27);
  horizontalBlind(10.51,3.00,0,.63,1.49,2.29);

  const backsplash=floors.tile.clone();
  backsplash.map=floors.tile.map.clone();
  backsplash.map.repeat.set(1,1);
  backsplash.map.needsUpdate=true;
  for(const [x,z,w,d] of [[3.911,3.05,.022,2.33],[5.587,3.02,.022,2.33],
    [9.809,3.52,.022,.96],[11.492,4.17,.022,2.31]]) {
    box(parent,x,1.34,z,w,2.61,d,backsplash);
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
    const lamp=new T.PointLight('#ffe2c3',7,Math.max(w,d)+.40,2);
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
    ...[...displayArt.keys()].map(asset=>load(asset,{color:true})),
  ]).then(([floor,marble,normal,roughness,fabric,wallStone,joinery,...artMaps])=>{
    floors.stone.map=floor;
    floors.stone.roughness=.39;
    floors.stone.needsUpdate=true;
    P.stonePanel.map=marble;
    P.stonePanel.normalMap=normal;
    P.stonePanel.roughnessMap=roughness;
    P.stonePanel.normalScale.set(.19,.19);
    P.stonePanel.needsUpdate=true;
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
function installFurnishings(furniture) {
  const slots=[];
  furniture.traverse(obj=>{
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
  const floors = Object.fromEntries(['stone','deck','wood','tile'].map(kind=>[kind,floorMaterial(kind)]));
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
  interiorFinish(ceilings,floors);
  const furniture=group(scene);
  const builtIns=group(scene);
  addFurniture(furniture);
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
      if(kind==='door'){
        opening.visible=interior;
        continue;
      }
      const openingHeight = Math.min(span,(interior || kind==='rail' ? height : cut+.19)-sill);
      opening.visible=openingHeight>.075&&!(interior&&livingSlider);
      panes.scale.y=Math.max(.001,openingHeight);
      panes.position.y=sill+openingHeight/2;
      for(const stile of stiles) {
        stile.scale.y=panes.scale.y;
        stile.position.y=panes.position.y;
      }
      header.position.y=sill+openingHeight;
    }
  }
  const ready=Promise.all([detailTextures(floors),installFurnishings(furniture)]);
  return {surfaces,configure,ready};
}
