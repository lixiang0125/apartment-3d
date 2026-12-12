import { Vector3, WebGLRenderTarget } from 'three';
import { withMirrorBounds } from './render-batches.js';

const byteBudget=28*1024*1024;

// Resting mirrors render as usual. Moving cameras sample a completed image and
// its world-space projection together; neither is changed by camera input.
export function createReflectionReuse(renderer, budget=byteBudget) {
  const saved=new Map();
  const normal=new Vector3(), eye=new Vector3(), origin=new Vector3();
  let frame, bytes=0;

  function remove(key,sample) {
    sample.target.dispose();
    bytes-=sample.bytes;
    saved.delete(key);
  }
  const cacheKey=(key,id)=>key+'\n'+id;

  function save(key,mirror,target) {
    const existing=saved.get(key);
    if(existing&&!existing.background&&frame.background) return;
    if(existing) remove(key,existing);
    const size=target.width*target.height*8;
    if(size>budget) return;
    while(bytes+size>budget) {
      const oldestPreview=[...saved].find(([,sample])=>sample.background);
      if(frame.background&&!oldestPreview) return;
      remove(...(oldestPreview??saved.entries().next().value));
    }
    const tex=target.texture;
    const snapshot=new WebGLRenderTarget(target.width,target.height,{
      type:tex.type,format:tex.format,colorSpace:tex.colorSpace,
      minFilter:tex.minFilter,magFilter:tex.magFilter,depthBuffer:false,
    });
    const previous=renderer.getRenderTarget();
    const face=renderer.getActiveCubeFace(), level=renderer.getActiveMipmapLevel();
    try {
      renderer.initRenderTarget(snapshot);
      renderer.copyTextureToTexture(tex,snapshot.texture);
    } catch(error) {
      snapshot.dispose();
      throw error;
    } finally {
      renderer.setRenderTarget(previous,face,level);
    }
    saved.set(key,{target:snapshot,bytes:size,background:frame.background,
      matrix:mirror.material.uniforms.textureMatrix.value.clone()});
    bytes+=size;
  }

  function attach(mirror,id,allowDraw=()=>true) {
    const target=mirror.getRenderTarget(), draw=mirror.onBeforeRender.bind(mirror);
    mirror.userData.reflectionId=id;
    mirror.onBeforeRender=(renderer,scene,camera,...args)=>{
      const {textureMatrix,tDiffuse}=mirror.material.uniforms;
      if(frame?.frozen) {
        const key=cacheKey(frame.key,id), sample=saved.get(key);
        if(sample) {
          tDiffuse.value=sample.target.texture;
          textureMatrix.value.copy(sample.matrix);
          sample.background=false;
          saved.delete(key);
          saved.set(key,sample);
        }
        return;
      }
      if(!allowDraw(renderer)) return;
      tDiffuse.value=target.texture;
      // Only the ensuite has a closed wall/shower pair. Keep floor,
      // appliance and open-room reflections on the full visibility path.
      if(frame?.room==='suite'&&!id.startsWith('floor:')) {
        withMirrorBounds(mirror,()=>draw(renderer,scene,camera,...args));
      } else draw(renderer,scene,camera,...args);
      if(frame?.camera!==camera||frame.recorded.has(id)) return;
      // Three skips its reflection pass when the eye is behind the surface.
      // Do not save an older capture under the newly selected view in that case.
      normal.set(0,0,1).transformDirection(mirror.matrixWorld);
      origin.setFromMatrixPosition(mirror.matrixWorld);
      eye.setFromMatrixPosition(camera.matrixWorld);
      if(origin.sub(eye).dot(normal)>0) return;
      frame.recorded.add(id);
      save(cacheKey(frame.key,id),mirror,target);
    };
    return mirror;
  }

  return {
    attach,
    has(key,id) { return saved.has(cacheKey(key,id)); },
    withFrame(options,draw) {
      const previous=frame;
      frame={...options,recorded:new Set()};
      try { return draw(); }
      finally { frame=previous; }
    },
    clear() {
      for(const [key,sample] of saved) remove(key,sample);
    },
  };
}
