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
