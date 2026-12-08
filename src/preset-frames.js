import { FramebufferTexture, RawShaderMaterial } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputShader } from 'three/addons/shaders/OutputShader.js';

const byteBudget=96*1024*1024;

export function createPresetFrames(renderer) {
  const frames=new Map();
  const material=new RawShaderMaterial({
    uniforms:{frame:{value:null}},
    vertexShader:OutputShader.vertexShader,
    fragmentShader:`
      precision highp float;
      uniform sampler2D frame;
      varying vec2 vUv;
      void main() { gl_FragColor = texture2D(frame, vUv); }
    `,
    depthTest:false,
    depthWrite:false,
  });
  const quad=new FullScreenQuad(material);
  let bytes=0;

  function remove(key, texture) {
    texture.dispose();
    bytes-=texture.image.width*texture.image.height*4;
    frames.delete(key);
  }

  return {
    has(key) {
      return frames.has(key);
    },
    show(key) {
      const texture=frames.get(key);
      if(!texture) return false;
      frames.delete(key);
      frames.set(key,texture);
      material.uniforms.frame.value=texture;
      renderer.setRenderTarget(null);
      quad.render(renderer);
      return true;
    },
    save(key, width, height) {
      const size=width*height*4;
      if(!width||!height||size>byteBudget) return;
      while(bytes+size>byteBudget) remove(...frames.entries().next().value);
      const texture=new FramebufferTexture(width,height);
      renderer.copyFramebufferToTexture(texture);
      frames.set(key,texture);
      bytes+=size;
    },
    clear() {
      for(const [key,texture] of frames) remove(key,texture);
      material.uniforms.frame.value=null;
    },
  };
}
