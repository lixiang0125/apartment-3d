import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPlan } from '../src/mini-plan.js';
import original from '../src/plans/original.js';
import compact from '../src/plans/compact.js';

test('the dining symbol follows the selected table even in whole-home view', t => {
  const previous=globalThis.document;
  t.after(()=>{ if(previous) globalThis.document=previous; else delete globalThis.document; });
  const paths=[];
  globalThis.document={createElementNS(_,type) {
    const node={
      append(){}, classList:{add(){},remove(){}},
      setAttribute(key,value){ this[key]=value; },
      removeAttribute(key){ delete this[key]; },
    };
    if(type==='path') paths.push(node);
    return node;
  }};
  for(const layout of [original, compact]) {
    paths.length=0;
    const select=drawPlan({append(){}},layout);
    const initial=paths.map(p=>p.d);
    const furniture=()=>paths.map(p=>p.d).join(' ');
    assert.match(furniture(),/M235 315Q235 294/);
    select('dining','nested');
    assert.match(furniture(),/M321\.5 278H366\.5V427H321\.5Z/);
    assert.match(furniture(),/M189 331\.4H350V409\.4H189Z/);
    assert.doesNotMatch(furniture(),/M235 315Q235 294/);
    select('dining','pulled');
    assert.match(furniture(),/M177 339\.4H338V417\.4H177Z/);
    select(null,'long');
    assert.match(furniture(),/M46 275\.5H91V430\.5H46Z/);
    assert.match(furniture(),/M319\.7 296H364V427\.8H319\.7/);
    assert.doesNotMatch(furniture(),/M321\.5 278H366\.5V427H321\.5Z/);
    select('living');
    assert.deepEqual(paths.map(p=>p.d),initial);
  }
});
