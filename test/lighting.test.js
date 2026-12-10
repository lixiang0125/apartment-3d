import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderChunk } from 'three';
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
