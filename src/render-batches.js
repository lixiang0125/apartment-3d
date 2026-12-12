import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, walls } from './plan.js';
import { keepEntryCabinet } from './interiors.js';

const worldBounds=new WeakMap();
// The wall and shower mirrors are stationary. Every visible ray passes
// through the surface, so reject a batch only if a solid wall blocks the
// entire padded mirror rectangle. Restore the outer pass on nested draws.
const mirrorViews=new WeakMap();
let aperture;

export function withMirrorBounds(mirror,draw) {
  const previous=aperture;
  let record=mirrorViews.get(mirror);
  if(!record) {
    const bounds=new T.Box3().setFromObject(mirror);
    if(bounds.isEmpty()||bounds.min.y<0||bounds.max.y>height) return draw();
    bounds.expandByScalar(.04);
    record={min:bounds.min,max:bounds.max,hidden:new WeakMap()};
    mirrorViews.set(mirror,record);
  }
  aperture=record;
  try {return draw();} finally {aperture=previous;}
}

let motionEye=false;
const viewCell=.08;
const cellOrigin=new T.Vector3(NaN,NaN,NaN);
let eyeRevision=0;

export function withStaticOcclusion(eye,draw) {
  // Bounds are tested against the entire cell, so tiny WASD steps and pans
  // can both reuse the answer without hiding anything visible at its edge.
  const x=Math.floor(eye.x/viewCell)*viewCell, z=Math.floor(eye.z/viewCell)*viewCell;
  if(x!==cellOrigin.x||z!==cellOrigin.z) {
    cellOrigin.set(x,0,z);
    eyeRevision++;
  }
  motionEye=true;
  try { return draw(); }
  finally { motionEye=false; }
}
const intersectsSphere=T.Frustum.prototype.intersectsObject;
// Retain the stock sphere test, then reject sphere false positives against the
// mesh's world-space box. Imported fittings never change their transforms.
T.Frustum.prototype.intersectsObject=function(object) {
  const item=worldBounds.get(object);
  if(!item) return intersectsSphere.call(this,object);
  if(!this.intersectsSphere(item.sphere)||!this.intersectsBox(item.bounds)) return false;
  if(!item.test) return true;
  if(aperture) {
    let hidden=aperture.hidden.get(object);
    if(hidden===undefined) {
      hidden=item.test(aperture.min,0,aperture.max);
      aperture.hidden.set(object,hidden);
    }
    return !hidden;
  }
  if(!motionEye) return true;
  if(item.revision!==eyeRevision) {
    item.occluded=item.test(cellOrigin,viewCell);
    item.revision=eyeRevision;
  }
  return !item.occluded;
};

export function fitStaticBounds(root) {
  root.updateMatrixWorld(true);
  root.traverse(object=>{
    if(!object.isMesh||object.isReflector||object.isSkinnedMesh||object.isInstancedMesh||
      object.morphTargetInfluences||Array.isArray(object.material)||object.material.displacementMap) return;
    const {geometry}=object;
    if(!geometry.boundingBox) geometry.computeBoundingBox();
    if(!geometry.boundingBox?.isEmpty()) {
      if(!geometry.boundingSphere) geometry.computeBoundingSphere();
      const bounds=geometry.boundingBox.clone().applyMatrix4(object.matrixWorld).expandByScalar(.003);
      const sphere=geometry.boundingSphere.clone().applyMatrix4(object.matrixWorld);
      worldBounds.set(object,{bounds,sphere,test:wallOcclusionTest(bounds,true),revision:-1,occluded:false});
    }
  });
}

