// Exercise the same offline file a recipient opens. No dev server or browser package.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdir,writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { withChrome } from './chrome.mjs';
import { layouts } from '../src/plan.js';

const [file='户型导览.html',out]=process.argv.slice(2);
if(out) await mkdir(out,{recursive:true});
await withChrome(async({send,evaluate})=>{
  const resize=(width,height)=>send('Emulation.setDeviceMetricsOverride',
    {width,height,deviceScaleFactor:1,mobile:false});
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  async function wait(condition) {
    for(let i=0;i<400;i++) {
      try { if(await evaluate(condition)) return; }
      catch(error) { if(!/context|navigat/i.test(error.message)) throw error; }
      await sleep(30);
    }
    throw Error('Timed out: '+condition);
  }
  async function ready() {
    await wait("document.querySelector('#scene')?.dataset.firstFrame==='ready'&&!document.querySelector('#scene').hasAttribute('aria-busy')");
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
    assert.deepEqual(await evaluate('window.viewerErrors'),[]);
  }
  async function capture(name) {
    if(!out) return;
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:94});
    await writeFile(out+'/'+name+'.jpg',Buffer.from(data,'base64'));
  }
  async function sample() {
    // Compare only the center of the actual viewport, away from UI highlights.
    const clip=await evaluate(`(()=>{
      const {x,y,width,height}=document.querySelector('#scene canvas').getBoundingClientRect();
      return {x:x+40,y:y+100,width:width-80,height:height-200,scale:.25};
    })()`);
    return (await send('Page.captureScreenshot',{format:'png',clip})).data;
  }
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.viewerErrors=[];
    window.addEventListener('error',e=>viewerErrors.push(e.message));
    window.addEventListener('unhandledrejection',e=>viewerErrors.push(String(e.reason)));
    console.error=(...args)=>viewerErrors.push(args.join(' '));
  `});
  await resize(1440,900);
  await send('Page.navigate',{url:pathToFileURL(file).href});
  let selected=layouts[0].styles[0];
  for(const [i,plan] of [...layouts,layouts[0]].entries()) {
    if(i) {
      await click('#layout-trigger');
      if(i===1) await capture('layouts');
      await click('[data-layout="'+plan.id+'"]');
    }
    await wait("document.querySelector('#title')?.textContent==="+JSON.stringify(plan.title));
    await ready();
    if(!plan.styles.includes(selected)) selected=plan.styles[0];
    const current=()=>evaluate("document.querySelector('#style-list [aria-pressed=true]').dataset.style");
    assert.equal(await current(),selected);
    if(i===layouts.length) break;
    const roomIds=plan.rooms.map(room=>room.id);
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#room-list button'),b=>b.dataset.room)"),roomIds);
    assert.equal(await evaluate("document.querySelector('#reference').hidden"),!plan.referenceSet);
    assert.equal(await evaluate("document.querySelector('#compare-button').hidden"),!plan.referenceSet);
    await evaluate('window.originalCanvas=document.querySelector("#scene canvas");true');
    const samples=new Set();
    for(const style of plan.styles) {
      await click('[data-style="'+style+'"]');
      await ready();
      assert.equal(await current(),style);
      assert.equal(await evaluate('window.originalCanvas===document.querySelector("#scene canvas")'),true);
      samples.add(await sample());
      await capture(plan.id+'-'+style);
      selected=style;
    }
    assert.equal(samples.size,plan.styles.length,plan.id+' renders identical styles');
    // Exercise a non-preset view, including changes while a cached frame exists.
    const canvas=await evaluate(`(()=>{
      const {x,y,width,height}=document.querySelector('#scene canvas').getBoundingClientRect();
      return {x:x+width/2,y:y+height/2};
    })()`);
    await send('Input.dispatchMouseEvent',{...canvas,type:'mousePressed',button:'left',buttons:1,clickCount:1});
    await send('Input.dispatchMouseEvent',{...canvas,type:'mouseMoved',x:canvas.x+84,buttons:1});
    await send('Input.dispatchMouseEvent',{...canvas,type:'mouseReleased',x:canvas.x+84,button:'left',clickCount:1});
    await sleep(400);
    const turned=await sample();
    assert.ok(!samples.has(turned),'drag failed to change the view');
    if(plan.styles.length>1) {
      await click('[data-style="'+plan.styles[0]+'"]');
      await ready();
      const changed=await sample();
      assert.ok(turned!==changed&&!samples.has(changed),'style did not preserve the non-preset view');
      await click('[data-style="'+selected+'"]');
      await ready();
    }
    await click('#overview');
    await ready();
    await capture(plan.id+'-orbit');
    await click('[data-mode=plan]');
    await ready();
    await capture(plan.id+'-plan');
    await click('#measure');
    assert.equal(await evaluate("document.querySelector('#scene').dataset.measuring"),'true');
    await ready();
    for(const dx of [-35,20]) for(const type of ['mousePressed','mouseReleased']) {
      await send('Input.dispatchMouseEvent',{...canvas,x:canvas.x+dx,type,button:'left',clickCount:1});
    }
    const measureReadout=()=>evaluate("document.querySelector('#measure-readout').textContent");
    const distance=await measureReadout();
    assert.match(distance,/水平距离/);
    if(plan.styles.length>1) {
      await click('[data-style="'+plan.styles[0]+'"]');await ready();
      assert.equal(await measureReadout(),distance);
      assert.equal(await evaluate("document.querySelector('#scene').dataset.measuring"),'true');
      await click('[data-style="'+selected+'"]');await ready();
    }
    await click('#measure');
    await click('[data-mode=interior]');
    await ready();
    for(const {id} of plan.rooms) {
      await evaluate("document.querySelector('#mini-plan [data-room="+id+"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
      await ready();
      assert.equal(await evaluate("document.querySelector('#room-list [aria-pressed=true]').dataset.room"),id);
      assert.equal(await evaluate("document.querySelector('#mini-plan .is-active').dataset.room"),id);
    }
    for(const id of ['furniture','cabinetry','structure','labels-toggle']) {
      const pressed=()=>evaluate("document.getElementById('"+id+"').ariaPressed");
      const before=await pressed();
      await click('#'+id);await ready();
      assert.notEqual(await pressed(),before);
      if(id==='furniture'&&plan.styles.length>1) {
        await click('[data-style="'+plan.styles[0]+'"]');await ready();
        assert.notEqual(await pressed(),before);
        await click('[data-style="'+selected+'"]');await ready();
      }
      await click('#'+id);await ready();
      assert.equal(await pressed(),before);
    }
    await click('#room-list [data-room="'+plan.defaultRoom+'"]');
    await ready();
    await click('#help');await click('#help-dialog button');
    await click('#room-info');
    const hasShot=await evaluate("!document.querySelector('#reference-frame').hidden");
    if(hasShot) await wait("document.querySelector('#reference-image').naturalWidth>0");
    await click('#room-dialog .close-button');
    if(plan.referenceSet) {
      await click('#reference');
      for(const key of ['plan','video','extra']) {
        await click('#'+key+'-tab');
        await wait("Array.from(document.querySelectorAll('#source-"+key+" img')).every(img=>img.complete&&img.naturalWidth)");
      }
      await click('#source-close');
    }
    if(hasShot) {
      await click('#compare-button'); await ready();
      await wait("document.querySelector('#compare-image').naturalWidth>0");
      await capture(plan.id+'-compare');
      await click('#compare-button'); await ready();
    }
    console.log(plan.title,plan.styles.length+' 种风格',roomIds.length+' 个空间通过');
  }
  await click('[data-style="'+layouts[0].styles[0]+'"]');await ready();
  for(const [w,h] of [[1280,800],[820,900],[390,844],[320,640]]) {
    await resize(w,h);await sleep(260);
    await ready();
    assert.equal(await evaluate('document.documentElement.scrollWidth'),w);
    assert.ok(await evaluate(`(()=>{
      const title=document.querySelector('#title');
      return title.offsetHeight < 1.8*parseFloat(getComputedStyle(title).fontSize);
    })()`),'default layout title wraps at '+w+'px');
    await capture('width-'+w);
  }
  console.log('往返切换与窄屏布局通过');
});
