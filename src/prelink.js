import * as T from 'three';
import { addAreaLightSheen } from './lighting.js';
import { archivesReady } from './embedded-model.js';

// Queue links while the browser is still parsing the offline file. Compile
// only material signatures, with the same output target and light counts.
// The actual scene always selects its own programs, even on a hint miss.
export function prelink(renderer,camera,{variants,points,lights}) {
  const group=new T.Group(), geometry=new T.PlaneGeometry(), texture=new T.Texture();
  const target=new T.WebGLRenderTarget(1,1);
  const add=material=>group.add(new T.Mesh(geometry,material));
  add(new T.MeshBasicMaterial({side:T.BackSide,map:texture,fog:false,toneMapped:false}));
  add(new T.MeshBasicMaterial({side:T.DoubleSide}));
  for(const flags of variants) {
    const {clearcoat,anisotropy,sheen,doubleSided,transparent,vertexColors,fabric,maps}=flags;
    const material=clearcoat||anisotropy||sheen?new T.MeshPhysicalMaterial():new T.MeshStandardMaterial();
    material.side=doubleSided?T.DoubleSide:T.FrontSide;
    material.transparent=transparent;
    material.vertexColors=vertexColors;
    if(clearcoat) material.clearcoat=1;
    if(anisotropy) material.anisotropy=1;
    if(sheen) material.sheen=1;
    if(fabric) material.onBeforeCompile=addAreaLightSheen;
    for(const map of maps) material[map]=texture;
    add(material);
  }
  const bindings=new Set();
  function warm(rigSpec,meshes) {
    const {areas,spots,shadows}=rigSpec;
    const scene=new T.Scene();
    scene.environment=new T.DataTexture(null,768,1024);
    scene.environment.mapping=T.CubeUVReflectionMapping;
    scene.fog=new T.Fog();
    function rig(Light,count,casters=0) {
      for(let i=0;i<count;i++) {
        const light=new Light();
        light.castShadow=i<casters;
        scene.add(light);
      }
    }
    rig(T.HemisphereLight,1);
    rig(T.DirectionalLight,2,1);
    rig(T.PointLight,rigSpec.points??points);
    rig(T.RectAreaLight,areas);
    rig(T.SpotLight,spots,shadows);
    const previous=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(rigSpec===lights.overview?null:target);
      const materials=renderer.compile(meshes,camera,scene);
      if(rigSpec===lights.suite) {
        for(const material of materials) {
          const program=renderer.properties.get(material).currentProgram;
          if(program) bindings.add(program);
        }
      }
    } finally {
      renderer.setRenderTarget(previous);
    }
  }
  let released=false;
  function release() {
    released=true;
    bindings.clear();
    clearTimeout(expiry);
    renderer.domElement.removeEventListener('webglcontextlost',release);
    for(const mesh of group.children) mesh.material.dispose();
    group.clear();
    geometry.dispose();
    texture.dispose();
    target.dispose();
  }
  function prepare(rig,meshes=group) {
    if(released||!rig) return;
    try { warm(rig,meshes); }
    catch(error) {
      release();
      console.warn('Unable to precompile the offline scene',error);
    }
  }
  renderer.domElement.addEventListener('webglcontextlost',release);
  // Once the real materials hold the linked programs, disposing temporary
  // references only drops unused variants. Bound their lifetime even if the
  // user never opens the bathroom.
  const expiry=setTimeout(release,60000);
  archivesReady.then(()=>{
    if(document.readyState==='loading') prepare(lights.suite);
  });
  prepare(lights.living);

  // The floor, glass and mirror use custom shaders. Their exact materials
  // exist once the apartment loads, before the first texture upload.
  function mirrors(scene) {
    if(released) return;
    const mirrors=new T.Group();
    scene.traverse(mesh=>{
      if(mesh.isReflector) mirrors.add(new T.Mesh(mesh.geometry,mesh.material));
    });
    prepare(lights.suite,mirrors);
  }
  // Use short idle slices while the first frame is on the GPU. Never wait
  // for an unfinished link, and let actual navigation take priority.
  function prime() {
    const until=performance.now()+4;
    for(const program of bindings) {
      bindings.delete(program);
      if(program.isReady()) program.getUniforms();
      if(performance.now()>=until) break;
    }
    return bindings.size>0;
  }
  // Limit the post-submit job to expensive physical materials. Linking
  // every variant here delays direct room clicks on a busy driver. The
  // foreground view queries readiness and fills in any missing programs.
  function overview() {
    if(released||!lights.overview) return;
    const physical=new T.Group();
    for(const {material} of group.children) {
      if(material.isMeshPhysicalMaterial) physical.add(new T.Mesh(geometry,material));
    }
    prepare(lights.overview,physical);
  }
  // Reuse the existing material signatures. Each call only queues links,
  // without reading uniforms or changing the actual room's lights.
  let kitchenIndex=0;
  function kitchen() {
    if(released||!lights.kitchen||kitchenIndex>=group.children.length) return false;
    const batch=new T.Group();
    for(const {material} of group.children.slice(kitchenIndex,kitchenIndex+4)) {
      batch.add(new T.Mesh(geometry,material));
      kitchenIndex++;
    }
    prepare(lights.kitchen,batch);
    return kitchenIndex<group.children.length;
  }
  return {mirrors,prime,overview,kitchen};
}
