import { Texture } from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

export async function readEmbeddedArchive(id) {
  // The script starts before the data block is parsed. Once it is present,
  // use the browser's binary decoder without evaluating an enormous literal.
  if(document.readyState==='loading') {
    await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  }
  const block=document.getElementById(id);
  if(!block) throw new Error('Missing offline asset: '+id);
  const base64=block.textContent;
  block.remove();
  const bytes=decodeBase64(base64);
  if(typeof DecompressionStream!=='function') return gunzipSync(bytes).buffer;
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

function decodeBase64(base64) {
  if(Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  const raw=atob(base64), bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++) bytes[i]=raw.charCodeAt(i);
  return bytes;
}

// Start embedded bitmap decoding alongside node/mesh parsing. GLTFLoader
// still owns sampler selection, UV transforms, texture sharing and color space.
export function preloadEmbeddedImages(parser) {
  return {
    name:'ApartmentImages',
    beforeRoot() {
      const buffer=parser.extensions.KHR_binary_glTF?.body;
      if(!buffer||!parser.textureLoader?.isImageBitmapLoader||!parser.sourceCache) return;
      const {images=[],bufferViews=[]}=parser.json;
      images.forEach(({bufferView,mimeType,extras},index)=>{
        const view=bufferViews[bufferView];
        if(!view||view.buffer!==0||view.extensions||!['image/jpeg','image/png'].includes(mimeType)) return;
        const bytes=new Uint8Array(buffer,view.byteOffset??0,view.byteLength);
        const blob=new Blob([bytes],{type:mimeType});
        const bitmap=createImageBitmap(blob,{...parser.textureLoader.options,colorSpaceConversion:'none'});
        parser.sourceCache[index]=bitmap.then(image=>{
          const texture=new Texture(image);
          texture.userData={...extras,mimeType};
          texture.needsUpdate=true;
          return texture;
        },()=>{
          // Restore Three's standard loader for formats a browser cannot
          // decode from the binary view directly.
          delete parser.sourceCache[index];
          return parser.loadImageSource(index,parser.textureLoader);
        });
      });
    },
  };
}
