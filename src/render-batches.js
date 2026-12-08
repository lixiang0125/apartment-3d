import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, walls } from './plan.js';

export function batchFittings(room) {
  const groups=new Map();
  const local=new T.Matrix4().copy(room.matrixWorld).invert();
  const point=new T.Vector3();

  function collect(node, host) {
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
    point.setFromMatrixPosition(node.matrixWorld);
    const key=[host.id,material.id,node.castShadow,node.receiveShadow,node.renderOrder,Boolean(geometry.index),
      Math.floor(point.x/2.8),Math.floor(point.z/2.8),...attributes].join('/');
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
    for(const mesh of meshes) mesh.removeFromParent();
    host.add(batch);
  }
}

const solidWalls=walls.filter(wall=>wall.kind==='wall'||wall.kind==='structure').map(({x1,x2,z1,z2})=>
  x1===x2?{axis:'x',along:'z',plane:x1,start:Math.min(z1,z2),end:Math.max(z1,z2)}:
    {axis:'z',along:'x',plane:z1,start:Math.min(x1,x2),end:Math.max(x1,x2)});

export function hiddenByWall(bounds, eye) {
  if(bounds.min.y<-.025||bounds.max.y>height+.025) return false;
  // Cull only when every corner of the footprint is behind the same solid wall.
  return solidWalls.some(({axis,along,plane,start,end})=>{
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
