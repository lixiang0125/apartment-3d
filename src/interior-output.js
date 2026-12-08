import { Vector2 } from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createInteriorOutput(occlusion, intensity) {
  const pass=new OutputPass();
  pass.renderToScreen=true;
  const {uniforms,material}=pass;
  uniforms.occlusion={value:occlusion};
  uniforms.occlusionIntensity={value:intensity};
  uniforms.sourceTexel={value:new Vector2()};
  uniforms.recoverEdges={value:false};
  // Composite contact shadows in the final tone-mapping pass. When the input
  // is smaller than the display, limit edge contrast to the sampled range.
  material.fragmentShader=material.fragmentShader
    .replace('uniform sampler2D tDiffuse;',`
      uniform sampler2D tDiffuse;
      uniform sampler2D occlusion;
      uniform float occlusionIntensity;
      uniform vec2 sourceTexel;
      uniform bool recoverEdges;
    `)
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );',`
      gl_FragColor = texture2D(tDiffuse, vUv);
      if (recoverEdges) {
        vec3 center = gl_FragColor.rgb;
        vec3 left = texture2D(tDiffuse, vUv - vec2(sourceTexel.x, 0.0)).rgb;
        vec3 right = texture2D(tDiffuse, vUv + vec2(sourceTexel.x, 0.0)).rgb;
        vec3 top = texture2D(tDiffuse, vUv + vec2(0.0, sourceTexel.y)).rgb;
        vec3 bottom = texture2D(tDiffuse, vUv - vec2(0.0, sourceTexel.y)).rgb;
        vec3 low = min(center, min(min(left, right), min(top, bottom)));
        vec3 high = max(center, max(max(left, right), max(top, bottom)));
        vec3 average = (left + right + top + bottom) * 0.25;
        gl_FragColor.rgb = clamp(center + (center - average) * 0.26, low, high);
      }
      gl_FragColor.rgb *= mix(vec3(1.0), texture2D(occlusion, vUv).rgb, occlusionIntensity);
    `);
  return pass;
}
