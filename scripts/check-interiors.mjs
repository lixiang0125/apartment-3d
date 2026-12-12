// Offline design regression and full-page reference captures via Chrome's debugging pipe.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {withChrome} from './chrome.mjs';

const [file,out]=process.argv.slice(2);
if(!file||!out) throw Error('用法 node scripts/check-interiors.mjs 户型导览.html 截图目录');
await mkdir(out,{recursive:true});

const styles=['modern','french','italian','luxe'];
const room=id=>'#room-list [data-room="'+id+'"]';
const style=id=>'#style-list [data-style="'+id+'"]';
const ready='#scene[data-assets=ready][data-first-frame=ready]:not([aria-busy])';

await withChrome(async ({send,evaluate})=>{
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.viewerErrors=[];
    window.addEventListener('error',e=>viewerErrors.push(e.message));
    window.addEventListener('unhandledrejection',e=>viewerErrors.push(String(e.reason)));
    const error=console.error;
    console.error=(...args)=>{viewerErrors.push(args.join(' '));error(...args)};
  `});

  // Dispatch each sequence in one task, so a rapid test cannot accidentally
  // wait for the previous design to finish before selecting the next one.
  const click=(...selectors)=>evaluate(`
    for(const selector of ${JSON.stringify(selectors)}) {
      const button=document.querySelector(selector);
      if(!button) throw Error('Missing control '+selector);
      button.click();
    }
  `);

  async function settled(layout,design) {
    const result=await evaluate(`(async()=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const complete=()=>document.querySelector('${ready}')?.dataset.design==='${design}';
      const start=performance.now();
      while(!viewerErrors.length&&performance.now()-start<15000) {
        if(complete()) {
          await frame();await frame();
          if(complete()) break;
        } else await frame();
      }
      return {
        errors:viewerErrors,ready:complete(),design:document.querySelector('#scene')?.dataset.design,
        selected:document.querySelector('#style-list [aria-pressed=true]')?.dataset.style,
        view:document.querySelector('#scene')?.dataset.view,
        table:document.querySelector('#scene')?.dataset.table,
        room:document.querySelector('#room-list [aria-pressed=true]')?.dataset.room,
        shot:document.querySelector('#room-shots [aria-pressed=true]')?.dataset.shot
      };
    })()`);
    assert.deepEqual(result.errors,[]);
    assert.ok(result.ready,layout+' '+design+' did not settle '+JSON.stringify(result));
    assert.equal(result.design,design);
    assert.equal(result.selected,design);
    return result;
  }

  // Restrict the sample to rendered pixels, excluding the toolbar, miniature
  // plan and selection chips. Those alone must not make two poses distinct.
  async function sample() {
    const clip=await evaluate(`(()=>{
      const {x,y,width,height}=document.querySelector('#scene canvas').getBoundingClientRect();
      return {x:x+width*.17,y:y+height*.22,width:width*.66,height:height*.56,scale:.25};
    })()`);
    return (await send('Page.captureScreenshot',{format:'png',clip})).data;
  }
  // Export a live camera view with no controls, at exactly the on-screen
  // aspect and zoom. Do not crop away the kitchen or adjacent openings.
  async function camera(label) {
    const clip=await evaluate(`(()=>{
      const style=document.createElement('style');
      style.id='capture-controls';
      style.textContent='.viewer>*:not(.scene){visibility:hidden!important}.viewer{border-radius:0!important}.scene{outline:none!important}';
      document.head.append(style);
      const {x,y,width,height}=document.querySelector('#scene canvas').getBoundingClientRect();
      return {x,y,width,height,scale:1};
    })()`);
    try {
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:97,clip});
      await writeFile(join(out,label+'.jpg'),Buffer.from(data,'base64'));
    } finally {
      await evaluate("document.querySelector('#capture-controls').remove()");
    }
  }

  const planPaths=()=>evaluate(`Array.from(document.querySelectorAll('#mini-plan path'),p=>p.getAttribute('d'))`);

  for(const layout of ['original','compact']) {
    const url=pathToFileURL(file);
    const initial=layout==='original'?'modern':'french';
    url.searchParams.set('layout',layout);
    url.hash='style='+initial;
    await send('Page.navigate',{url:url.href});
    // Navigation can briefly leave the previous layout's document alive.
    for(let i=0;i<500;i++) {
      try {
        if(await evaluate(`location.href===${JSON.stringify(url.href)}&&!!document.querySelector('#room-list button')`)) break;
      } catch(error) {
        if(!/context|navigat/i.test(error.message)) throw error;
      }
      if(i===499) throw Error('Layout did not load '+layout);
      await sleep(30);
    }
    await settled(layout,initial);
    const primary=layout==='original';
    assert.equal(await evaluate(`!!document.querySelector('${room('primary')}')`),primary);
    await click(...['french','italian','modern','luxe'].map(style),room('living'));
    await settled(layout,'luxe');
    await sleep(200);
    assert.equal((await settled(layout,'luxe')).room,'living');

    for(const design of styles) {
      await click(style(design),room('living'));
      let count=0;
      async function capture(name,selector,{view='interior',space=name,shot,table}={}) {
        if(selector) await click(selector);
        const state=await settled(layout,design);
        const label=[layout,design,name].join('-');
        assert.equal(state.view,view,label);
        if(view==='interior') assert.equal(state.room,space,label);
        if(shot) assert.equal(state.shot,shot,label);
        if(table) assert.equal(state.table,table,label);
        const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:94});
        await writeFile(join(out,label+'.jpg'),Buffer.from(data,'base64'));
        count++;
        return state;
      }

      await capture('living');
      await capture('wall','#room-shots [data-shot=wall]',{space:'living',shot:'wall'});
      await capture('kitchen',room('kitchen'));
      const designed=design!=='modern';
      const dining=await capture('dining',room('dining'),{table:designed?'pulled':undefined});
      if(designed) {
        const sideboard='#room-shots [data-shot=sideboard]';
        if(primary) await camera(design+'-pulled');
        const pulledPaths=await planPaths();
        const pulled=await sample();
        await capture('original-position','button[data-table=nested]',{space:'dining',table:'nested'});
        assert.notEqual(await sample(),pulled,'the pulled-out tabletop must change the view');
        assert.notDeepEqual(await planPaths(),pulledPaths,'the table did not move on the plan');
        if(primary) await camera(design+'-nested');
        const nestedPaths=await planPaths();
        const panorama=dining.shot;
        assert.ok(panorama&&panorama!=='sideboard','expected a dining panorama');
        const samples=new Set([await sample()]);
        await capture('sideboard',sideboard,{space:'dining',shot:'sideboard',table:'nested'});
        samples.add(await sample());
        if(primary) await camera(design+'-cabinet');
        await capture('pulled-cabinet','button[data-table=pulled]',{space:'dining',shot:'sideboard',table:'pulled'});
        if(primary) await camera(design+'-pulled-cabinet');
        await capture('dining-long','button[data-table=long]',{space:'dining',shot:panorama,table:'long'});
        samples.add(await sample());
        assert.notDeepEqual(await planPaths(),nestedPaths,'miniature plan still shows the recessed cabinet');
        if(primary) await camera(design+'-long');
        await capture('sideboard-long',sideboard,{space:'dining',shot:'sideboard',table:'long'});
        samples.add(await sample());
        assert.equal(samples.size,4,layout+' '+design+' repeated a dining view');

        // Check the second layout in the full floor plan, then switch back
        // to the first layout before proceeding to the existing overview.
        if(primary) {
          await camera(design+'-west');
          await click('[data-mode=plan]');
          assert.equal((await settled(layout,design)).room,'dining');
          await camera(design+'-plan-long');
          await click('button[data-table=nested]');
          assert.equal((await settled(layout,design)).table,'nested');
          await camera(design+'-plan-nested');
          await click('button[data-table=pulled]');
          assert.equal((await settled(layout,design)).table,'pulled');
          await camera(design+'-plan-pulled');
          await click('button[data-table=long]','[data-mode=interior]');
          await settled(layout,design);
        }
        await click('#overview');
        await settled(layout,design);
        await capture('plan-long','[data-mode=plan]',{view:'plan',table:'long'});
        await click('[data-mode=interior]');
        await settled(layout,design);
        await click(room('dining'));
        assert.equal((await settled(layout,design)).table,'long');
        await click('button[data-table=nested]');
        const restored=await settled(layout,design);
        assert.equal(restored.table,'nested');
        assert.equal(restored.room,'dining');
        assert.equal(restored.shot,panorama);
        assert.deepEqual(await planPaths(),nestedPaths,'miniature plan did not restore the recessed cabinet');
        await click('button[data-table=pulled]');
        assert.equal((await settled(layout,design)).table,'pulled');
        assert.deepEqual(await planPaths(),pulledPaths);
      }
      if(primary) await capture('primary',room('primary'));
      await capture('study',room('study'));
      await capture('overview','#overview',{view:'orbit'});
      await capture('plan','[data-mode=plan]',{view:'plan',table:designed?'pulled':undefined});
      await click('[data-mode=interior]');
      await settled(layout,design);
      console.log(layout,design,count+' 个机位通过');
    }
  }
});