export function batchFittings(room) {
  const groups=new Map();
  const targets=new Set();
  const local=new T.Matrix4().copy(room.matrixWorld).invert();

  function collect(node, host, section='common') {
    if(node.isLight&&node.target) targets.add(node.target);
    const {hideForShot,onlyForShot,roomPreview}=node.userData;
    if(hideForShot||onlyForShot||roomPreview) host=node;
    if(node!==room&&node.userData.sampleOnly) section=keepEntryCabinet(node)?'entry':'original';
    for(const child of node.children) collect(child,host,section);
    if(node.children.length||!node.visible||!node.isMesh||node.isReflector||node.isInstancedMesh||
      node.isSkinnedMesh||node.userData.mirrorRoom||node.userData.pileSurface||node.matrixWorld.determinant()<0) return;
    const {geometry,material}=node;
    if(Array.isArray(material)||material.transparent||material.transmission||geometry.groups.length||
      Object.keys(geometry.morphAttributes).length) return;
    const attributes=Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
      .map(([name,attr])=>[name,attr.array.constructor.name,attr.itemSize,attr.normalized].join(':'));
    const key=[host.id,material.id,node.castShadow,node.receiveShadow,node.renderOrder,node.layers.mask,
      Boolean(geometry.index),
      ...attributes].join('/');
    if(!groups.has(key)) groups.set(key,{host,common:[],entry:[],original:[]});
    groups.get(key)[section].push(node);
  }
  collect(room,room);

  const transform=new T.Matrix4();
  for(const {host,common,entry,original} of groups.values()) {
    if(common.length+entry.length+original.length<2) continue;
    // Keep the original single draw per material. The two redesigns need
    // different prefixes of the same buffer, including in the shadow pass.
    const changed=entry.length||original.length;
    const meshes=changed?common.concat(entry,original):common;
    local.copy(host.matrixWorld).invert();
    const parts=meshes.map(mesh=>mesh.geometry.clone().applyMatrix4(transform.multiplyMatrices(local,mesh.matrixWorld)));
    const geometry=mergeGeometries(parts);
    for(const part of parts) part.dispose();
    if(!geometry) continue;
    const first=meshes[0];
    const batch=new T.Mesh(geometry,first.material);
    if(changed) {
      const count=list=>list.reduce((n,{geometry:g})=>n+(g.index??g.attributes.position).count,0);
      const shared=count(common);
      batch.userData.designCounts={long:shared,nested:shared+count(entry)};
    }
    batch.name=host.name+' · 静态网格';
    batch.castShadow=first.castShadow;
    batch.receiveShadow=first.receiveShadow;
    batch.renderOrder=first.renderOrder;
    batch.layers.mask=first.layers.mask;
    for(const mesh of meshes) mesh.removeFromParent();
    host.add(batch);
  }

  // Blender exports a transform node for almost every fitting. When the
  // meshes have been merged, many of these branches no longer draw anything.
  // Keep light targets, visibility gates, and any node with runtime metadata.
  function prune(node) {
    for(let i=node.children.length-1;i>=0;i--) {
      const child=node.children[i];
      prune(child);
      if((child.type==='Group'||child.type==='Object3D')&&!child.children.length&&
        !Object.keys(child.userData).length&&!targets.has(child)) node.remove(child);
    }
  }
  prune(room);
}

const solidWalls=walls.filter(wall=>wall.kind==='wall'||wall.kind==='structure').map(({x1,x2,z1,z2})=>
  x1===x2?{axis:'x',along:'z',plane:x1,start:Math.min(z1,z2),end:Math.max(z1,z2)}:
    {axis:'z',along:'x',plane:z1,start:Math.min(x1,x2),end:Math.max(x1,x2)});

export function wallOcclusionTest(bounds,optional=false) {
  if(bounds.min.y<-.025||bounds.max.y>height+.025) return optional?null:()=>false;
  // An apartment fitting never moves: reject walls intersecting its bounds
  // once, not on every walking frame.
  const candidates=[];
  for(const {axis,along,plane,start,end} of solidWalls) {
    const near=bounds.min[axis],far=bounds.max[axis];
    if(!(near>plane+.03||far<plane-.03)) continue;
    candidates.push({axis,along,plane,start:start+.03,end:end-.03,near,far,
      low:bounds.min[along],high:bounds.max[along]});
  }
  if(!candidates.length) return optional?null:()=>false;
  // Along a ray segment, the intersection is a convex interpolation.
  // Bound its interpolation weight for all eye/mesh endpoints on the wall
  // normal, then bound the intersections along the wall using that interval.
  return (eye,span=0,endPoint)=>{
    for(const {axis,along,plane,start,end,near,far,low,high} of candidates) {
      const origin=eye[axis], last=endPoint?endPoint[axis]:origin+span;
      const opposite=near>plane+.03?last<plane-.06:origin>plane+.06;
      if(!opposite) continue;
      const distance=plane-origin, lastDistance=plane-last;
      const a=distance/(near-origin), b=distance/(far-origin);
      const c=lastDistance/(near-last), d=lastDistance/(far-last);
      const t0=Math.min(a,b,c,d), t1=Math.max(a,b,c,d);
      const e=eye[along], f=endPoint?endPoint[along]:e+span;
      const min=e+(low-e)*(low<e?t1:t0);
      const max=f+(high-f)*(high>f?t1:t0);
      if(min>start&&max<end) return true;
    }
    return false;
  };
}

export function hiddenByWall(bounds,eye) {
  return wallOcclusionTest(bounds)(eye);
}
