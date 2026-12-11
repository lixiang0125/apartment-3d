import { ShaderChunk } from 'three';

const oldPhysical=ShaderChunk.lights_physical_pars_fragment;
const oldLights=ShaderChunk.lights_fragment_begin;
const directIrradiance='vec3 irradiance = dotNL * directLight.color;';
const diffuse='reflectedLight.directDiffuse += lightColor * material.diffuseContribution * formFactor;';
const areaBegin='#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )';
const areaCall='RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

// Same LTC fit, normals, Fresnel factors and accumulation order as Three.
// The material/frame-of-reference terms do not depend on the individual light.
// Keep them outside the loop so the driver does not have to compile (or run)
// the same lookup and matrix construction for every rectangle.
const areaFunction=`
// The diffuse LTC transform is orthonormal. Its handedness flips each cross
// product; only the projected z and length of the final vector are used.
float apartmentDiffuseLtc(const in vec3 P, const in vec3 N, const in vec3 corners[4]) {
  vec3 a = normalize(corners[0] - P);
  vec3 b = normalize(corners[1] - P);
  vec3 c = normalize(corners[2] - P);
  vec3 d = normalize(corners[3] - P);
  vec3 f = LTC_EdgeVectorFormFactor(a, b);
  f += LTC_EdgeVectorFormFactor(b, c);
  f += LTC_EdgeVectorFormFactor(c, d);
  f += LTC_EdgeVectorFormFactor(d, a);
  float l = length(f);
  return max((l * l - dot(N, f)) / (l + 1.0), 0.0);
}

struct ApartmentLtc {
  mat3 specularBasis;
  vec3 fresnel;
  #ifdef USE_CLEARCOAT
    mat3 coatBasis;
    vec3 coatFresnel;
  #endif
};

mat3 apartmentBasis(const in vec3 N, const in vec3 V) {
  vec3 T1 = normalize(V - N * dot(V, N));
  vec3 T2 = -cross(N, T1);
  return transpose(mat3(T1, T2, N));
}

ApartmentLtc apartmentPrepareLtc(const in vec3 N, const in vec3 V, const in vec3 Ncc, const in PhysicalMaterial material) {
  ApartmentLtc ltc;
  vec2 uv = LTC_Uv(N, V, material.roughness);
  vec4 t1 = texture2D(ltc_1, uv);
  vec4 t2 = texture2D(ltc_2, uv);
  mat3 basis = apartmentBasis(N, V);
  ltc.specularBasis = mat3(vec3(t1.x, 0, t1.y), vec3(0, 1, 0), vec3(t1.z, 0, t1.w)) * basis;
  ltc.fresnel = material.specularColorBlended * t2.x + (material.specularF90 - material.specularColorBlended) * t2.y;
  #ifdef USE_CLEARCOAT
    vec2 uvClearcoat = LTC_Uv(Ncc, V, material.clearcoatRoughness);
    vec4 t1Clearcoat = texture2D(ltc_1, uvClearcoat);
    vec4 t2Clearcoat = texture2D(ltc_2, uvClearcoat);
    ltc.coatBasis = mat3(vec3(t1Clearcoat.x, 0, t1Clearcoat.y), vec3(0, 1, 0), vec3(t1Clearcoat.z, 0, t1Clearcoat.w)) * apartmentBasis(Ncc, V);
    ltc.coatFresnel = material.clearcoatF0 * t2Clearcoat.x + (material.clearcoatF90 - material.clearcoatF0) * t2Clearcoat.y;
  #endif
  return ltc;
}

void apartmentRectArea(const in RectAreaLight rectAreaLight, const in vec3 position,
    const in vec3 normal, const in vec3 viewDir, const in PhysicalMaterial material,
    const in ApartmentLtc ltc, inout ReflectedLight reflectedLight) {
  vec3 lightPos = rectAreaLight.position;
  vec3 halfWidth = rectAreaLight.halfWidth;
  vec3 halfHeight = rectAreaLight.halfHeight;
  vec3 lightColor = rectAreaLight.color;
  vec3 rectCoords[4];
  rectCoords[0] = lightPos + halfWidth - halfHeight;
  rectCoords[1] = lightPos - halfWidth - halfHeight;
  rectCoords[2] = lightPos - halfWidth + halfHeight;
  rectCoords[3] = lightPos + halfWidth + halfHeight;
  if (dot(cross(rectCoords[1] - rectCoords[0], rectCoords[3] - rectCoords[0]),
    position - rectCoords[0]) < 0.0) return;

  reflectedLight.directSpecular += lightColor * ltc.fresnel * LTC_Evaluate(position, ltc.specularBasis, rectCoords);
  vec3 formFactor = vec3(apartmentDiffuseLtc(position, normal, rectCoords));
  ${diffuse}
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect += lightColor * ltc.coatFresnel * LTC_Evaluate(position, ltc.coatBasis, rectCoords);
  #endif
}
`;

