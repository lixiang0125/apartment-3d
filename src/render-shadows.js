// Shadow maps use the visible casters, their transforms, and the light's
// projection. Camera orientation, measurement markers, and lighting exposure
// do not affect the depth map. Keep the exact map until one input changes.
export function createShadowState(scene, renderer) {
  let revision=0;
  let casters='';
  let lights=[];
  let dirty=true;
  let transforms=new WeakMap();
  let maps=new WeakMap();

  function update(camera) {
    if(!dirty) return renderer.shadowMap.needsUpdate;
    const visibleCasters=[];
    lights=[];
    scene.traverseVisible(object=>{
      if(object.isLight&&object.castShadow&&camera.layers.test(object.layers)) lights.push(object);
      if(!object.isMesh||!object.castShadow||!camera.layers.test(object.layers)) return;
      let source=transforms.get(object);
      if(!source||!source.matrix.equals(object.matrixWorld)) {
        source={matrix:object.matrixWorld.clone(),key:++revision};
        transforms.set(object,source);
      }
      visibleCasters.push(source.key);
    });
    casters=visibleCasters.join(',');
    dirty=false;
    let needsUpdate=false;
    for(const light of lights) {
      const {shadow}=light;
      const key=[
        casters,light.matrixWorld.elements,light.target?.matrixWorld.elements,
        light.angle,light.distance,shadow.mapSize.x,shadow.mapSize.y,
      ].join('/');
      shadow.autoUpdate=false;
      // A pending map must not be marked as applied if a preset was shown
      // from the GPU cache, or if a different camera renders first.
      if(!shadow.map||shadow.needsUpdate||maps.get(shadow)!==key) {
        shadow.needsUpdate=true;
        maps.set(shadow,key);
        needsUpdate=true;
      }
    }
    renderer.shadowMap.needsUpdate=needsUpdate;
    return needsUpdate;
  }

  return {
    invalidate() { dirty=true; },
    reset() {
      for(const light of lights) light.shadow.needsUpdate=true;
      maps=new WeakMap();
      transforms=new WeakMap();
      dirty=true;
    },
    update,
  };
}
