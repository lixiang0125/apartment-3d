import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import landscape from './media/view-from-video.jpg';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createInteriorOutput } from './interior-output.js';
import { prelink } from './prelink.js';
import { createViewPrograms } from './view-programs.js';
import { createPresetFrames } from './preset-frames.js';
import { createShadowState } from './render-shadows.js';
import { createApartment } from './model.js';
import { activeLayout, balconySun, center, inside, livingWindowSun, outline, roomById, rooms, viewpoints } from './plan.js';
import { walkStep } from './navigation.js';
import { designs,designShots } from './interiors.js';
import { readEmbeddedArchive } from './embedded-model.js';
import { createFrameBudget } from './frame-budget.js';
import coolLight from './light-palette.json';
import { createReflectionReuse } from './reflection-reuse.js';
import { createTextureWarmup, texturesOf } from './gpu-warmup.js';
import { withStaticOcclusion } from './render-batches.js';

const restingReflectionSize=640;
const settleDelay=140;
// Keep motion above CSS resolution on high-density displays without paying the resting cost.
const movingPixelRatio=1.35;

// Exposure · hemisphere intensity · sun · fill · environment.
// A shared cool-white palette applies to every space and camera preset.
const looks={
  studio:[1.05,1.35,2.1,.61,.49],
  interior:[1.05,1.24,1.22,.61,.46],
  entry:[.81,.72,.51,.28,.33],
  kitchen:[.80,.69,.54,.29,.31],
  sink:[.84,.78,.54,.29,.31],
  peninsula:[.88,.69,.54,.29,.31],
  dining:[.73,.71,.69,.35,.29],
  table:[.84,.83,.69,.35,.29],
  chairs:[.93,.83,.69,.35,.29],
  hall:[.93,1.03,.86,.61,.39],
  living:[.74,.70,1.22,.12,.14],
  mediaWall:[.87,.89,.78,.37,.32],
  bookcase:[.77,.73,.70,.26,.29],
  reverse:[.81,.80,.78,.34,.34],
  balcony:[.79,.53,1.22,.21,.29],
  study:[.72,.52,.45,.25,.23],
  bed:[.75,.61,.17,.24,.25],
  openBed:[.82,.71,.67,.24,.25],
  primary:[.76,.48,1.03,.24,.27],
  closet:[.70,.48,.90,.24,.27],
  bath:[.86,.69,.43,.30,.34],
  suite:[.83,.71,.43,.30,.39],
};
const shotLooks={
  kitchen:{'sink-front':'sink',peninsula:'peninsula'},
  dining:{'tabletop-detail':'table','place-settings':'chairs','chair-detail':'chairs'},
  living:{wall:'mediaWall','console-detail':'mediaWall','window-bookcase':'bookcase',reverse:'reverse'},
  bed:{'window-open':'openBed'}, primary:{closet:'closet'},
};
const polish={hall:1.35,kitchen:1.18,bath:1.32,suite:1.2,living:2,balcony:1.8};
const defaultSun={position:[1,10,17],target:[5,0,4]};
const secondarySun={position:[6.2,8,16],target:[6.4,.10,7.40]};
const primarySun={position:[17.1,10.8,19.1],target:[9.32,.24,7.17]};

function createFloorReflection(floors,height) {
  const floorShapes=rooms.filter(room=>floors.includes(room.floor)).map(room=>
    new T.ShapeGeometry(new T.Shape(room.shape.map(([x,z])=>new T.Vector2(x,-z)))));
  if(!floorShapes.length) return null;
  const geometry=mergeGeometries(floorShapes);
  for(const shape of floorShapes) shape.dispose();
  const shader=Reflector.ReflectorShader;
  const floor=new Reflector(geometry,{
    clipBias:.0015,
    textureWidth:restingReflectionSize,
    textureHeight:restingReflectionSize,
    multisample:2,
    shader:{
      ...shader,
      uniforms:{...shader.uniforms,polish:{value:1},reuseReflection:{value:0}},
      vertexShader:shader.vertexShader
        .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 vFloorPosition;')
        .replace('vUv = textureMatrix', 'vFloorPosition = (modelMatrix * vec4(position, 1.0)).xyz; vUv = textureMatrix'),
      fragmentShader:shader.fragmentShader
        .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 vFloorPosition; uniform float polish; uniform float reuseReflection;')
        .replace('vec4 base = texture2DProj( tDiffuse, vUv );', `
          vec2 uv = vUv.xy / vUv.w;
          float facing = abs(normalize(cameraPosition - vFloorPosition).y);
          float blur = mix(0.0033, 0.009, facing) / polish;
          vec3 base = 0.56 * texture2D(tDiffuse, uv).rgb;
          base += 0.11 * texture2D(tDiffuse, uv + vec2(blur,0.0)).rgb;
          base += 0.11 * texture2D(tDiffuse, uv - vec2(blur,0.0)).rgb;
          base += 0.11 * texture2D(tDiffuse, uv + vec2(0.0,blur)).rgb;
          base += 0.11 * texture2D(tDiffuse, uv - vec2(0.0,blur)).rgb;
          float fresnel = polish * (0.055 + 0.29 * pow(1.0 - facing, 3.1));
          vec2 border = min(uv, 1.0 - uv);
          fresnel *= mix(1.0, smoothstep(0.0, 0.05, min(border.x, border.y)), reuseReflection);
        `)
        .replace('vec4( blendOverlay( base.rgb, color ), 1.0 )','vec4(base, fresnel)'),
    },
  });
  floor.position.y=height;
  floor.rotation.x=-Math.PI/2;
  floor.material.transparent=true;
  floor.material.depthWrite=false;
  floor.visible=false;
  return floor;
}

export function createRenderer() {
  return new T.WebGLRenderer({antialias:true,alpha:false});
}

