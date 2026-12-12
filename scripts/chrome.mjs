import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function withChrome(run) {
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

  try {
    await once(browser,'spawn');
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
    await send('Page.enable');
    return await run({send,evaluate});
  } finally {
    if(browser.exitCode===null) browser.kill();
    await exit;
    await rm(profile,{recursive:true,force:true,maxRetries:3});
  }
}
