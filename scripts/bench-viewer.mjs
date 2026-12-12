// Run against a standalone HTML, without adding instrumentation to the viewer.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const [file='户型导览.html',suite='nav']=process.argv.slice(2);
const rooms=['study','hall','entry','balcony','suite','primary','living','kitchen','dining','bed','bath'];
if(!['nav','motion',...rooms].includes(suite)) throw Error('Unknown suite or room '+suite);
const mac=process.platform==='darwin';
const chrome=process.env.CHROME_BIN??(mac?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const profile=await mkdtemp(join(tmpdir(),'apartment-bench-'));
const browser=spawn(chrome,[
  '--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
  '--enable-gpu','--hide-scrollbars','--user-data-dir='+profile,...(mac?['--use-angle=metal']:[]),
],{stdio:['ignore','ignore','ignore','pipe','pipe']});
const exit=new Promise(resolve=>browser.once('close',resolve));
let id=0,sessionId,buffer='';
const pending=new Map();
browser.stdio[4].setEncoding('utf8').on('data',data=>{
  const messages=(buffer+data).split('\0');
  buffer=messages.pop();
  for(const message of messages) {
    const reply=JSON.parse(message);
    pending.get(reply.id)?.(reply);
    pending.delete(reply.id);
  }
});
function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('CDP timeout '+method)),60000);
    pending.set(++id,({result,error})=>{
      clearTimeout(timer);
      if(error) reject(Error(error.message));
      else resolve(result);
    });
    browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
async function evaluate(expression) {
  const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(exceptionDetails) throw Error(exceptionDetails.exception?.description??exceptionDetails.text);
  return result.value;
}

function installProbe() {
  const scene=()=>document.querySelector('#scene');
  const raf=window.requestAnimationFrame.bind(window);
  const now=()=>performance.now();
  const round=x=>Math.round(x*10)/10;
  const frames=[];
  let drew=false, peak=0, firstSubmit, inputStart;
  // WebGL readiness polling runs in timers too. Record long tasks independently
  // of frame callbacks so moving work between the two cannot hide a stall.
  const longTasks=[];
  const observer=new PerformanceObserver(list=>longTasks.push(...list.getEntries()));
  observer.observe({type:'longtask'});
  function maxLongTask(start,end) {
    longTasks.push(...observer.takeRecords());
    return Math.max(0,...longTasks.filter(task=>task.startTime>=start&&task.startTime<end)
      .map(task=>task.duration));
  }
  const proto=WebGL2RenderingContext.prototype;
  for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
    const draw=proto[name];
    proto[name]=function(...args){ drew=true; return draw.apply(this,args); };
  }
  window.requestAnimationFrame=callback=>raf(time=>{
    const start=now();
    drew=false;
    callback(time);
    peak=Math.max(peak,now()-start);
    if(drew) {
      frames.push(time);
      firstSubmit??=now();
    }
  });
  function reset() {
    frames.length=0;
    peak=0;
    firstSubmit=undefined;
    inputStart=now();
  }
  async function complete() {
    const gl=scene().querySelector('canvas').getContext('webgl2');
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(!fence) throw Error('Missing GPU fence');
    gl.flush();
    try {
      while(true) {
        const status=gl.clientWaitSync(fence,0,0);
        if(status===gl.WAIT_FAILED) throw Error('GPU wait failed');
        if(status!==gl.TIMEOUT_EXPIRED) return;
        await new Promise(resolve=>setTimeout(resolve,4));
      }
    } finally { gl.deleteSync(fence); }
  }
  async function view(selector) {
    if(selector) reset();
    const start=selector?now():0;
    if(selector) document.querySelector(selector).click();
    while(!scene()?.dataset.firstFrame||scene().hasAttribute('aria-busy')) {
      if(now()-start>45000) throw Error('Timed out waiting for the viewer');
      if(scene()?.dataset.assets==='fallback') throw Error('Missing model');
      await new Promise(resolve=>setTimeout(resolve,4));
    }
    await complete();
    const end=now();
    const result={gpuMs:round(end-start),maxCallbackMs:round(peak)};
    await new Promise(resolve=>raf(()=>raf(resolve)));
    return {...result,maxLongTaskMs:maxLongTask(start,end)};
  }
  document.addEventListener('pointerdown',e=>{window.pointerId=e.pointerId;},true);
  async function drag(x,y,duration) {
    let start;
    while(true) {
      const t=await new Promise(raf);
      if(start===undefined) {
        start=t;
        reset();
      }
      const dt=t-start;
      if(dt>=duration) break;
      scene().dispatchEvent(new PointerEvent('pointermove',{pointerId:window.pointerId,
        clientX:x+54*Math.sin(.2+dt*.003),clientY:y+16*Math.sin(dt*.004),buttons:1,bubbles:true,pointerType:'mouse'}));
    }
  }
  async function report() {
    const times=frames.slice(), cpu=peak, end=now();
    await complete();
    if(times.length<2) throw Error('No sustained 3D frames');
    const gaps=times.slice(1).map((t,i)=>t-times[i]);
    return {frames:times.length,firstSubmitMs:round(firstSubmit-inputStart),
      maxLongTaskMs:maxLongTask(inputStart,end),maxGapMs:round(Math.max(...gaps)),maxCallbackMs:round(cpu),
      over20ms:gaps.filter(gap=>gap>20).length};
  }
  window.bench={view,drag,report,reset};
  window.boot=view();
}

try {
  await once(browser,'spawn');
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:2,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+installProbe+')()'});
  await send('Page.navigate',{url:pathToFileURL(file).href});
  const boot=await evaluate('window.boot');
  if(!boot) throw Error('Missing viewer page');
  const renderer=await evaluate(`(()=>{const gl=document.querySelector('canvas').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);})()`);
  console.log(JSON.stringify({file,suite,renderer,boot}));
  const [x,y]=await evaluate(`(()=>{const r=document.querySelector('canvas').getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];})()`);
  async function drag(duration) {
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
    await evaluate('bench.drag('+[x,y,duration].join(',')+')');
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+30,y:y+6,button:'left',buttons:0,clickCount:1});
    return evaluate('bench.report()');
  }
  const view=selector=>evaluate('bench.view('+JSON.stringify(selector)+')');
  if(rooms.includes(suite)) {
    console.log(JSON.stringify({room:suite,enter:await view('#room-list [data-room='+suite+']')}));
  } else if(suite==='motion') {
    for(const room of rooms) {
      const selector='#room-list [data-room='+room+']';
      const enter=await view(selector);
      const turn=await drag(1600);
      await view(selector);
      await evaluate("document.querySelector('#scene').focus();bench.reset()");
      for(const key of ['w','s']) {
        const code='Key'+key.toUpperCase();
        await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});
        await sleep(770);
        await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});
      }
      console.log(JSON.stringify({room,enter,drag:turn,walk:await evaluate('bench.report()')}));
    }
  } else {
    for(const selector of ['#overview','[data-mode=interior]','[data-mode=plan]','[data-mode=orbit]',
      '[data-mode=interior]','[data-room=primary]','#overview','[data-mode=interior]',
      '[data-room=study]','[data-mode=orbit]','[data-mode=interior]']) {
      const enter=await view(selector);
      const turn=selector==='[data-mode=plan]'?await sleep(500):await drag(500);
      console.log(JSON.stringify({selector,enter,drag:turn}));
      await sleep(200);
    }
  }
} finally {
  if(browser.exitCode===null) browser.kill();
  await exit;
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}
