// A depth map belongs to its light and exact caster transforms, not to the
// viewing angle. Preserve completed maps when switching the wall cut between
// interior and overview so the first live frame does not redraw the shadows.
export function createShadowState(scene, renderer, byteBudget=96*1024*1024) {
  let revision=0;
  let lights=[];
  let dirty=true;
  let restored=false;
  let transforms=new WeakMap();
  let currentKeys=new WeakMap();
  const saved=new Map(); // render target -> cached map, oldest first
  let bytes=0;

  function forget(map, {detach=false}={}) {
    const entry=saved.get(map);
    if(!entry) return;
    saved.delete(map);
    bytes-=entry.bytes;
    if(entry.shadow.map===map) {
      if(!detach) return; // A live map is still usable, but no longer retained.
      entry.shadow.map=null;
    }
    map.dispose?.();
  }

  function casterKey(object) {
    let history=transforms.get(object);
    if(!history) transforms.set(object,history=[]);
    let index=history.findIndex(entry=>entry.matrix.equals(object.matrixWorld));
    if(index<0) {
      history.unshift({matrix:object.matrixWorld.clone(),key:++revision});
      // Full-height, cutaway and plan are the usual three static positions.
      if(history.length>4) history.pop();
    } else if(index) {
      history.unshift(history.splice(index,1)[0]);
    }
    return history[0].key;
  }

  function update(camera) {
    restored=false;
    if(!dirty) return renderer.shadowMap.needsUpdate;
    const visibleCasters=[];
    lights=[];
    scene.traverseVisible(object=>{
      if(!camera.layers.test(object.layers)||!object.castShadow) return;
      if(object.isLight) lights.push(object);
      if(object.isMesh) visibleCasters.push(casterKey(object));
    });
    const casters=visibleCasters.join(',');
    let needsUpdate=false;
    for(const light of lights) {
      const {shadow}=light;
      const key=[
        renderer.shadowMap.type,casters,light.matrixWorld.elements,light.target?.matrixWorld.elements,
        light.angle,shadow.focus,shadow.aspect,light.distance,
        shadow.camera?.near,shadow.camera?.far,shadow.mapSize.x,shadow.mapSize.y,
      ].join('/');
      shadow.autoUpdate=false;
      if(shadow.map&&!shadow.needsUpdate&&currentKeys.get(shadow)===key) continue;
      const entry=[...saved.values()].find(item=>item.shadow===shadow&&item.key===key);
      if(entry) {
        if(shadow.map&&shadow.map!==entry.map&&!saved.has(shadow.map)) shadow.map.dispose?.();
        shadow.map=entry.map;
        shadow.matrix.copy(entry.matrix);
        shadow.needsUpdate=false;
        restored=true;
        saved.delete(entry.map);
        saved.set(entry.map,entry);
      } else {
        // Do not overwrite a retained map for another wall cut or room.
        if(saved.has(shadow.map)) shadow.map=null;
        shadow.needsUpdate=true;
        needsUpdate=true;
      }
      currentKeys.set(shadow,key);
    }
    renderer.shadowMap.needsUpdate=needsUpdate;
    dirty=false;
    return needsUpdate;
  }

  function retain(background=false) {
    for(const {shadow} of lights) {
      const map=shadow.map;
      const key=currentKeys.get(shadow);
      if(!map||!key||shadow.needsUpdate||saved.has(map)||map.isWebGLCubeRenderTarget||shadow.mapPass) continue;
      const size=(map.width??shadow.mapSize.x)*(map.height??shadow.mapSize.y)*8;
      if(size>byteBudget) continue;
      if(background&&bytes+size>byteBudget) continue;
      while(bytes+size>byteBudget) forget(saved.keys().next().value);
      saved.set(map,{shadow,key,map,matrix:shadow.matrix.clone(),bytes:size});
      bytes+=size;
    }
  }

  return {
    get restored() { return restored; },
    invalidate() { dirty=true; },
    reset() {
      for(const map of saved.keys()) forget(map,{detach:true});
      for(const light of lights) light.shadow.needsUpdate=true;
      currentKeys=new WeakMap();
      transforms=new WeakMap();
      dirty=true;
    },
    update,
    retain,
  };
}
