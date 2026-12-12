// Upload the decoded textures that upcoming room views need in small GPU
// batches. Never change a texture's source, filtering, format or mipmaps.
const batchBytes=4*1024*1024;
const idleBytes=96*1024*1024;

export function texturesOf(object, into) {
  if(!object.isMesh) return;
  const materials=Array.isArray(object.material)?object.material:[object.material];
  for(const material of materials) materialTextures(material,into);
}

export function materialTextures(material,into) {
  for(const key in material) {
    const texture=material[key];
    if(texture?.isTexture&&!texture.isRenderTargetTexture&&texture.image?.width) into.add(texture);
  }
}

export function createTextureWarmup(renderer) {
  const gl=renderer.getContext();
  const queued=new Set();
  let fence=null, allowance=idleBytes;
  const uploaded=texture=>renderer.properties.get(texture).__version===texture.version;
  function prioritize(textures) {
    for(const tex of textures) if(!uploaded(tex)) queued.delete(tex);
    const earlier=[...queued];
    queued.clear();
    for(const tex of textures) if(!uploaded(tex)) queued.add(tex);
    for(const tex of earlier) queued.add(tex);
  }
  return {
    add(textures) {
      for(const texture of textures) if(!uploaded(texture)) queued.add(texture);
    },
    prioritize,
    get pending() { return queued.size>0&&allowance>0; },
    step() {
      if(fence) {
        const status=gl.clientWaitSync(fence,0,0);
        if(status===gl.TIMEOUT_EXPIRED) return false;
        gl.deleteSync(fence);
        fence=null;
        if(status===gl.WAIT_FAILED) {
          queued.clear();
          return false;
        }
      }
      let bytes=0, count=0;
      for(const texture of queued) {
        if(uploaded(texture)) { queued.delete(texture); continue; }
        const size=texture.image.width*texture.image.height*(texture.generateMipmaps?16/3:4);
        if(size>allowance) { queued.delete(texture); continue; }
        if(count&&(bytes+size>batchBytes||count>=6)) break;
        queued.delete(texture);
        renderer.initTexture(texture);
        allowance-=size;
        bytes+=size;
        count++;
      }
      if(count) {
        fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if(fence) gl.flush();
      }
      return count>0;
    },
    reset() {
      fence=null;
      queued.clear();
      allowance=idleBytes;
    },
  };
}