function patchPhysical(chunk) {
  const evaluate=chunk.indexOf('vec3 LTC_Evaluate(');
  const corners=chunk.indexOf('vec3 coords[ 4 ];',evaluate);
  const area=chunk.indexOf('void RE_Direct_RectArea_Physical(',corners);
  const outerEnd=chunk.indexOf('\n#endif',area);
  if(Math.min(evaluate,corners,area,outerEnd)<0||!chunk.includes(directIrradiance)) {
    throw new Error('Three.js LTC source changed; check the apartment shader');
  }
  return (chunk.slice(0,evaluate)+
    'vec3 LTC_Evaluate(const in vec3 P, const in mat3 mat, const in vec3 rectCoords[4]) {\n\t'+
    chunk.slice(corners,area)+areaFunction+chunk.slice(outerEnd))
    .replace(directIrradiance,`
      if (all(equal(directLight.color, vec3(0.0)))) return;
      #ifdef USE_CLEARCOAT
        if (dotNL == 0.0 && dot(geometryClearcoatNormal, directLight.direction) <= 0.0) return;
      #else
        if (dotNL == 0.0) return;
      #endif
      ${directIrradiance}
    `);
}

function patchLightLoop(chunk) {
  const area=chunk.indexOf(areaBegin);
  const end=chunk.indexOf('\n#endif',area);
  if(area<0||end<0||!chunk.slice(area,end).includes(areaCall)) {
    throw new Error('Three.js rectangle light loop changed');
  }
  const original=chunk.slice(area+areaBegin.length,end);
  const loop=original.replace('RectAreaLight rectAreaLight;',`RectAreaLight rectAreaLight;
    ApartmentLtc apartmentLtc = apartmentPrepareLtc(geometryNormal, geometryViewDir, geometryClearcoatNormal, material);`)
    .replaceAll(/#pragma unroll_loop_(?:start|end)/g,'')
    .replace(areaCall,'apartmentRectArea(rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, material, apartmentLtc, reflectedLight);');
  return chunk.slice(0,area)+areaBegin+'\n#if defined( STANDARD )'+loop+'\n#else\n'+original+
    '\n#endif'+chunk.slice(end);
}

const physicalLighting=patchPhysical(oldPhysical);

export function installLighting() {
  ShaderChunk.lights_physical_pars_fragment=physicalLighting;
  ShaderChunk.lights_fragment_begin=patchLightLoop(oldLights);
}

export function addAreaLightSheen(shader) {
  // Preserve the original fabric sheen samples and their energy compensation.
  const lighting=physicalLighting.replace(diffuse,`
    float diffuseEnergy = 1.0;
    #ifdef USE_SHEEN
      vec3 toLight = lightPos - position;
      vec3 fromCenter = normalize( toLight );
      vec3 fromLeft = normalize( toLight - 0.67 * halfWidth );
      vec3 fromRight = normalize( toLight + 0.67 * halfWidth );
      vec3 sheen = 0.5 * BRDF_Sheen( fromCenter, viewDir, normal, material.sheenColor, material.sheenRoughness )
                 + 0.25 * BRDF_Sheen( fromLeft, viewDir, normal, material.sheenColor, material.sheenRoughness )
                 + 0.25 * BRDF_Sheen( fromRight, viewDir, normal, material.sheenColor, material.sheenRoughness );
      sheenSpecularDirect += PI * lightColor * formFactor * sheen;
      diffuseEnergy -= max3( material.sheenColor ) * max(
        IBLSheenBRDF( normal, viewDir, material.sheenRoughness ),
        IBLSheenBRDF( normal, fromCenter, material.sheenRoughness )
      );
    #endif
    reflectedLight.directDiffuse += lightColor * material.diffuseContribution * formFactor * diffuseEnergy;
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',lighting);
}
