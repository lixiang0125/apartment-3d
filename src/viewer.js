import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import landscape from './media/view-from-video.jpg';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createInteriorOutput } from './interior-output.js';
import { createPresetFrames } from './preset-frames.js';
import { createApartment } from './model.js';
import { balconySun, center, inside, livingWindowSun, outline, roomById, rooms, viewpoints } from './plan.js';
import { walkStep } from './navigation.js';

const restingReflectionSize=640;
const movingReflectionSize=160;
const floorRefreshFrames=24;
const settleDelay=140;
// Keep motion above CSS resolution on high-density displays without paying the resting cost.
const movingPixelRatio=1.35;

function createFloorReflection(floors,height) {
  const floorShapes=rooms.filter(room=>floors.includes(room.floor)).map(room=>
    new T.ShapeGeometry(new T.Shape(room.shape.map(([x,z])=>new T.Vector2(x,-z)))));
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

export function startViewer({element, onPick, onMeasure, onFrame}) {
  const renderer = new T.WebGLRenderer({antialias:true,alpha:false});
  const presetFrames=createPresetFrames(renderer);
  const parallelCompile=renderer.extensions.has('KHR_parallel_shader_compile');
  const preparingViews=new Map();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  element.append(renderer.domElement);

  const scene=new T.Scene();
  const studioColor=new T.Color('#293831');
  const daylightColor=new T.Color('#c6d9dc');
  scene.background=studioColor;
  const pmrem=new T.PMREMGenerator(renderer);
  const environment=new RoomEnvironment();
  const radiance=pmrem.fromScene(environment,.04);
  scene.environment=radiance.texture;
  scene.environmentIntensity=.49;
  environment.dispose();
  pmrem.dispose();
  const landscapeMat=new T.MeshBasicMaterial({side:T.BackSide,toneMapped:false,fog:false,color:'#edf1f0'});
  const panorama=new T.Mesh(new T.CylinderGeometry(15.8,15.8,13.4,64,1,true),landscapeMat);
  panorama.position.set(5.4,4.28,5.18);
  panorama.rotation.y=-.75;
  panorama.visible=false;
  scene.add(panorama);
  new T.TextureLoader().load(landscape,map=>{
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=T.RepeatWrapping;
    map.repeat.x=4;
    landscapeMat.map=map;
    landscapeMat.needsUpdate=true;
    presetFrames.clear();
    invalidate();
  });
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
  const ambient=new T.HemisphereLight('#f5f3ed','#8a8073',1.35);
  scene.add(ambient);
  const sun=new T.DirectionalLight('#fff2dc',2.1);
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
  const fill=new T.DirectionalLight('#d4e5e7',.61);
  fill.position.set(8,6,-9);
  scene.add(fill);

  const model=createApartment(scene);
  model.ready.then(()=>{
    element.dataset.assets='ready';
    renderer.shadowMap.needsUpdate=true;
    presetFrames.clear();
    invalidate();
  }).catch(error=>{
    element.dataset.assets='fallback';
    console.error(error);
  });
  const floorReflections={
    stone:createFloorReflection(['stone','deck'],.0098),
    tile:createFloorReflection(['tile'],.0162),
  };
  let activeFloorReflection=null;
  for(const reflection of Object.values(floorReflections)) {
    scene.add(reflection);
    const target=reflection.getRenderTarget();
    const drawReflection=reflection.onBeforeRender.bind(reflection);
    reflection.onBeforeRender=(renderer,scene,camera,...args)=>{
      if(moving&&(camera!==interior||movingFrames%floorRefreshFrames!==0)) return;
      const resolution=moving?movingReflectionSize:restingReflectionSize;
      target.samples=moving?0:2;
      target.setSize(resolution,resolution);
      drawReflection(renderer,scene,camera,...args);
    };
  }
  const exterior=new T.OrthographicCamera(-8,8,8,-8,.03,105);
  const interior=new T.PerspectiveCamera(65,1,.035,55);
  exterior.layers.enable(1);
  interior.layers.enable(1);
  const supportsContactShadows=renderer.extensions.has('EXT_color_buffer_float');
  const sceneColor=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:2,
  });
  const contactShadows=new GTAOPass(scene,interior,1,1,undefined,{
    radius:.28,thickness:.36,distanceExponent:1.5,samples:12,
  },{radius:3});
  // Use the opaque scene's depth so glass, translucent shades and reflections stay clear.
  contactShadows.setGBuffer(sceneColor.depthTexture);
  contactShadows.output=GTAOPass.OUTPUT.Off;
  const output=createInteriorOutput(contactShadows.gtaoMap,.72);
  const renderSize=new T.Vector2();
  const compileFrustum=new T.Frustum();
  const compileProjection=new T.Matrix4();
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
  let state;
  let activeCamera=exterior;
  let dirty=true;
  let previous=0;
  let pointer;
  let moving=false;
  let movingFrames=0;
  let lastMotion=-Infinity;
  const previousPosition=new T.Vector3();
  const previousRotation=new T.Quaternion();
  let previousFov;
  let preset;
  let presentUI=false;
  const keys=new Set();
  const walkKeys=['KeyW','KeyA','KeyS','KeyD'];
  const lookKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  const keyboardInput='input, textarea, select, [contenteditable], dialog';

  function invalidate() { dirty=true; }
  controls.addEventListener('change',invalidate);
  controls.addEventListener('start',invalidate);
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    presetFrames.clear();
    preparingViews.clear();
    renderer.shadowMap.needsUpdate=true;
    invalidate();
  });

  function trackInteriorPose() {
    previousPosition.copy(interior.position);
    previousRotation.copy(interior.quaternion);
    previousFov=interior.fov;
  }

  function sizeInteriorTargets() {
    renderer.getDrawingBufferSize(renderSize);
    if(!supportsContactShadows) return;
    const pixelRatio=renderer.getPixelRatio();
    const scale=moving?Math.min(1,movingPixelRatio/pixelRatio):1;
    const width=Math.max(1,Math.floor(renderSize.x*scale));
    const height=Math.max(1,Math.floor(renderSize.y*scale));
    const samples=moving?0:2;
    if(sceneColor.samples!==samples&&sceneColor.width===width&&sceneColor.height===height) sceneColor.dispose();
    sceneColor.samples=samples;
    sceneColor.setSize(width,height);
    const aoScale=moving?.31:.67;
    contactShadows.setSize(Math.ceil(width*aoScale),Math.ceil(height*aoScale));
    output.uniforms.sourceTexel.value.set(1/width,1/height);
    output.uniforms.recoverEdges.value=moving&&scale<1;
  }

  function size() {
    const {clientWidth:w,clientHeight:h}=element;
    if(!w || !h) return;
    const aspect=w/h;
    const referenceAspect=state?.compareAspect;
    const canvasWidth=referenceAspect?Math.min(w,Math.round(h*referenceAspect)):w;
    const canvasHeight=referenceAspect?Math.min(h,Math.round(w/referenceAspect)):h;
    const pixelRatio=Math.min(window.devicePixelRatio,1.7);
    if(renderer.getPixelRatio()!==pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(canvasWidth,canvasHeight,false);
    sizeInteriorTargets();
    renderer.domElement.style.width=canvasWidth+'px';
    renderer.domElement.style.height=canvasHeight+'px';
    const vertical=Math.max(7.18,7.70/aspect);
    exterior.left=-vertical*aspect;
    exterior.right=vertical*aspect;
    exterior.top=vertical;
    exterior.bottom=-vertical;
    exterior.updateProjectionMatrix();
    interior.aspect=canvasWidth/canvasHeight;
    interior.updateProjectionMatrix();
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

  function presetKey() {
    if(!state||state.measure||!preset||moving||element.dataset.assets!=='ready'||
      !preset.position.equals(activeCamera.position)||!preset.rotation.equals(activeCamera.quaternion)||
      preset.zoom!==activeCamera.zoom||preset.fov!==activeCamera.fov) return;
    const {mode,room,shot,compareAspect,showFurniture,showCabinetry,showStructure}=state;
    const aspect=activeCamera===interior?interior.aspect:exterior.right/exterior.top;
    return JSON.stringify([mode,room,shot,compareAspect,showFurniture,showCabinetry,showStructure,
      renderSize.x,renderSize.y,aspect]);
  }

  function preparingPreset(key) {
    if(!parallelCompile||!supportsContactShadows) return false;
    if(preparingViews.has(key)) return preparingViews.get(key);
    preparingViews.set(key,true);
    scene.updateMatrixWorld();
    interior.updateMatrixWorld();
    compileProjection.multiplyMatrices(interior.projectionMatrix,interior.matrixWorldInverse);
    compileFrustum.setFromProjectionMatrix(compileProjection);
    const visible=new T.Group();
    scene.traverseVisible(object=>{
      if(object.isMesh&&(!object.frustumCulled||compileFrustum.intersectsObject(object))) {
        const mesh=new T.Mesh(object.geometry,object.material);
        mesh.receiveShadow=object.receiveShadow;
        visible.add(mesh);
      }
    });
    renderer.setRenderTarget(sceneColor);
    const prepared=renderer.compileAsync(visible,interior,scene);
    renderer.setRenderTarget(null);
    function finishPreparation() {
      preparingViews.set(key,false);
      invalidate();
    }
    prepared.then(finishPreparation,finishPreparation);
    return true;
  }

  function pose() {
    const room=roomById[state.room];
    const overhead=state.mode==='plan';
    activeCamera=state.mode==='interior'?interior:exterior;
    const [x,z]=room ? room.label : center;
    if (activeCamera===interior) {
      const list=viewpoints[room.id]??[];
      const shot=list.find(item=>item.id===state.shot)??list[0];
      const eye=shot?.eye??room.eye;
      const look=shot?.look??room.look;
      const eyeHeight=shot?.eyeHeight??(room.id==='bath'||room.id==='suite'?1.52:1.59);
      interior.position.set(eye[0],eyeHeight,eye[1]);
      interior.lookAt(look[0],shot?.lookHeight??(room.id==='living'?.99:1.24),look[1]);
      if(shot?.roll&&state.compareAspect) interior.rotateZ(-T.MathUtils.degToRad(shot.roll));
      angles.setFromQuaternion(interior.quaternion);
      const defaultFov=room.id==='living'?70:element.clientWidth<500?71:61;
      const displayFov=shot?.photo&&!state.compareAspect?defaultFov:shot?.fov??defaultFov;
      interior.fov=state.compareAspect?shot?.sourceFov??displayFov:displayFov;
      interior.updateProjectionMatrix();
      trackInteriorPose();
      controls.enabled=false;
    } else {
      const target=new T.Vector3(x,overhead?0:.38,z);
      const offset=overhead?new T.Vector3(0,21,.001):new T.Vector3(7.8,14.0,15.9);
      const position=target.clone().add(offset);
      const nextZoom=room ? (['living','primary','dining'].includes(room.id)?2.10:2.48) : 1;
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
    invalidate();
  }
  function update(next, {reframe=false}={}) {
    const modeChange=state?.mode!==next.mode;
    const changedRoom=state?.room!==next.room||state?.shot!==next.shot;
    const changedFraming=state?.compareAspect!==next.compareAspect;
    const changedLayers=state?.showFurniture!==next.showFurniture||
      state?.showCabinetry!==next.showCabinetry||state?.showStructure!==next.showStructure;
    if(state&&(modeChange||changedRoom||changedFraming||changedLayers||reframe)) {
      presentUI=true;
      element.setAttribute('aria-busy','true');
    }
    state={...next};
    if(changedFraming) size();
    if(modeChange||changedRoom||changedFraming||reframe) pose();
    const indoors=next.mode==='interior';
    const balcony=indoors&&next.room==='balcony';
    const warmLiving=indoors&&next.room==='living'&&(!next.shot||next.shot==='forward');
    const mediaWall=indoors&&next.room==='living'&&(next.shot==='wall'||next.shot==='console-detail');
    const secondary=indoors&&next.room==='bed';
    const secondaryOpen=secondary&&next.shot==='window-open';
    model.configure(next,balcony||warmLiving||secondary);
    scene.background=indoors?daylightColor:studioColor;
    scene.fog.color.copy(scene.background);
    grid.visible=!indoors;
    backdrop.visible=!indoors;
    panorama.visible=indoors&&next.room!=='primary'&&next.room!=='balcony';
    panorama.position.y=next.room==='primary'||next.room==='bed'?3.12:4.28;
    const floor=roomById[next.room]?.floor;
    activeFloorReflection=indoors?(floor==='tile'?floorReflections.tile:
      floor==='stone'||floor==='deck'?floorReflections.stone:null):null;
    for(const reflection of Object.values(floorReflections)) {
      reflection.visible=reflection===activeFloorReflection;
    }
    if(activeFloorReflection) {
      activeFloorReflection.material.uniforms.polish.value=next.room==='hall'?1.35:
        next.room==='kitchen'?1.18:next.room==='bath'?1.32:next.room==='suite'?1.2:
        next.room==='living'?(mediaWall?1.18:2.0):next.room==='balcony'?1.8:1;
    }
    const bedroom=indoors&&roomById[next.room]?.floor==='bedroom';
    const study=indoors&&next.room==='study';
    const warmInterior=indoors&&['entry','kitchen','hall','bath','suite'].includes(next.room);
    model.setCeilingLook('#e6e3dc','#d9d5ca',.29);
    renderer.toneMappingExposure=bedroom?.73:warmInterior?.82:1.05;
    ambient.color.set(bedroom?'#f4e6d4':warmInterior?'#f9e8d6':'#f5f3ed');
    ambient.groundColor.set(warmLiving?'#c48c65':'#8a8073');
    ambient.intensity=bedroom?.77:warmInterior?1.00:indoors?1.24:1.35;
    sun.intensity=bedroom?.93:warmInterior?.86:indoors?1.22:2.1;
    scene.environmentIntensity=bedroom?.36:warmInterior?.39:indoors?.46:.49;
    fill.intensity=.61;
    if(warmLiving) {
      renderer.toneMappingExposure=.74;
      ambient.color.set('#ffbf8f');
      ambient.groundColor.set('#dca57c');
      ambient.intensity=.70;
      fill.intensity=.12;
      scene.environmentIntensity=.14;
      model.setCeilingLook('#ead9c8','#f0b98c',.42);
    }
    if(indoors&&next.room==='living'&&(next.shot==='reverse'||next.shot==='window-bookcase')) {
      const backlitBookcase=next.shot==='window-bookcase';
      renderer.toneMappingExposure=backlitBookcase?.77:.81;
      ambient.color.set(backlitBookcase?'#eee6d9':'#e5e9e5');
      ambient.intensity=backlitBookcase?.73:.80;
      sun.intensity=backlitBookcase?.70:.78;
      fill.intensity=backlitBookcase?.26:.34;
      scene.environmentIntensity=backlitBookcase?.29:.34;
    }
    if(study) {
      renderer.toneMappingExposure=.72;
      ambient.color.set('#f2ecd8');
      ambient.intensity=.52;
      sun.intensity=.45;
      fill.intensity=.25;
      scene.environmentIntensity=.23;
    }
    if(secondary) {
      renderer.toneMappingExposure=secondaryOpen?.82:.75;
      ambient.color.set(secondaryOpen?'#e5edf0':'#eaddd0');
      ambient.groundColor.set(secondaryOpen?'#a9a8a4':'#998a79');
      ambient.intensity=secondaryOpen?.71:.61;
      sun.intensity=secondaryOpen?.67:.17;
      fill.intensity=.24;
      scene.environmentIntensity=.25;
    }
    if(indoors&&next.room==='hall') {
      renderer.toneMappingExposure=.93;
      ambient.color.set('#f1ede7');
      ambient.intensity=1.03;
    }
    if(indoors&&next.room==='entry') {
      renderer.toneMappingExposure=.81;
      ambient.color.set('#f2d9be');
      ambient.intensity=.72;
      sun.intensity=.51;
      fill.intensity=.28;
      scene.environmentIntensity=.33;
    }
    const windowSun=balcony?balconySun:warmLiving?livingWindowSun:null;
    sun.position.set(...(windowSun?.position??[1,10,17]));
    sun.target.position.set(...(windowSun?.target??[5,0,4]));
    sun.color.set(windowSun?.color??'#fff2dc');
    if(secondary) {
      sun.position.set(6.2,8.0,16.0);
      sun.target.position.set(6.4,.10,7.40);
      sun.color.set('#dceef9');
    }
    sun.shadow.normalBias=windowSun ? .012 : .025;
    if(windowSun) sun.intensity=windowSun.intensity;
    if(balcony) {
      renderer.toneMappingExposure=.79;
      ambient.color.set('#e4ded0');
      ambient.intensity=.53;
      fill.intensity=.21;
      scene.environmentIntensity=.29;
    }
    if(indoors&&next.room==='kitchen') {
      const closedBlind=next.shot==='sink-front';
      renderer.toneMappingExposure=closedBlind?.84:next.shot==='peninsula'?.88:.80;
      ambient.color.set(closedBlind?'#eef1e9':'#eee3d1');
      ambient.intensity=closedBlind?.78:.69;
      sun.intensity=.54;
      fill.intensity=.29;
      scene.environmentIntensity=.31;
    }
    if(indoors&&(next.room==='bath'||next.room==='suite')) {
      const commonBath=next.room==='bath';
      renderer.toneMappingExposure=commonBath?.86:.83;
      ambient.color.set(commonBath?'#ffd0aa':'#eeede6');
      ambient.groundColor.set(commonBath?'#bf9176':'#a2978a');
      ambient.intensity=commonBath?.69:.71;
      sun.intensity=.43;
      fill.intensity=.30;
      scene.environmentIntensity=commonBath?.34:.39;
    }
    if(mediaWall) {
      renderer.toneMappingExposure=.87;
      ambient.color.set('#e7eef0');
      ambient.groundColor.set('#91959d');
      ambient.intensity=.89;
      sun.color.set('#e4edf7');
      sun.intensity=.78;
      fill.intensity=.37;
      scene.environmentIntensity=.32;
    }
    if(indoors&&next.room==='dining') {
      const fromKitchen=next.shot==='place-settings'||next.shot==='chair-detail';
      const tabletop=next.shot==='tabletop-detail';
      renderer.toneMappingExposure=fromKitchen?.93:tabletop?.84:.73;
      ambient.color.set(fromKitchen||tabletop?'#e3edf0':'#ecede8');
      ambient.intensity=fromKitchen||tabletop?.83:.71;
      sun.intensity=.69;
      fill.intensity=.35;
      scene.environmentIntensity=.29;
    }
    if(indoors&&next.room==='primary') {
      const closet=next.shot==='closet';
      renderer.toneMappingExposure=closet?.70:.76;
      ambient.color.set('#e7dccb');
      ambient.groundColor.set('#8e7e6b');
      ambient.intensity=.48;
      sun.position.set(17.1,10.8,19.1);
      sun.target.position.set(9.32,.24,7.17);
      sun.intensity=closet?.90:1.03;
      fill.intensity=.24;
      scene.environmentIntensity=.27;
    }
    renderer.shadowMap.needsUpdate=true;
    invalidate();
  }
  function setMeasure(flag) {
    measuring=flag;
    clearMeasure();
  }
  function clearMeasure() {
    points=[];
    disposeMeasureLine();
    onMeasure(points.length,0);
    invalidate();
  }
  function disposeMeasureLine() {
    measureGroup.clear();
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
    interior.quaternion.setFromEuler(angles);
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
  function frame(now) {
    const dt=Math.min(.050,(now-previous)/1000);
    previous=now;
    if(controls.enabled) controls.update();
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
    if(indoors&&(!previousPosition.equals(interior.position)||
      !previousRotation.equals(interior.quaternion)||previousFov!==interior.fov)) {
      trackInteriorPose();
      lastMotion=now;
      invalidate();
    }
    const nextMoving=indoors&&now-lastMotion<settleDelay;
    if(moving!==nextMoving) {
      moving=nextMoving;
      if(moving) movingFrames=0;
      for(const reflection of Object.values(floorReflections)) {
        reflection.material.uniforms.reuseReflection.value=Number(moving);
      }
      renderer.transmissionResolutionScale=moving?.5:1;
      sizeInteriorTargets();
      invalidate();
    }
    if(!dirty) return;
    const key=presetKey();
    if(presentUI) {
      presentUI=false;
      if(!key||!presetFrames.has(key)) return;
    }
    if(key&&presetFrames.show(key)) {
      activeCamera.updateMatrixWorld();
    } else {
      model.setCameraView(moving?interior:undefined,movingFrames,!renderer.shadowMap.needsUpdate);
      if(key&&indoors&&preparingPreset(key)) {
        dirty=false;
        return;
      }
      if(indoors&&supportsContactShadows) {
        renderer.setRenderTarget(sceneColor);
        renderer.render(scene,interior);
        contactShadows.render(renderer);
        output.render(renderer,null,sceneColor);
      } else {
        renderer.render(scene,activeCamera);
      }
      if(key) presetFrames.save(key,renderSize.x,renderSize.y);
    }
    if(moving) movingFrames++;
    const north=projectPoint.set(0,0,-1).applyQuaternion(activeCamera.quaternion.clone().invert());
    const compassAngle=activeCamera===interior?angles.y:Math.atan2(north.x,north.y);
    onFrame(project,compassAngle);
    if(element.hasAttribute('aria-busy')) element.removeAttribute('aria-busy');
    dirty=false;
  }
  renderer.setAnimationLoop(frame);
  return {update,zoom,setMeasure,repaint:invalidate};
}
