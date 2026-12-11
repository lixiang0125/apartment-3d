import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderChunk, Vector3 } from 'three';
import { addAreaLightSheen, installLighting } from '../src/lighting.js';

test('prepare one LTC view basis, then visit every rectangle in lighting order',()=>{
  installLighting();
  const loop=ShaderChunk.lights_fragment_begin;
  const start=loop.indexOf('ApartmentLtc apartmentLtc = apartmentPrepareLtc');
  const end=loop.indexOf('#else',start);
  const area=loop.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(area,/apartmentPrepareLtc[\s\S]*for \( int i = 0; i < NUM_RECT_AREA_LIGHTS; i \+\+ \)/);
  assert.match(area,/rectAreaLights\[ i \][\s\S]*apartmentRectArea\(/);
  assert.doesNotMatch(area,/#pragma unroll/);
});

test('retain the clearcoat and fabric sheen contributions',()=>{
  const shader={fragmentShader:'#include <lights_physical_pars_fragment>'};
  addAreaLightSheen(shader);
  assert.match(shader.fragmentShader,/ltc\.coatFresnel \* LTC_Evaluate/);
  assert.match(shader.fragmentShader,/0\.5 \* BRDF_Sheen[\s\S]*0\.25 \* BRDF_Sheen[\s\S]*0\.25 \* BRDF_Sheen/);
  assert.match(shader.fragmentShader,/directDiffuse \+= lightColor \* material\.diffuseContribution \* formFactor \* diffuseEnergy/);
});

test('evaluate the diffuse rectangle in view space with the same horizon clipping',()=>{
  const shader={fragmentShader:'#include <lights_physical_pars_fragment>'};
  addAreaLightSheen(shader);
  assert.match(shader.fragmentShader,/vec3\(apartmentDiffuseLtc\(position, normal, rectCoords\)\)/);
  assert.match(shader.fragmentShader,/max\(\(l \* l - dot\(N, f\)\) \/ \(l \+ 1\.0\), 0\.0\)/);

  function edge(a,b) {
    const x=a.dot(b), y=Math.abs(x);
    const q=(.8543985+(.4965155+.0145206*y)*y)/(3.417594+(4.1616724+y)*y);
    return a.clone().cross(b).multiplyScalar(x>0?q:.5/Math.sqrt(Math.max(1-x*x,1e-7))-q);
  }
  function factor(corners) {
    return corners.reduce((sum,a,i)=>sum.add(edge(a,corners[(i+1)%4])),new Vector3());
  }
  function clipped(length,z) {
    return Math.max((length*length+z)/(length+1),0);
  }
  const corners=[[-.7,-.3,0],[-.7,.3,0],[.7,.3,0],[.7,-.3,0]];
  let nonzero=0, clippedOut=0;
  for(let i=0;i<96;i++) {
    const t=i*.21;
    const position=new Vector3(.62+.77*Math.sin(t),-.3+.31*Math.cos(t),.91+.67*Math.cos(t));
    const normal=new Vector3(Math.cos(3*t),.44+Math.sin(t),Math.sin(3*t)).normalize();
    const view=position.clone().negate().normalize();
    const right=view.clone().addScaledVector(normal,-view.dot(normal)).normalize();
    const up=normal.clone().cross(right).negate();
    const rays=corners.map(c=>new Vector3(...c).sub(position));
    const original=factor(rays.map(r=>new Vector3(r.dot(right),r.dot(up),r.dot(normal)).normalize()));
    const direct=factor(rays.map(r=>r.normalize()));
    const expected=clipped(original.length(),original.z);
    const optimized=clipped(direct.length(),-normal.dot(direct));
    if(expected>0) nonzero++;
    else clippedOut++;
    assert.ok(Math.abs(expected-optimized)<1e-12);
  }
  assert.ok(nonzero>0&&clippedOut>0);
});
