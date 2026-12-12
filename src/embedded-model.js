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

// Register the local buffer promises before GLTFLoader can request a URI.
// The following script marker means the entire base64 block is available.
function imageBuffer(id,byteLength) {
  function read() {
    const bytes=takeBytes(id);
    if(bytes.length!==byteLength) throw Error('Invalid offline image buffer');
    return bytes.buffer;
  }
  if(document.readyState!=='loading'||document.getElementById(id+'-ready')) return Promise.resolve(read());
  return new Promise(resolve=>{
    function ready() {
      document.removeEventListener(id,ready);
      document.removeEventListener('DOMContentLoaded',ready);
      resolve();
    }
    document.addEventListener(id,ready);
    document.addEventListener('DOMContentLoaded',ready);
  }).then(read);
}

function decodeBitmap(bytes,mimeType,options) {
  return createImageBitmap(new Blob([bytes],{type:mimeType}),{...options,colorSpaceConversion:'none'});
}

export function startImageDecoding({prefix,earlyImages}) {
  const buffers=[], images=[];
  if(typeof createImageBitmap==='function') {
    for(const {index,buffer,byteLength,length,mimeType} of earlyImages) {
      const bytes=imageBuffer(prefix+'apartment-images-'+buffer,length);
      buffers[buffer]=bytes;
      images[index]=bytes.then(data=>decodeBitmap(new Uint8Array(data,0,byteLength),mimeType,{premultiplyAlpha:'none'}));
      // A failed early bitmap is retried with Three's loader in beforeRoot.
      images[index].catch(()=>{});
    }
  }
  return {buffers,images};
}

// Start embedded bitmap decoding alongside node/mesh parsing. GLTFLoader
// still owns sampler selection, UV transforms, texture sharing and color space.
export function preloadEmbeddedImages(parser,{prefix='',removed,originals}={},early) {
  return {
    name:'ApartmentImages',
    beforeRoot() {
      // Detach omitted branches before GLTFLoader creates their meshes or lights.
      if(removed?.length) {
        const omit=new Set(removed);
        const keep=index=>!omit.has(index);
        for(const scene of parser.json.scenes) scene.nodes=scene.nodes.filter(keep);
        for(const node of parser.json.nodes) if(node.children) node.children=node.children.filter(keep);
      }
      for(const index of originals??[]) {
        const node=parser.json.nodes[index];
        (node.extras??={}).sampleOnly=true;
      }
      const buffer=parser.extensions.KHR_binary_glTF?.body;
      if(buffer&&parser.cache) cacheAttributes(parser,buffer);
      const sources=[buffer];
      for(const [i,entry] of (parser.json.buffers??[]).entries()) {
        const id='apartment-images-'+i;
        if(entry.uri!==id+'.bin') continue;
        sources[i]=early?.buffers[i]??imageBuffer(prefix+id,entry.byteLength);
        parser.cache.add('buffer:'+i,sources[i]);
      }
      // Do not block geometry or other bitmaps on the last image block.
      preload(sources);
    },
  };

  function preload(sources) {
    if(!parser.textureLoader?.isImageBitmapLoader||!parser.sourceCache) {
      early?.images.forEach(bitmap=>bitmap.then(image=>image.close(),()=>{}));
      return;
    }
    const {images=[],bufferViews=[]}=parser.json;
    images.forEach(({bufferView,mimeType,extras},index)=>{
      const view=bufferViews[bufferView];
      const source=sources[view?.buffer];
      if(!source||view.extensions||!['image/jpeg','image/png'].includes(mimeType)) return;
      const bitmap=early?.images[index]??Promise.resolve(source).then(buffer=>{
        const bytes=new Uint8Array(buffer,view.byteOffset??0,view.byteLength);
        return decodeBitmap(bytes,mimeType,parser.textureLoader.options);
      });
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
