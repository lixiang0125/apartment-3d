import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRuns } from '../scripts/check-viewer.mjs';

function run(boot,gap) {
  const sample={gpuMs:boot,maxCallbackMs:20,maxLongTaskMs:0};
  const drag={firstSubmitMs:20,maxGapMs:gap,maxCallbackMs:5,maxLongTaskMs:0,over20ms:Number(gap>20)};
  return [{renderer:'GPU',suite:'nav',boot:sample},{selector:'overview',enter:sample,drag}];
}
test('keep a repeated drag regression visible when loading is faster',()=>{
  const rows=compareRuns([33,33,16,33,33].map(gap=>[run(750,16),run(500,gap)]));
  assert.deepEqual(rows.filter(row=>row.status==='回退').map(row=>row.name),
    ['1 overview drag maxGapMs','1 overview drag over20ms']);
});
test('report an isolated spike separately and reject unlike performance runs',()=>{
  const rows=compareRuns([16,16,16,33,16].map(gap=>[run(700,16),run(702,gap)]));
  assert.equal(rows.find(row=>row.name.endsWith('maxGapMs')).status,'复核');
  assert.equal(rows.find(row=>row.name.endsWith('gpuMs')).status,'');
  const other=run(700,16);
  other[0].renderer='other';
  assert.throws(()=>compareRuns([[run(700,16),other]]),/GPU/);
  assert.throws(()=>compareRuns([[run(700,16),run(700,16).slice(0,1)]]),/场景/);
});
