// Rebuild after changing the room light or Three version:
// CHROME_BIN=/path/to/chrome node scripts/bake-room-probe.mjs
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const chrome=process.env.CHROME_BIN ??
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const dir=await mkdtemp(join(tmpdir(),'apartment-probe-'));
try {
  await build({
    stdin:{resolveDir:process.cwd(),contents:`
      import * as T from 'three';
      import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
      const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
      const scene=new RoomEnvironment(), generator=new T.PMREMGenerator(renderer);
      const target=generator.fromScene(scene,.04);
      if(target.width!==768||target.height!==1024) throw Error('Unexpected PMREM dimensions');
      const pixels=new Uint16Array(target.width*target.height*4);
      renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
      if(!pixels.some(value=>value>20000&&value<32000)) throw Error('PMREM readback failed');
      const bytes=new Uint8Array(pixels.buffer), blocks=[];
      for(let i=0;i<bytes.length;i+=16383)
        blocks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+16383))));
      document.body.textContent=blocks.join('');
    `},
    bundle:true,minify:true,outfile:join(dir,'bake.js'),
  });
  const page=join(dir,'index.html');
  await writeFile(page,'<!doctype html><meta charset="utf-8"><body><script src="./bake.js"></script></body>');
  const dump=execFileSync(chrome,[
    '--headless=new','--no-first-run','--no-default-browser-check','--enable-gpu','--ignore-gpu-blocklist',
    ...(process.platform==='darwin'?['--use-angle=metal']:[]),'--dump-dom',
    '--user-data-dir='+join(dir,'profile'),pathToFileURL(page).href,
  ],{encoding:'utf8',maxBuffer:12*1024*1024,timeout:90000,stdio:['ignore','pipe','pipe']});
  const encoded=dump.match(/<body>([A-Za-z0-9+/=]+)<\/body>/)?.[1];
  const pixels=encoded&&Buffer.from(encoded,'base64');
  if(pixels?.length!==768*1024*8) throw Error('Missing room probe pixels');
  await writeFile('src/media/room-environment.rgba16f.gz',gzipSync(pixels,{level:9}));
} finally {
  await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
