import { FramebufferTexture, NearestFilter, RawShaderMaterial, WebGLRenderTarget } from 'three';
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

  function remove(key, frame) {
    frame.dispose();
    bytes-=frame.bytes;
    frames.delete(key);
  }

  function store(key, width, height, create) {
    const size=width*height*4;
    if(frames.has(key)||!width||!height||size>byteBudget) return false;
    while(bytes+size>byteBudget) remove(...frames.entries().next().value);
    frames.set(key,{...create(),bytes:size});
    bytes+=size;
    return true;
  }

  return {
    has(key) {
      return frames.has(key);
    },
    canPrewarm(width,height) {
      return width>0&&height>0&&bytes+width*height*4<=byteBudget;
    },
    show(key) {
      const frame=frames.get(key);
      if(!frame) return false;
      frames.delete(key);
      frames.set(key,frame);
      material.uniforms.frame.value=frame.texture;
      renderer.setRenderTarget(null);
      quad.render(renderer);
      return true;
    },
    save(key, width, height) {
      store(key,width,height,()=>{
        const texture=new FramebufferTexture(width,height);
        renderer.copyFramebufferToTexture(texture);
        return {texture,dispose:()=>texture.dispose()};
      });
    },
    prewarm(key, width, height, draw) {
      return store(key,width,height,()=>{
        const target=new WebGLRenderTarget(width,height,{
          depthBuffer:false,minFilter:NearestFilter,magFilter:NearestFilter,
        });
        try {
          draw(target);
        } catch(error) {
          target.dispose();
          throw error;
        }
        return {texture:target.texture,dispose:()=>target.dispose()};
      });
    },
    clear() {
      for(const [key,texture] of frames) remove(key,texture);
      material.uniforms.frame.value=null;
    },
  };
}
