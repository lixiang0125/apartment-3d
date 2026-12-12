import { BufferAttribute, Texture } from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

function takeBytes(id) {
  const block=document.getElementById(id);
  if(!block) throw new Error('Missing offline asset: '+id);
  const base64=block.textContent;
  block.remove();
  return decodeBase64(base64);
}

// A script element exists before its entire text has arrived. Wait for
// the marker after both gzip blocks, even if viewer startup was deferred.
export const archivesReady=typeof document!=='undefined'&&document.readyState==='loading'?
  new Promise(resolve=>{
    function ready() {
      document.removeEventListener('apartment-archives',ready);
      document.removeEventListener('DOMContentLoaded',ready);
      resolve();
    }
    document.addEventListener('apartment-archives',ready);
    document.addEventListener('DOMContentLoaded',ready);
  }):Promise.resolve();

export async function readEmbeddedArchive(id) {
  await archivesReady;
  const bytes=takeBytes(id);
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

// The Blender export has thousands of tightly packed arrays. Share their
// storage instead of copying one bufferView per attribute. Let GLTFLoader
// handle sparse, interleaved, extended and nonstandard accessors as usual.
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
function cacheAttributes(parser,buffer) {
  const {accessors=[],bufferViews}=parser.json;
  for(const [index,a] of accessors.entries()) {
    const view=bufferViews[a.bufferView], size=components[a.type];
    const Type=a.componentType===5126?Float32Array:a.componentType===5123?Uint16Array:null;
    if(!Type||!size||!view||view.buffer!==0||view.byteStride||view.extensions||a.sparse||a.extensions) continue;
    const offset=a.byteOffset??0, start=(view.byteOffset??0)+offset;
    const count=a.count*size, bytes=count*Type.BYTES_PER_ELEMENT;
    if(start%Type.BYTES_PER_ELEMENT||offset+bytes>view.byteLength||start+bytes>buffer.byteLength) continue;
    const attribute=new BufferAttribute(new Type(buffer,start,count),size,!!a.normalized);
    parser.cache.add('accessor:'+index,Promise.resolve(attribute));
  }
}

// The second buffer is local to this document, including for browsers using
// Three's standard image loader. Never fetch the logical URI over the network.
function bindImages(parser) {
  const bytes=takeBytes('apartment-images');
  if(bytes.byteLength!==parser.json.buffers[1].byteLength) throw Error('Invalid offline image buffer');
  parser.cache.add('buffer:1',Promise.resolve(bytes.buffer));
  return bytes.buffer;
}

// Start embedded bitmap decoding alongside node/mesh parsing. GLTFLoader
// still owns sampler selection, UV transforms, texture sharing and color space.
export function preloadEmbeddedImages(parser) {
  return {
    name:'ApartmentImages',
    beforeRoot() {
      const buffer=parser.extensions.KHR_binary_glTF?.body;
      if(buffer&&parser.cache) cacheAttributes(parser,buffer);
      if(parser.json.buffers?.[1]?.uri!=='apartment-images.bin') return preload(buffer);
      if(document.readyState!=='loading') return preload(buffer,bindImages(parser));
      return new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
        .then(()=>preload(buffer,bindImages(parser)));
    },
  };

  function preload(buffer,imagesBuffer) {
    if(!parser.textureLoader?.isImageBitmapLoader||!parser.sourceCache) return;
    const {images=[],bufferViews=[]}=parser.json;
    images.forEach(({bufferView,mimeType,extras},index)=>{
      const view=bufferViews[bufferView];
      const source=view?.buffer===0?buffer:view?.buffer===1?imagesBuffer:null;
      if(!source||view.extensions||!['image/jpeg','image/png'].includes(mimeType)) return;
      const bytes=new Uint8Array(source,view.byteOffset??0,view.byteLength);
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
  }
}
