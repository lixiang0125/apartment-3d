import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, walls } from './plan.js';

const worldBounds=new WeakMap();
const intersectsSphere=T.Frustum.prototype.intersectsObject;
// Retain the stock sphere test, then reject sphere false positives against the
// mesh's world-space box. Imported fittings never change their transforms.
T.Frustum.prototype.intersectsObject=function(object) {
  if(!intersectsSphere.call(this,object)) return false;
  const bounds=worldBounds.get(object);
  return !bounds||this.intersectsBox(bounds);
};

export function fitStaticBounds(root) {
  root.updateMatrixWorld(true);
  root.traverse(object=>{
    if(!object.isMesh||object.isReflector||object.isSkinnedMesh||object.isInstancedMesh||
      object.morphTargetInfluences||Array.isArray(object.material)||object.material.displacementMap) return;
    const {geometry}=object;
    if(!geometry.boundingBox) geometry.computeBoundingBox();
    if(!geometry.boundingBox?.isEmpty()) {
      worldBounds.set(object,geometry.boundingBox.clone().applyMatrix4(object.matrixWorld).expandByScalar(.003));
    }
  });
}

export function batchFittings(room) {
  const groups=new Map();
  const targets=new Set();
  const local=new T.Matrix4().copy(room.matrixWorld).invert();

  function collect(node, host) {
    if(node.isLight&&node.target) targets.add(node.target);
    const {hideForShot,onlyForShot,roomPreview}=node.userData;
    if(hideForShot||onlyForShot||roomPreview) host=node;
    for(const child of node.children) collect(child,host);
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
    if(!groups.has(key)) groups.set(key,{host,meshes:[]});
    groups.get(key).meshes.push(node);
  }
  collect(room,room);

  const transform=new T.Matrix4();
  for(const {host,meshes} of groups.values()) {
    if(meshes.length<2) continue;
    local.copy(host.matrixWorld).invert();
    const parts=meshes.map(mesh=>mesh.geometry.clone().applyMatrix4(transform.multiplyMatrices(local,mesh.matrixWorld)));
    const geometry=mergeGeometries(parts);
    for(const part of parts) part.dispose();
    if(!geometry) continue;
    const first=meshes[0];
    const batch=new T.Mesh(geometry,first.material);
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

export function wallOcclusionTest(bounds) {
  if(bounds.min.y<-.025||bounds.max.y>height+.025) return ()=>false;
  // An apartment fitting never moves: reject walls intersecting its bounds
  // once, not on every walking frame.
  const candidates=solidWalls.filter(({axis,plane})=>
    bounds.min[axis]>plane+.03||bounds.max[axis]<plane-.03);
  // Cull only when every corner of the footprint is behind the same solid wall.
  return eye=>candidates.some(({axis,along,plane,start,end})=>{
    const origin=eye[axis];
    if((origin>=plane-.06||bounds.min[axis]<=plane+.03)&&
      (origin<=plane+.06||bounds.max[axis]>=plane-.03)) return false;
    const distance=plane-origin;
    const entry=eye[along];
    const across=(depth,edge)=>entry+(edge-entry)*distance/(depth-origin);
    const a=across(bounds.min[axis],bounds.min[along]);
    const b=across(bounds.max[axis],bounds.min[along]);
    const c=across(bounds.min[axis],bounds.max[along]);
    const d=across(bounds.max[axis],bounds.max[along]);
    return Math.min(a,b,c,d)>start+.03&&Math.max(a,b,c,d)<end-.03;
  });
}

export function hiddenByWall(bounds,eye) {
  return wallOcclusionTest(bounds)(eye);
}