export function startViewer({renderer,element, onPick, onMeasure, onFrame}) {
  element.setAttribute('aria-busy','true');
  const presetFrames=createPresetFrames(renderer);
  const parallelCompile=renderer.extensions.has('KHR_parallel_shader_compile');
  let waitingForView;
  const preparingViews=createViewPrograms(renderer,key=>{
    // Ignore a completion from a previous room, including a cancelled click.
    if(key===waitingForView) invalidate();
    queuePreview();
  });
  const turnWarmups=new Map();
  let compileGeneration=0;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  element.append(renderer.domElement);

  const scene=new T.Scene();
  // Only the room/finish configuration and measurement objects move in the
  // scene. Cameras are independent and still update on every interactive frame.
  scene.matrixWorldAutoUpdate=false;
  const shadowState=createShadowState(scene,renderer);
  let sceneTransformsDirty=true;
  function sceneChanged() {
    sceneTransformsDirty=true;
    shadowState.invalidate();
  }
  function syncSceneTransforms() {
    if(!sceneTransformsDirty) return;
    scene.updateMatrixWorld(true);
    sceneTransformsDirty=false;
  }
  const studioColor=new T.Color('#293831');
  const daylightColor=new T.Color('#c6d9dc');
  scene.background=studioColor;
  async function prepareEnvironment() {
    try {
      const pixels=new Uint16Array(await readEmbeddedArchive('room-probe'));
      const width=768, height=1024;
      if(pixels.length!==width*height*4) throw new Error('Invalid room light probe size');
      // Original RoomEnvironment PMREM pixels, stored without quantization
      // beyond Three's native half-float target.
      scene.environment=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType,
        T.CubeUVReflectionMapping,T.ClampToEdgeWrapping,T.ClampToEdgeWrapping,
        T.LinearFilter,T.LinearFilter,1,T.LinearSRGBColorSpace);
      scene.environment.needsUpdate=true;
      return;
    } catch {
      // Keep the original generation path if the embedded probe is unreadable.
    }
    const pmrem=new T.PMREMGenerator(renderer);
    const environment=new RoomEnvironment();
    scene.environment=pmrem.fromScene(environment,.04).texture;
    environment.dispose();
    pmrem.dispose();
  }
  const landscapeMat=new T.MeshBasicMaterial({side:T.BackSide,toneMapped:false,fog:false,color:'#edf1f0'});
  const panorama=new T.Mesh(new T.CylinderGeometry(15.8,15.8,13.4,64,1,true),landscapeMat);
  panorama.position.set(5.4,4.28,5.18);
  panorama.rotation.y=-.75;
  panorama.visible=false;
  scene.add(panorama);
  const landscapeReady=new T.TextureLoader().loadAsync(landscape).then(map=>{
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=T.RepeatWrapping;
    map.repeat.x=4;
    landscapeMat.map=map;
    landscapeMat.needsUpdate=true;
  }).catch(error=>console.error(error));
  scene.fog=new T.Fog('#293831',23,64);
  const backdrop=new T.Mesh(new T.PlaneGeometry(155,155),new T.MeshLambertMaterial({color:'#293831'}));
  backdrop.rotation.x=-Math.PI/2;
  backdrop.position.set(center[0],-.285,center[1]);
  backdrop.receiveShadow=true;
  scene.add(backdrop);
  const grid=new T.GridHelper(68,68,'#64776a','#53655a');
  grid.position.set(center[0],-.274,center[1]);
  grid.material.opacity=.26;
  grid.material.transparent=true;
  scene.add(grid);
  const ambient=new T.HemisphereLight(coolLight.sky,coolLight.ground,1.35);
  scene.add(ambient);
  const sun=new T.DirectionalLight(coolLight.sun,2.1);
  sun.position.set(1,10,17);
  sun.target.position.set(5,0,4);
  sun.castShadow=true;
  sun.shadow.camera.left=-11;
  sun.shadow.camera.right=11;
  sun.shadow.camera.top=11;
  sun.shadow.camera.bottom=-11;
  sun.shadow.camera.far=36;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.025;
  sun.shadow.radius=3;
  sun.shadow.bias=-.00015;
  scene.add(sun,sun.target);
  const fill=new T.DirectionalLight(coolLight.fill,.61);
  fill.position.set(8,6,-9);
  scene.add(fill);

  const reflections=createReflectionReuse(renderer);
  const assets=__APARTMENT_CATALOG__[activeLayout.id];
  const model=createApartment(scene,readEmbeddedArchive(assets.prefix+'apartment-data'),reflections,assets);
  let pendingDesign;
  Promise.all([model.ready,landscapeReady,prepareEnvironment()]).then(async()=>{
    // A direct design link must not briefly present the survey furniture.
    // Failed selections are handled by update(), which restores the sample.
    while(pendingDesign) await pendingDesign.catch(()=>{});
    model.setFinish(state.style,state.table);
    element.dataset.design=state.style;
    startup?.mirrors(scene);
    element.dataset.assets='ready';
    sceneChanged();
    presetFrames.clear();
    invalidate();
  }).catch(error=>{
    element.dataset.assets='fallback';
    console.error(error);
    invalidate();
  });
  const floorReflections={
    stone:createFloorReflection(['stone','deck'],.0098),
    tile:createFloorReflection(['tile'],.0162),
  };
  let activeFloor, stillView;
  function attachFloors(floors) {
    for(const [id,reflection] of Object.entries(floors)) {
      if(reflection) scene.add(reflections.attach(reflection,'floor:'+id));
      else delete floors[id];
    }
    return floors;
  }
  attachFloors(floorReflections);
  const exterior=new T.OrthographicCamera(-8,8,8,-8,.03,105);
  const interior=new T.PerspectiveCamera(65,1,.035,55);
  const previewCamera=new T.PerspectiveCamera(65,1,.035,55);
  exterior.layers.enable(1);
  interior.layers.enable(1);
  previewCamera.layers.enable(1);
  const supportsContactShadows=renderer.extensions.has('EXT_color_buffer_float');
  const contactShadows=new GTAOPass(scene,interior,1,1,undefined,{
    radius:.28,thickness:.36,distanceExponent:1.5,samples:12,
  },{radius:3});
  contactShadows.output=GTAOPass.OUTPUT.Off;
  const output=createInteriorOutput(contactShadows.gtaoMap,.72);
  const colorTarget=samples=>new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples,
  });
  // Switch the whole color/AO target set without reallocating on start/stop.
  // Both modes use one pass, with the same shaders and sampling noise.
  const restTargets={
    color:colorTarget(2),gtao:contactShadows.gtaoRenderTarget,denoise:contactShadows.pdRenderTarget,
  };
  let motionTargets, sceneColor, activeTargets;
  const renderSize=new T.Vector2();
  const compileFrustum=new T.Frustum();
  const compileProjection=new T.Matrix4();
  const compileCamera=new T.PerspectiveCamera();
  const drawableSize=new T.Vector2();
  const nearbyBounds=new T.Sphere();
  const controls=new OrbitControls(exterior,element);
  controls.enableDamping=true;
  controls.dampingFactor=.16;
  controls.minZoom=.53;
  controls.maxZoom=4.2;
  controls.zoomSpeed=.9;
  controls.rotateSpeed=.67;
  controls.listenToKeyEvents(element);
  const raycaster=new T.Raycaster();
  const floorPlane=new T.Plane(new T.Vector3(0,1,0),-.018);
  const angles=new T.Euler(0,0,0,'YXZ');
  const projectPoint=new T.Vector3();
  const measureGroup=new T.Group();
  scene.add(measureGroup);
  const markMaterial = new T.MeshBasicMaterial({color:'#3b5a2c',depthTest:false,toneMapped:false});
  const markGeometry = new T.SphereGeometry(.075,12,8);
  const lineGeometry = new T.CylinderGeometry(.022,.022,1,10);
  const verticalAxis = new T.Vector3(0,1,0);
  let measuring=false;
  let points=[];
  let state, viewKey, overviewKey;
  let lookPending=true;
  let activeCamera=exterior;
  let dirty=true;
  let previous=0;
  let paceUntil=0;
  let lateFrames=0;
  let pointer;
  let moving=false;
  let lastMotion=-Infinity;
  const previousPosition=new T.Vector3();
  const previousRotation=new T.Quaternion();
  let previousFov;
  let lookChanged=false;
  let preset;
  let presentUI=false;
  const keys=new Set();
  const walkKeys=['KeyW','KeyA','KeyS','KeyD'];
  const lookKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  const keyboardInput='input, textarea, select, [contenteditable], dialog';
  let frameRequested=false;
  let inFrame=false;
  let damping=false;
  let previewTimer;
  let previewAfter=0;
  let prefetchIntent;
  let prefetchAt=0;
  let prefetchFailed=false;
  // Prepare single-camera views before the wider mirror passes. Explicit
  // room picks and hover requests always take priority over this order.
  const uploadOrder=activeLayout.uploadOrder;

  const gl=renderer.getContext();
  const frameBudget=createFrameBudget(gl);
  const uploads=createTextureWarmup(renderer);
  function queueRoomTextures() {
    for(const room of uploadOrder) uploads.add(model.roomTextures(room));
  }

  function requestFrame() {
    if(frameRequested||inFrame) return;
    frameRequested=true;
    requestAnimationFrame(now=>{
      frameRequested=false;
      inFrame=true;
      try {
        frame(now);
      } finally {
        inFrame=false;
        if(dirty||moving||damping||(activeCamera===interior&&keys.size)) requestFrame();
        else previous=0;
      }
    });
  }
  function invalidate() {
    dirty=true;
    requestFrame();
  }
  controls.addEventListener('change',invalidate);
  controls.addEventListener('start',invalidate);
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    presetFrames.clear();
    waitingForView=undefined;
    preparingViews.clear();
    uploading=undefined;
    turnWarmups.clear();
    compileGeneration++;
    prefetchFailed=false;
    uploads.reset();
    queueRoomTextures();
    frameBudget.reset();
    reflections.clear();
    stillView=undefined;
    shadowState.reset();
    sceneChanged();
    invalidate();
  });

  function trackInteriorPose() {
    previousPosition.copy(interior.position);
    previousRotation.copy(interior.quaternion);
    previousFov=interior.fov;
  }

  function sizeInteriorTargets(prime=false) {
    renderer.getDrawingBufferSize(renderSize);
    if(!supportsContactShadows) return;
    const motion=prime||moving;
    const scale=motion?Math.min(1,movingPixelRatio/renderer.getPixelRatio()):1;
    const width=Math.max(1,Math.floor(renderSize.x*scale));
    const height=Math.max(1,Math.floor(renderSize.y*scale));
    const targets=motion?(motionTargets??={
      color:colorTarget(0),gtao:restTargets.gtao.clone(),denoise:restTargets.denoise.clone(),
    }):restTargets;
    const aoScale=motion?.31:.67;
    const aoWidth=Math.ceil(width*aoScale),aoHeight=Math.ceil(height*aoScale);
    targets.color.setSize(width,height);
    if(prime) {
      targets.gtao.setSize(aoWidth,aoHeight);
      targets.denoise.setSize(aoWidth,aoHeight);
      for(const target of Object.values(targets)) renderer.initRenderTarget(target);
      return;
    }
    if(activeTargets!==targets) {
      activeTargets=targets;
      sceneColor=targets.color;
      contactShadows.gtaoRenderTarget=targets.gtao;
      contactShadows.pdRenderTarget=targets.denoise;
      contactShadows.pdMaterial.uniforms.tDiffuse.value=targets.gtao.texture;
      output.uniforms.occlusion.value=targets.denoise.texture;
      // Geometry depth, not translucent shades or reflections, feeds AO.
      contactShadows.setGBuffer(sceneColor.depthTexture);
    }
    contactShadows.setSize(aoWidth,aoHeight);
    output.uniforms.sourceTexel.value.set(1/width,1/height);
    output.uniforms.recoverEdges.value=moving&&scale<1;
  }

  function size() {
    const {clientWidth:w,clientHeight:h}=element;
    if(!w||!h) {
      if(state) indexView();
      return;
    }
    const aspect=w/h;
    const referenceAspect=state?.compareAspect;
    const canvasWidth=referenceAspect?Math.min(w,Math.round(h*referenceAspect)):w;
    const canvasHeight=referenceAspect?Math.min(h,Math.round(w/referenceAspect)):h;
    const pixelRatio=Math.min(window.devicePixelRatio,1.7);
    if(renderer.getPixelRatio()!==pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.getSize(drawableSize);
    if(drawableSize.x!==canvasWidth||drawableSize.y!==canvasHeight) {
      renderer.setSize(canvasWidth,canvasHeight,false);
    }
    sizeInteriorTargets();
    renderer.domElement.style.width=canvasWidth+'px';
    renderer.domElement.style.height=canvasHeight+'px';
    const vertical=Math.max(7.18,7.70/aspect)*(activeLayout.overviewScale??1);
    exterior.left=-vertical*aspect;
    exterior.right=vertical*aspect;
    exterior.top=vertical;
    exterior.bottom=-vertical;
    exterior.updateProjectionMatrix();
    interior.aspect=canvasWidth/canvasHeight;
    interior.updateProjectionMatrix();
    if(state) indexView();
    invalidate();
  }
  new ResizeObserver(size).observe(element);
  size();

  function zoom(adjustment) {
    if(activeCamera===interior) {
      interior.fov=T.MathUtils.clamp(interior.fov-adjustment*6,37,state?.compareAspect?118:91);
      interior.updateProjectionMatrix();
    } else {
      controls.enabled=true;
      exterior.zoom=T.MathUtils.clamp(exterior.zoom*Math.pow(1.20,adjustment),controls.minZoom,controls.maxZoom);
      exterior.updateProjectionMatrix();
    }
    invalidate();
  }

  function frameKey(view,camera) {
    const {mode,room,shot,compareAspect,showFurniture,showCabinetry,showStructure}=view;
    const aspect=camera.isPerspectiveCamera?camera.aspect:camera.right/camera.top;
    const viewShot=mode==='interior'&&room==='primary'&&!shot?'bay':shot;
    return JSON.stringify([view.style,view.table,mode,room,viewShot,compareAspect,showFurniture,showCabinetry,showStructure,
      renderSize.x,renderSize.y,aspect]);
  }
  function presetKey() {
    if(!state||state.measure||!preset||moving||pendingDesign||element.dataset.assets!=='ready'||
      !preset.position.equals(activeCamera.position)||!preset.rotation.equals(activeCamera.quaternion)||
      preset.zoom!==activeCamera.zoom||preset.fov!==activeCamera.fov) return;
    return viewKey;
  }

  // Dimensions and layer selection change on navigation or resize only.
  // Orbiting, walking and turning all reuse the same view identity.
  function indexView() {
    viewKey=frameKey(state,state.mode==='interior'?interior:exterior);
    const {showFurniture,showCabinetry,showStructure}=state;
    overviewKey=JSON.stringify(['orbit',state.style,state.table,showFurniture,showCabinetry,showStructure]);
    waitingForView=undefined;
  }
  function preparingPreset(key,camera) {
    const overview=camera===exterior;
    if(!parallelCompile||(!overview&&!supportsContactShadows)) return false;
    return preparingViews.prepare(key,()=>compileView(key,camera,overview),
      camera!==previewCamera);
  }
  // During cold start a single upload burst can take longer than a dozen
  // frames. Let the browser dispatch input between uploads and keep the
  // original full-quality draw pending until all its resources are ready.
  let uploading;
  async function uploadFirstView(key,textures) {
    let start=performance.now();
    for(const texture of textures) {
      if(uploading!==key) return;
      renderer.initTexture(texture);
      if(performance.now()-start>=8) {
        if(window.scheduler?.yield) await window.scheduler.yield();
        else await new Promise(resolve=>setTimeout(resolve,0));
        start=performance.now();
      }
    }
  }

  function compileView(key,camera,overview) {
    syncSceneTransforms();
    camera.updateMatrixWorld();
    // Include the near edge of a first pan, without changing the displayed
    // camera. That gives nearby materials the same asynchronous preparation.
    if(!overview) {
      compileCamera.copy(camera,false);
      compileCamera.fov=Math.min(125,camera.fov+38);
      compileCamera.updateProjectionMatrix();
      compileProjection.multiplyMatrices(compileCamera.projectionMatrix,camera.matrixWorldInverse);
      compileFrustum.setFromProjectionMatrix(compileProjection);
    }
    // A bathroom mirror also draws the space behind the eye. Prepare that
    // pass's base layer in the same batch as the direct view.
    const mirror=activeFloor&&model.hasWallMirror();
    const visible=new T.Group(), nearby=new T.Group();
    const variants=new Set(), nearbyVariants=new Map();
    const textures=new Set();
    function collect(object) {
      if(!object.isMesh&&!(overview&&object.isLine)) return;
      const outside=!overview&&object.frustumCulled&&!compileFrustum.intersectsObject(object);
      const {geometry,material}=object;
      const deferred=outside&&!(mirror&&object.layers.isEnabled(0));
      if(deferred) {
        if(!supportsContactShadows||!element.dataset.firstFrame||!window.requestIdleCallback) return;
        if(!geometry.boundingSphere) geometry.computeBoundingSphere();
        nearbyBounds.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
        if(nearbyBounds.center.distanceToSquared(camera.position)>(nearbyBounds.radius+2.5)**2) return;
      }
      let signature=object;
      if(!Array.isArray(material)&&!Object.keys(geometry.morphAttributes).length) {
        const {normal,tangent,color}=geometry.attributes;
        signature=[material.id,Boolean(normal),Boolean(tangent),color?.itemSize??0,object.receiveShadow].join('/');
      }
      if(variants.has(signature)) return;
      if(deferred) {
        nearbyVariants.set(signature,object);
        return;
      }
      // A later visible instance supersedes the same material behind the
      // camera. Never queue another turn pass for an already linked variant.
      nearbyVariants.delete(signature);
      variants.add(signature);
      if(!overview&&!outside) texturesOf(object,textures);
      visible.add(proxy(object));
    }
    function proxy({isLine,geometry,material,receiveShadow}) {
      const mesh=isLine?new T.Line(geometry,material):new T.Mesh(geometry,material);
      mesh.receiveShadow=receiveShadow;
      return mesh;
    }
    scene.traverseVisible(collect);
    if(overview) collect(model.overviewSelection);
    if(!overview) uploads.prioritize(textures);
    if(nearbyVariants.size) {
      for(const object of nearbyVariants.values()) nearby.add(proxy(object));
      if(turnWarmups.size>=16) turnWarmups.delete(turnWarmups.keys().next().value);
      turnWarmups.set(key,nearby);
    }
    // Queue program links together. Querying the first program during a draw
    // would serialize the driver's work for all remaining materials.
    queuePreview(0);
    const previousTarget=renderer.getRenderTarget();
    renderer.setRenderTarget(overview?null:sceneColor);
    try {
      const materials=renderer.compile(visible,camera,scene);
      if(!element.dataset.firstFrame&&camera===interior) {
        // Allocate the full-resolution buffers alongside initial texture
        // uploads, before the first draw needs all three render passes.
        for(const target of Object.values(restTargets)) renderer.initRenderTarget(target);
        shadowState.update(camera);
        uploading=key;
        uploadFirstView(key,textures).catch(console.warn).finally(()=>{
          if(uploading!==key) return;
          uploading=undefined;
          invalidate();
        });
      }
      return materials;
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
  }

  function queueTurnWarmup() {
    if(!turnWarmups.size||state.mode!=='interior') return;
    const key=viewKey;
    const nearby=turnWarmups.get(key);
    if(!nearby) return;
    turnWarmups.delete(key);
    const generation=compileGeneration;
    const batch=new T.Group();
    // Prepare nearby materials after the selected view is visible. This also
    // works when the first view was compiled in advance on hover.
    function prepareTurn(idle) {
      if(generation!==compileGeneration) return;
      if(state.mode!=='interior'||viewKey!==key) {
        if(turnWarmups.size<16&&!turnWarmups.has(key)) turnWarmups.set(key,nearby);
        return;
      }
      if(!lookPending&&!element.hasAttribute('aria-busy')&&idle.timeRemaining()>=8&&
        !navigator.scheduling?.isInputPending?.()) {
        batch.add(...nearby.children.slice(0,8));
        const target=renderer.getRenderTarget();
        renderer.setRenderTarget(restTargets.color);
        try {
          renderer.compile(batch,interior,scene);
        } finally {
          renderer.setRenderTarget(target);
          batch.clear();
        }
      }
      if(nearby.children.length) setTimeout(()=>window.requestIdleCallback(prepareTurn),16);
    }
    window.requestIdleCallback(prepareTurn);
  }

  function setInteriorPose(camera,view) {
    const room=roomById[view.room];
    const list=viewpoints[room.id]??[];
    const design=designs.includes(view.style)&&!view.compareAspect;
    const poseId=view.shot==='sideboard'?(view.table==='long'?'sideboard':'builtIn'):room.id;
    const custom=design&&(!view.shot||view.shot===list[0]?.id||view.shot==='sideboard');
    const shot=(custom&&designShots[poseId])||list.find(item=>item.id===view.shot)||list[0];
    const eye=shot?.eye??room.eye;
    const look=shot?.look??room.look;
    const eyeHeight=shot?.eyeHeight??(room.id==='bath'||room.id==='suite'?1.52:1.59);
    camera.position.set(eye[0],eyeHeight,eye[1]);
    camera.lookAt(look[0],shot?.lookHeight??(room.id==='living'?.99:1.24),look[1]);
    if(shot?.roll&&view.compareAspect) camera.rotateZ(-T.MathUtils.degToRad(shot.roll));
    const defaultFov=room.id==='living'?70:element.clientWidth<500?71:61;
    const displayFov=shot?.photo&&!view.compareAspect?defaultFov:shot?.fov??defaultFov;
    const narrow=custom&&room.id==='dining'&&camera.aspect<1.05;
    camera.fov=view.compareAspect?shot?.sourceFov??displayFov:narrow?Math.max(displayFov,69):displayFov;
    camera.updateProjectionMatrix();
  }

  function setMoving(next) {
    if(moving===next) return;
    moving=next;
    if(moving) {
      lateFrames=0;
      paceUntil=0;
    }
    renderer.transmissionResolutionScale=moving?.5:1;
    sizeInteriorTargets();
    invalidate();
  }

  function pose() {
    const room=roomById[state.room];
    const overhead=state.mode==='plan';
    activeCamera=state.mode==='interior'?interior:exterior;
    const [x,z]=room ? room.label : center;
    if (activeCamera===interior) {
      setInteriorPose(interior,state);
      stillView=undefined;
      angles.setFromQuaternion(interior.quaternion);
      lookChanged=false;
      trackInteriorPose();
      controls.enabled=false;
    } else {
      const target=new T.Vector3(x,overhead?0:.38,z);
      const offset=overhead?new T.Vector3(0,21,.001):new T.Vector3(7.8,14.0,15.9);
      const position=target.clone().add(offset);
      const diningPlan=overhead&&room?.id==='dining'&&designs.includes(state.style);
      const nextZoom=diningPlan?2.65:room ? (['living','primary','dining'].includes(room.id)?2.10:2.48) : 1;
      controls.enableRotate=!overhead;
      controls.mouseButtons.LEFT=overhead?T.MOUSE.PAN:T.MOUSE.ROTATE;
      controls.touches.ONE=overhead?T.TOUCH.PAN:T.TOUCH.ROTATE;
      controls.maxPolarAngle=1.49;
      controls.enabled=true;
      controls.enableDamping=false;
      controls.update();
      exterior.position.copy(position);
      controls.target.copy(target);
      exterior.zoom=nextZoom;
      exterior.updateProjectionMatrix();
      controls.update();
      controls.enableDamping=true;
    }
    preset={
      position:activeCamera.position.clone(),
      rotation:activeCamera.quaternion.clone(),
      zoom:activeCamera.zoom,
      fov:activeCamera.fov,
    };
    lastMotion=-Infinity;
    // A new pose supersedes the previous gesture's settling delay. Allow a
    // cached click to present immediately, even just after releasing WASD.
    if(!keys.size&&!pointer) setMoving(false);
    invalidate();
  }
  function activateDesign(style,table) {
    element.dataset.design=style;
    model.setFinish(style,table);
    presetFrames.clear();
    reflections.clear();
    stillView=undefined;
    lookPending=true;
    sceneChanged();
    invalidate();
  }
  function update(next, {reframe=false}={}) {
    const modeChange=state?.mode!==next.mode;
    const changedRoom=state?.room!==next.room||state?.shot!==next.shot;
    const changedFraming=state?.compareAspect!==next.compareAspect;
    const changedLayers=state?.showFurniture!==next.showFurniture||
      state?.showCabinetry!==next.showCabinetry||state?.showStructure!==next.showStructure;
    const changedStyle=state?.style!==next.style||state?.table!==next.table;
    // Never save a retained survey angle under a new design's preset key.
    // Manual views stay in place. Both dining variants use one common pose.
    if(state&&changedStyle&&designs.includes(state.style)!==designs.includes(next.style)) {
      if(next.mode==='interior'&&next.room==='dining'&&presetKey()) reframe=true;
      else preset=undefined;
    }
    if(changedStyle) {
      const job=pendingDesign=model.prepareFinish(next.style);
      if(job) job.then(()=>{
        if(pendingDesign!==job) return;
        pendingDesign=undefined;
        if(element.dataset.assets==='ready') activateDesign(state.style,state.table);
      },error=>{
        if(pendingDesign!==job) return;
        pendingDesign=undefined;
        console.error(error);
        element.removeAttribute('aria-busy');
        element.dispatchEvent(new Event('design-error'));
      });
      else if(element.dataset.assets==='ready') activateDesign(next.style,next.table);
    }
    if(state&&(changedStyle||modeChange||changedRoom||changedFraming||changedLayers||reframe)) {
      presentUI=true;
      element.setAttribute('aria-busy','true');
    }
    // Returning to a cached interior often leads straight into a drag. Keep
    // unsolicited compiles out of that input window, but keep hover responsive.
    if(state&&modeChange) {
      const quietUntil=performance.now()+160;
      prefetchAt=Math.max(prefetchAt,quietUntil);
      if(next.mode==='interior') previewAfter=Math.max(previewAfter,quietUntil);
    }
    state={...next};
    if(changedStyle||modeChange||changedRoom||changedFraming||changedLayers) prefetchIntent=undefined;
    if(changedFraming) size();
    else indexView();
    if(modeChange||changedRoom||changedFraming||reframe) pose();
    if(modeChange||changedRoom||changedFraming||changedLayers) lookPending=true;
    const key=presetKey();
    if(presentUI&&showPreset(key)) {
      finishFrame();
      return;
    }
    if(key&&startup&&element.dataset.firstFrame&&lookPending) {
      queueMicrotask(()=>prepareActiveView(key));
    }
    invalidate();
  }

  // Start linking the selected pose before the next animation frame.
  // Rendering still runs on rAF. A new selection or gesture wins.
  function prepareActiveView(key) {
    if(!lookPending||key!==presetKey()||!dirty||pointer||keys.size) return;
    applySceneLook(state);
    lookPending=false;
    const programKey=activeCamera===interior?key:overviewKey;
    if(preparingPreset(programKey,activeCamera)) waitingForView=programKey;
  }

  // Both a click and a frame immediately after movement can hit this cache.
  // Prepare the live scene for a subsequent drag without rendering it twice.
  function showPreset(key) {
    if(!key||!presetFrames.show(key)) return false;
    stillView={view:key,key};
    activeCamera.updateMatrixWorld();
    // The cached image can be presented as the live view is restored.
    // Don't wait for an idle slot that might not precede the next drag.
    gl.flush();
    if(lookPending) queueMicrotask(()=>{
      if(!lookPending||key!==presetKey()) return;
      applySceneLook(state);
      lookPending=false;
      syncSceneTransforms();
      shadowState.update(activeCamera);
      if(activeCamera===interior&&!renderer.shadowMap.needsUpdate) model.setCameraView(interior,true);
    });
    return true;
  }

  function applySceneLook(next) {
    const {mode,room,shot}=next, indoors=mode==='interior';
    const balcony=indoors&&room==='balcony', secondary=indoors&&room==='bed';
    const livingForward=indoors&&room==='living'&&(!shot||shot==='forward');
    const mediaWall=indoors&&shotLooks.living[shot]==='mediaWall'&&room==='living';
    const look=!indoors?'studio':room==='living'&&!livingForward
      ? shotLooks.living[shot]??'interior' : shotLooks[room]?.[shot]??room;
    model.configure(next,balcony||livingForward||secondary);
    model.setCameraView(undefined,false);
    scene.background=indoors?daylightColor:studioColor;
    scene.fog.color.copy(scene.background);
    grid.visible=backdrop.visible=!indoors;
    panorama.visible=indoors&&room!=='primary'&&!balcony;
    panorama.position.y=room==='primary'||secondary?3.12:4.28;
    const floor=roomById[room]?.floor;
    const active=indoors&&(floor==='tile'?floorReflections.tile:floor==='stone'||floor==='deck'?floorReflections.stone:null);
    activeFloor=active;
    for(const reflection of Object.values(floorReflections))
      reflection.visible=reflection===active;
    if(active) active.material.uniforms.polish.value=mediaWall?1.18:polish[room]??1;
    const [exposure,hemi,key,fillPower,environmentPower]=looks[look]??looks.interior;
    renderer.toneMappingExposure=exposure;
    ambient.intensity=hemi;
    fill.intensity=fillPower;
    scene.environmentIntensity=environmentPower;
    model.setCeilingGlow(livingForward?.42:.29);
    const windowSun=balcony?balconySun:livingForward?livingWindowSun:null;
    const sunPose=windowSun??(secondary?secondarySun:indoors&&room==='primary'?primarySun:defaultSun);
    sun.position.set(...sunPose.position);
    sun.target.position.set(...sunPose.target);
    sun.intensity=windowSun?.intensity??key;
    sun.shadow.normalBias=windowSun?.012:.025;
    sceneChanged();
  }

  let stillSerial=0;
  function drawInterior(camera,target=null) {
    const frozen=moving;
    const key=frozen
      ? (stillView?.view===viewKey?stillView.key:viewKey)
      : presetKey()??'settled:'+viewKey+':'+(++stillSerial);
    if(!frozen) stillView={view:viewKey,key};
    if(activeFloor) {
      activeFloor.visible=!frozen||reflections.has(key,activeFloor.userData.reflectionId);
      activeFloor.material.uniforms.reuseReflection.value=Number(frozen);
    }
    model.setReflectionVisibility(frozen?id=>reflections.has(key,id):undefined);
    reflections.withFrame({camera,key,frozen,room:state.room},()=>{
      renderer.setRenderTarget(supportsContactShadows?sceneColor:null);
      if(frozen&&!renderer.shadowMap.needsUpdate) {
        withStaticOcclusion(camera.position,()=>renderer.render(scene,camera));
      } else renderer.render(scene,camera);
      if(!supportsContactShadows) return;
      contactShadows.camera=camera;
      contactShadows.render(renderer);
      output.renderToScreen=target===null;
      output.render(renderer,target,sceneColor);
    });
  }

  function prefetch(room,shot=null) {
    if(!state||state.mode!=='interior'||state.compareAspect||state.measure||!roomById[room]) return;
    prefetchIntent={...state,room,shot};
    uploads.prioritize(model.roomTextures(room));
    queuePreview(0);
  }

  function prefetchOverview() {
    if(!state||state.mode!=='interior'||state.measure||state.compareAspect) return;
    prefetchIntent={...state,mode:'orbit',room:null,shot:null};
    queuePreview(0);
  }

  function pendingView() {
    if(!state||pendingDesign||state.measure||state.compareAspect||
      element.dataset.assets!=='ready'||!parallelCompile||!supportsContactShadows||prefetchFailed) return;
    if(prefetchIntent) {
      const key=prefetchIntent.mode==='orbit'?overviewKey:frameKey(prefetchIntent,interior);
      if(!preparingViews.has(key)&&!presetFrames.has(key)) return prefetchIntent;
      prefetchIntent=undefined;
    }
    // Keep loading indoor programs during idle time in plan and orbit, too.
    // Never use the exterior pose or mode as the key for an indoor view.
    for(const room of uploadOrder) {
      const view={...state,mode:'interior',room,shot:null};
      const key=frameKey(view,interior);
      if(!preparingViews.has(key)&&!presetFrames.has(key)) return view;
    }
  }

  function queuePreview(delay=16) {
    if(previewTimer||typeof window.requestIdleCallback!=='function'||
      (!uploads.pending&&!pendingView())) return;
    previewTimer=window.setTimeout(()=>{
      window.requestIdleCallback(idle=>{
        previewTimer=undefined;
        if(document.hidden) return;
        const now=performance.now(), quiet=previewAfter-now;
        // The settled frame resumes the queue. Polling during a continuous
        // walk would repeatedly schedule idle work that cannot run yet.
        if(moving) return;
        if(dirty||frameRequested||pointer||keys.size||quiet>0||
          idle.timeRemaining()<3||navigator.scheduling?.isInputPending?.()) {
          queuePreview(quiet>0?Math.min(quiet,160):50);
          return;
        }
        const next=(prefetchIntent||now>=prefetchAt)&&idle.timeRemaining()>=12&&!preparingViews.pending
          ? pendingView():undefined;
        // While touring the rooms, let the first indoor shader job start
        // between texture batches. Keep the landing view and all overview
        // transitions free of extra work. Remaining jobs still wait.
        const firstIndoor=state.mode==='interior'&&state.room!=='living'&&next?.room===uploadOrder[0];
        if(next&&(prefetchIntent===next||firstIndoor||!uploads.pending)) {
          const camera=next.mode==='orbit'?exterior:previewCamera;
          if(camera===previewCamera) {
            previewCamera.aspect=interior.aspect;
            setInteriorPose(previewCamera,next);
          }
          const key=camera===exterior?overviewKey:frameKey(next,previewCamera);
          prefetchAt=now+240;
          try {
            applySceneLook(next);
            preparingPreset(key,camera);
          } catch(error) {
            // A speculative preparation must not prevent a real room switch.
            prefetchFailed=true;
            console.warn('Unable to prepare the room shaders in the background',error);
          } finally {
            applySceneLook(state);
            lookPending=false;
          }
          if(prefetchIntent===next) prefetchIntent=undefined;
        } else if(uploads.pending) uploads.step();
        queuePreview(uploads.pending?16:140);
      });
    },delay);
  }
  function setMeasure(flag) {
    measuring=flag;
    clearMeasure();
  }
  function clearMeasure() {
    points=[];
    measureGroup.clear();
    onMeasure(0,0);
    invalidate();
  }
  function addPoint() {
    const hit=raycaster.ray.intersectPlane(floorPlane,new T.Vector3());
    if (!hit||!inside([hit.x,hit.z],outline)) return;
    if(points.length===2) clearMeasure();
    hit.y=1.78;
    points.push(hit);
    const mark=new T.Mesh(markGeometry,markMaterial);
    mark.renderOrder=5;
    mark.position.copy(hit);
    measureGroup.add(mark);
    if(points.length===2) {
      const direction=points[1].clone().sub(points[0]);
      if(direction.lengthSq()>0) {
        const line=new T.Mesh(lineGeometry,markMaterial);
        line.position.copy(points[0]).lerp(points[1],.5);
        line.quaternion.setFromUnitVectors(verticalAxis,direction.clone().normalize());
        line.scale.y=direction.length();
        line.renderOrder=5;
        measureGroup.add(line);
      }
    }
    measureGroup.updateMatrixWorld(true);
    onMeasure(points.length,points.length===2?points[0].distanceTo(points[1]):0);
    invalidate();
  }
  function moveInside(dx,dz) {
    const camera=interior.position;
    [camera.x,camera.z]=walkStep(camera.x,camera.z,dx,dz);
  }
  function changeLook(dx,dy) {
    angles.y-=dx;
    angles.x=T.MathUtils.clamp(angles.x-dy,-1.20,1.20);
    lookChanged=true;
    invalidate();
  }

  element.addEventListener('pointerdown',event=>{
    if(event.button!==0) return;
    pointer={x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,id:event.pointerId,moved:false};
    element.focus({preventScroll:true});
    if(activeCamera===interior) element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove',event=>{
    if(!pointer||pointer.id!==event.pointerId) return;
    if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>5) pointer.moved=true;
    if(activeCamera===interior) changeLook((event.clientX-pointer.lastX)*.0045,(event.clientY-pointer.lastY)*.0045);
    pointer.lastX=event.clientX;
    pointer.lastY=event.clientY;
  });
  element.addEventListener('pointerup',event=>{
    if(!pointer||pointer.id!==event.pointerId) return;
    const moved=pointer.moved;
    pointer=undefined;
    if(moved||activeCamera===interior) return;
    const box=element.getBoundingClientRect();
    const coords=new T.Vector2((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2);
    activeCamera.updateMatrixWorld();
    raycaster.setFromCamera(coords,activeCamera);
    if(measuring) {
      addPoint();
    } else {
      const result=raycaster.intersectObjects(model.surfaces,false)[0];
      if(result) onPick(result.object.userData.room);
    }
  });
  element.addEventListener('pointercancel',()=>{pointer=undefined;});
  element.addEventListener('pointerleave',()=>{if(activeCamera!==interior) pointer=undefined;});
  element.addEventListener('wheel',event=>{
    if(activeCamera!==interior) return;
    event.preventDefault();
    zoom(event.deltaY<0?1:-1);
  },{passive:false});
  element.addEventListener('keydown',event=>{
    if(activeCamera===interior&&lookKeys.includes(event.code)) {
      event.preventDefault();
      keys.add(event.code);
      requestFrame();
    } else if(event.key==='+'||event.key==='=') {
      event.preventDefault(); zoom(1);
    } else if(event.key==='-') {
      event.preventDefault(); zoom(-1);
    } else if(event.key.toLowerCase()==='r') {
      pose();
    }
  });
  window.addEventListener('keydown',event=>{
    if(activeCamera!==interior||!walkKeys.includes(event.code)||event.defaultPrevented||
      event.metaKey||event.ctrlKey||event.altKey||event.isComposing||event.target.closest?.(keyboardInput)) return;
    event.preventDefault();
    keys.add(event.code);
    requestFrame();
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('focusin',event=>{
    if(event.target.closest?.(keyboardInput)) keys.clear();
  });
  window.addEventListener('blur',()=>keys.clear());
  element.addEventListener('blur',()=>keys.clear());

  function project(x,y,z) {
    projectPoint.set(x,y,z).project(activeCamera);
    return [projectPoint.x,projectPoint.y,projectPoint.z];
  }
  // A kitchen visit often follows the entry or dining area. Start only
  // after presenting that room, and yield completely during gestures.
  let kitchenQueued=false, kitchenDone=!roomById.kitchen, nearKitchen=false;
  function queueKitchen() {
    if(!startup||kitchenDone||activeCamera!==interior||!window.requestIdleCallback) return;
    if(state.room==='kitchen') { kitchenDone=true; return; }
    if(state.room==='entry'||state.room==='dining') nearKitchen=true;
    if(!nearKitchen||kitchenQueued) return;
    kitchenQueued=true;
    window.requestIdleCallback(function step(idle) {
      kitchenQueued=false;
      if(kitchenDone||document.hidden||activeCamera!==interior||moving||pointer||keys.size||
        dirty||pendingDesign||prefetchIntent||preparingViews.pending||
        navigator.scheduling?.isInputPending?.()) return;
      if(idle.timeRemaining()>=6) kitchenDone=!startup.kitchen();
      if(!kitchenDone) queueKitchen();
    });
  }
  function finishFrame() {
    waitingForView=undefined;
    presentUI=false;
    let compassAngle=angles.y;
    if(activeCamera!==interior) {
      const north=projectPoint.set(0,0,-1).applyQuaternion(activeCamera.quaternion.clone().invert());
      compassAngle=Math.atan2(north.x,north.y);
    }
    onFrame(project,compassAngle);
    if(!pendingDesign&&element.hasAttribute('aria-busy')) element.removeAttribute('aria-busy');
    if(element.dataset.assets==='ready'&&!element.dataset.firstFrame) {
      element.dataset.firstFrame='ready';
      queueRoomTextures();
      previewAfter=performance.now()+90;
      performance.mark('apartment:first-frame');
      // Queue the overview only after the indoor draw has been submitted.
      // A direct click shares the same program handles.
      if(startup) {
        const generation=compileGeneration;
        setTimeout(()=>{
          if(document.hidden||generation!==compileGeneration||moving||pointer||keys.size||dirty||state.mode!=='interior'||
            state.room!=='living'||state.compareAspect||state.measure||prefetchIntent||
            preparingViews.has(overviewKey)||navigator.scheduling?.isInputPending?.()) return;
          startup.overview();
        });
      }
      const deadline=performance.now()+90;
      if(startup) window.requestIdleCallback?.(function bind(idle) {
        if(performance.now()>deadline||moving||pointer||keys.size||dirty||state.room!=='living'||prefetchIntent||
          navigator.scheduling?.isInputPending?.()) return;
        if(idle.timeRemaining()<5||startup.prime()) window.requestIdleCallback(bind);
      });
    }
    dirty=false;
    if(!moving) {
      queueTurnWarmup();
      queueKitchen();
      queuePreview();
    }
  }
  function frame(now) {
    if(!element.dataset.assets) {
      dirty=false;
      return;
    }
    const elapsed=previous===0?1/60:(now-previous)/1000;
    const dt=Math.min(.050,elapsed);
    previous=now;
    damping=controls.enabled&&controls.update();
    if(activeCamera===interior&&keys.size) {
      const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
      const side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      if(forward||side) {
        const speed=1.49*dt/(forward&&side?Math.SQRT2:1);
        moveInside((Math.cos(angles.y)*side-Math.sin(angles.y)*forward)*speed,
          (-Math.sin(angles.y)*side-Math.cos(angles.y)*forward)*speed);
      }
      const yaw=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
      const pitch=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
      if(yaw||pitch) changeLook(yaw*1.45*dt,pitch*1.45*dt);
    }
    const indoors=activeCamera===interior;
    if(indoors&&lookChanged) {
      interior.quaternion.setFromEuler(angles);
      lookChanged=false;
    }
    if(indoors&&(!previousPosition.equals(interior.position)||
      !previousRotation.equals(interior.quaternion)||previousFov!==interior.fov)) {
      trackInteriorPose();
      lastMotion=now;
      invalidate();
    }
    const gestureHeld=pointer?.moved||keys.size>0;
    const nextMoving=indoors&&(now-lastMotion<settleDelay||(moving&&gestureHeld));
    setMoving(nextMoving);
    if(!dirty) return;
    if(moving) {
      previewAfter=now+140;
      // Normal refresh jitter must not throttle otherwise healthy rendering.
      lateFrames=elapsed>.050?lateFrames+1:0;
      if(lateFrames>=2) paceUntil=now+500;
      if(now<paceUntil&&!frameBudget.ready()) return;
    }
    const key=presetKey();
    if(!showPreset(key)) {
      if(lookPending) {
        applySceneLook(state);
        lookPending=false;
      }
      // Input may have moved the camera off the preset while the driver was
      // still linking it. Keep the latest pose and avoid a synchronous draw.
      const programKey=indoors?(key??waitingForView):overviewKey;
      if(uploading&&uploading!==programKey) uploading=undefined;
      if(programKey&&(preparingPreset(programKey,activeCamera)||uploading)) {
        waitingForView=programKey;
        dirty=false;
        return;
      }
      syncSceneTransforms();
      shadowState.update(activeCamera);
      model.setCameraView(moving?interior:undefined,!renderer.shadowMap.needsUpdate);
      const cached=indoors&&key&&supportsContactShadows&&
        presetFrames.capture(key,renderSize.x,renderSize.y,target=>drawInterior(interior,target));
      if(cached) presetFrames.show(key);
      else if(indoors) drawInterior(interior);
      else renderer.render(scene,activeCamera);
      shadowState.retain();
      if(key&&!cached) presetFrames.save(key,renderSize.x,renderSize.y);
      // Allocate motion buffers on the first overview, off the initial
      // indoor loading path and before the return gesture needs them.
      if(!indoors&&!motionTargets) sizeInteriorTargets(true);
    }
    if(moving&&now<paceUntil) frameBudget.submit();
    finishFrame();
  }
  const startup=parallelCompile&&supportsContactShadows
    ? prelink(renderer,interior,assets.hints):null;
  requestFrame();
  return {update,zoom,setMeasure,prefetch,prefetchOverview};
}
