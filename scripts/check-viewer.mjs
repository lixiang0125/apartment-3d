// Run sequentially on one GPU. Keep the raw timings for every paired run,
// including spikes that don't reproduce often enough to trigger the gate.
import { execFileSync } from 'node:child_process';
import { accessSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  return (sorted[mid]+sorted[sorted.length-1-mid])/2;
};

export function compareRuns(pairs) {
  if(!pairs.length) throw Error('缺少基线或候选数据');
  const metrics=new Map();
  for(const [base,candidate] of pairs) {
    if(base.length!==candidate.length||base[0].renderer!==candidate[0].renderer||
      base[0].suite!==candidate[0].suite) throw Error('测试场景或 GPU 不一致');
    for(const [i,a] of base.entries()) {
      const b=candidate[i];
      if(a.room!==b.room||a.selector!==b.selector) throw Error('场景顺序不同');
      const scene=i+' '+(a.room??a.selector??'冷启动');
      for(const stage of ['boot','enter','drag','walk']) {
        if(!a[stage]&&!b[stage]) continue;
        const fields=stage==='drag'||stage==='walk'
          ? ['firstSubmitMs','maxGapMs','over20ms','maxCallbackMs','maxLongTaskMs']
          : ['gpuMs','maxCallbackMs','maxLongTaskMs'];
        for(const field of fields) {
          const key=[scene,stage,field].join(' ');
          const x=a[stage]?.[field],y=b[stage]?.[field];
          if(!Number.isFinite(x)||!Number.isFinite(y)) throw Error('缺少指标 '+key);
          if(!metrics.has(key)) metrics.set(key,{before:[],after:[]});
          const {before,after}=metrics.get(key);
          before.push(x);
          after.push(y);
        }
      }
    }
  }
  return [...metrics].map(([name,{before,after}])=>{
    if(before.length!==pairs.length) throw Error('缺少场景 '+name);
    // The GPU fence is polled every 4 ms. Report smaller differences too,
    // but flag reproducible slowdowns separately from single-run outliers.
    const tolerance=name.endsWith('gpuMs')?4:name.endsWith('over20ms')?0:1;
    const worse=after.filter((ms,i)=>ms-before[i]>tolerance).length;
    const status=pairs.length>=5&&worse>=Math.ceil(.8*pairs.length)?'回退':
      median(after)-median(before)>tolerance||Math.max(...after)-Math.max(...before)>tolerance?'复核':'';
    const stats=v=>median(v).toFixed(1)+' ['+Math.min(...v)+', '+Math.max(...v)+']';
    return {name,before:stats(before),after:stats(after),status};
  });
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const files=process.argv.slice(2);
  if(files.length!==2) throw Error('用法 node scripts/check-viewer.mjs 基线.html 候选.html');
  files.forEach(path=>accessSync(path));
  const out=mkdtempSync(join(tmpdir(),'viewer-check-'));
  console.log('逐轮原始记录',out);
  const bench=fileURLToPath(new URL('bench-viewer.mjs',import.meta.url));
  for(const route of ['suite','nav','motion']) {
    const pairs=[];
    for(let i=0;i<5;i++) {
      const pair=[];
      for(const index of i%2?[1,0]:[0,1]) {
        const data=execFileSync(process.execPath,[bench,files[index],route],{encoding:'utf8'});
        const name=[route,i+1,index?'candidate':'base'].join('-');
        writeFileSync(join(out,name+'.jsonl'),data);
        pair[index]=data.trim().split('\n').map(line=>JSON.parse(line));
        if(pair[index].length!==(route==='suite'?2:12)) throw Error('路径不完整 '+name);
        console.log(name,'首帧',pair[index][0].boot.gpuMs);
      }
      pairs.push(pair);
    }
    const rows=compareRuns(pairs);
    console.log(route,'中位数 [最小, 最大]');
    console.table(rows.filter(row=>row.status||row.name.endsWith('gpuMs')));
    if(rows.some(row=>row.status==='回退')) process.exitCode=1;
  }
}
