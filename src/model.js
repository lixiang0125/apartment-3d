import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { height, outline, rooms, walls, structuralBays } from './plan.js';
import { batchFittings, fitStaticBounds, hiddenByWall } from './render-batches.js';

// Skip PBR work whose contribution is identically zero. In particular, the
// stock rectangle-light code samples the LTC tables before testing its plane.
const physicalLighting=T.ShaderChunk.lights_physical_pars_fragment
  .replace('vec2 uv = LTC_Uv( normal, viewDir, roughness );',`
    if (dot(cross(rectCoords[1] - rectCoords[0], rectCoords[3] - rectCoords[0]),
      position - rectCoords[0]) < 0.0) return;
    vec2 uv = LTC_Uv( normal, viewDir, roughness );
  `)
  .replace('vec3 irradiance = dotNL * directLight.color;',`
    if (all(equal(directLight.color, vec3(0.0)))) return;
    #ifdef USE_CLEARCOAT
      if (dotNL == 0.0 && dot(geometryClearcoatNormal, directLight.direction) <= 0.0) return;
    #else
      if (dotNL == 0.0) return;
    #endif
    vec3 irradiance = dotNL * directLight.color;
  `);
T.ShaderChunk.lights_physical_pars_fragment=physicalLighting;

function addAreaLightSheen(shader) {
  // Three's rectangle lights evaluate GGX and diffuse, but omit fabric sheen.
  // Integrate the light's projected area and sample its sheen across its width.
  const diffuse = 'reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );';
  const lighting = physicalLighting.replace(diffuse, `
    vec3 formFactor = LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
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
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', lighting);
}

const standard = (color, options={}) => new T.MeshStandardMaterial({color,roughness:.82,...options});
// Main cameras include this layer; floor and mirror reflection cameras do not.
const detailLayer=1;
const detailSize=.22;
const shadowCasterSize=.30;
const P = {
  slab:standard('#675e55'), wall:standard('#dcd7cc'), cap:standard('#ddd4c8'),
  structure:standard('#788052'), bay:standard('#a6b18a'),
  hardware:standard('#272a2b',{metalness:.3}), screen:standard('#282e2b',{roughness:.35}),
  controlPanel:standard('#2d2e2a',{metalness:.22,roughness:.29}),
  glass:standard('#ccdce0',{transparent:true,opacity:.11,depthWrite:false,roughness:.23,side:T.DoubleSide}),
  rail:standard('#c1d7d9',{transparent:true,opacity:.81,depthWrite:false,roughness:.42,side:T.DoubleSide}),
  trim:standard('#c9c1b5'), walnut:standard('#77604f'), metal:standard('#a29478',{metalness:.55}),
  entryDoor:standard('#574337',{roughness:.63}), foyerJoinery:standard('#a89e90',{roughness:.58}),
  primaryEntry:standard('#aea18f',{roughness:.73}),
  ceiling:standard('#e6e3dc',{side:T.DoubleSide,emissive:'#d9d5ca',emissiveIntensity:.29}),
  planDoor:new T.MeshBasicMaterial({color:'#5d554a',depthTest:false}),
  planDoorArc:new T.LineBasicMaterial({color:'#4a443b',depthTest:false,transparent:true,opacity:.9}),
};

function slabGeometry(points, thickness=0) {
  const shape = new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
  const geo = thickness
    ? new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false})
    : new T.ShapeGeometry(shape);
  return geo.rotateX(-Math.PI/2);
}

function slab(parent, points, y, material, thickness=0) {
  const object = new T.Mesh(slabGeometry(points,thickness),material);
  object.position.y = y;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

const geometries = new Map();
function box(parent,x,y,z,w,h,d,material,r=0) {
  const key = [w,h,d,r].join(',');
  if (!geometries.has(key)) {
    const geo = r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d);
    geometries.set(key,geo);
  }
  const object=new T.Mesh(geometries.get(key),material);
  object.position.set(x,y,z);
  object.castShadow = !material.transparent;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function group(parent,x=0,z=0,angle=0) {
  const object = new T.Group();
  object.position.set(x,0,z);
  object.rotation.y=angle;
  parent.add(object);
  return object;
}

function makeWall(parent,part) {
  const {x1,z1,x2,z2,kind,sill=0,top=2.20,thickness} = part;
  const host=group(parent,(x1+x2)/2,(z1+z2)/2,-Math.atan2(z2-z1,x2-x1));
  const length=Math.hypot(x2-x1,z2-z1);
  const material = P.wall;
  const segments=[];
  const livingSlider=kind==='sliding'&&z1>8;
  function bulk(low,high,trim=true) {
    const mesh=box(host,0,.5,0,length+.014,1,thickness,material);
    const cap=trim ? box(host,0,0,0,length+.018,.025,thickness+.003,P.cap) : undefined;
    segments.push({mesh,cap,low,high});
  }
  const solid = kind==='wall'||kind==='structure';
  if (solid) bulk(0,height);
  else {
    if(sill>0&&kind!=='balcony-upper') bulk(0,sill,kind!=='rail');
    if(kind!=='rail') bulk(top,height,false);
  }
  let opening;
  let panes;
  let span;
  let stiles=[];
  let header;
  if(kind==='kitchen-track') {
    opening=group(host);
    box(opening,0,top-.019,0,length,.037,.108,P.hardware,.005);
    for(const z of [-.024,.024]) box(opening,0,top-.040,z,length-.004,.006,.012,P.screen);
    return {segments,opening,kind};
  }
  if (!solid) {
    opening=group(host);
    if (kind==='door') {
      const flushEntry=part.doorId==='primary';
      const jamb=flushEntry?P.primaryEntry:P.walnut;
      [-1,1].forEach(sign=>box(opening,sign*(length/2-.022),top/2,0,.044,top,.15,jamb));
      box(opening,0,top,0,length,.058,.15,jamb);
      if(!part.withLeaf) return {segments,opening,kind,doorId:part.doorId};
      const hinge=part.hinge;
      const leafMaterial=flushEntry?P.primaryEntry:z1===0?P.entryDoor:P.foyerJoinery;
      const leafHeight=flushEntry?top-.047:2.08;
      const hinged=group(opening,hinge*(length/2-.034),0,part.angle);
      box(hinged,-hinge*(length-.07)/2,leafHeight/2,0,length-.07,leafHeight,.038,leafMaterial,.009);
      for(const side of [-1,1]) {
        const edge=-hinge*(length-.15);
        if(z1===0) {
          box(hinged,edge,1.106,side*.031,.058,.355,.032,P.hardware,.009);
          box(hinged,edge-hinge*.028,1.084,side*.056,.036,.197,.034,P.screen,.007);
          box(hinged,edge,1.227,side*.051,.043,.083,.013,P.controlPanel,.004);
        } else {
          box(hinged,-hinge*(length-.19),1.00,side*.028,.083,.019,.024,P.metal,.004);
          box(hinged,edge,1.00,side*.025,.016,.119,.014,P.hardware,.003);
        }
      }
    } else {
      const count = kind==='balcony-upper'?2:Math.max(1,Math.round(length / (kind==='rail'?1.58:1.15)));
      const paneMaterial = kind==='rail'?P.rail:P.glass;
      panes = box(opening,0,0,0,length-.03,1,.025,paneMaterial);
      box(opening,0,sill+.025,0,length,.035,.082,P.hardware);
      header = box(opening,0,0,0,length,.052,kind==='rail'?.086:.070,P.hardware);
      const stops=part.stops??Array.from({length:count+1},(_,index)=>index/count);
      for(const stop of stops) {
        stiles.push(box(opening,length*(stop-.5),0,0,kind==='balcony-upper'?.013:.035,1,.054,P.hardware));
      }
      span = top-sill;
    }
  }
  return {segments,opening,panes,span,stiles,header,kind,sill,top,livingSlider,
    entryDoor:kind==='door'&&z1===0,doorId:part.doorId,finish:part.finish};
}

function addPlanDoor(parent,part) {
  const {x1,z1,x2,z2,hinge,angle}=part;
  const length=Math.hypot(x2-x1,z2-z1);
  const host=group(parent,(x1+x2)/2,(z1+z2)/2,-Math.atan2(z2-z1,x2-x1));
  host.position.y=.379;
  const hingeX=hinge*(length/2-.034);
  const leafLength=length-.07;
  const leaf=group(host,hingeX,0,angle);
  const leafMesh=box(leaf,-hinge*leafLength/2,0,0,leafLength,.008,.032,P.planDoor);
  leafMesh.renderOrder=20;
  const points=[];
  const steps=Math.max(8,Math.ceil(Math.abs(angle)/Math.PI*48));
  for(let step=0;step<=steps;step++) {
    const current=angle*step/steps;
    points.push(new T.Vector3(
      hingeX-hinge*leafLength*Math.cos(current),
      .004,
      hinge*leafLength*Math.sin(current),
    ));
  }
  const arc=new T.Line(new T.BufferGeometry().setFromPoints(points),P.planDoorArc);
  arc.renderOrder=20;
  host.add(arc);
}


const reflectionTargets=new WeakSet();
const mirrorRefreshFrames=16;

function addMirror(mesh, drawWhileMoving) {
  const display=mesh.userData.mirrorFinish==='display';
  const appliance=mesh.userData.mirrorFinish==='appliance';
  const shower=mesh.userData.mirrorFinish==='shower';
  const surface=Reflector.ReflectorShader;
  let vertexShader=surface.vertexShader;
  let fragmentShader=surface.fragmentShader;
  if(appliance) fragmentShader=fragmentShader.replace('vec4( blendOverlay( base.rgb, color ), 1.0 )',
    'vec4(mix(vec3(0.012), base.rgb, 0.20), 1.0)');
  if(display||shower) {
    const varyings='varying vec4 vUv; varying vec3 glassPoint; varying vec3 glassNormal;';
    vertexShader=vertexShader.replace('varying vec4 vUv;',varyings)
      .replace('vUv = textureMatrix', `
        glassPoint = (modelMatrix * vec4(position, 1.0)).xyz;
        glassNormal = normalize(mat3(modelMatrix) * normal);
        vUv = textureMatrix`);
    const reflectance=display?'0.08 + 0.88 * pow(edge, 1.55)':'0.075 + 0.19 * pow(edge, 2.7)';
    fragmentShader=fragmentShader.replace('varying vec4 vUv;',varyings)
      .replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',`
        float edge = 1.0 - clamp(abs(dot(normalize(cameraPosition - glassPoint),normalize(glassNormal))), 0.0, 1.0);
        gl_FragColor = vec4(base.rgb, ${reflectance});`);
  }
  const reflector=new Reflector(mesh.geometry,{
    color:display?0x9fa7ae:0xc9c7c2,
    clipBias:.003,textureWidth:shower?384:512,textureHeight:448,multisample:shower?1:4,
    shader:{...surface,vertexShader,fragmentShader},
  });
  const target=reflector.getRenderTarget();
  reflectionTargets.add(target);
  const drawReflection=reflector.onBeforeRender.bind(reflector);
  reflector.onBeforeRender=(renderer,scene,camera,...args)=>{
    if(reflectionTargets.has(renderer.getRenderTarget())) return;
    drawWhileMoving(camera,moving=>{
      target.samples=moving?0:shower?1:4;
      target.setSize(moving?160:shower?384:512,moving?140:448);
      drawReflection(renderer,scene,camera,...args);
    });
  };
  if(display||shower) {
    reflector.material.transparent=true;
    reflector.material.depthWrite=false;
  }
  if(display) {
    // The fallback glass remains visible in the dollhouse without a second render pass.
    mesh.material.transmission=0;
    mesh.material.opacity=.23;
    mesh.material.transparent=true;
    mesh.material.depthWrite=false;
    mesh.material.needsUpdate=true;
  }
  reflector.name=mesh.name;
  reflector.position.copy(mesh.position);
  reflector.quaternion.copy(mesh.quaternion);
  reflector.scale.copy(mesh.scale);
  if(display||shower) reflector.renderOrder=mesh.renderOrder+1;
  mesh.parent.add(reflector);
  return {mesh,reflector,shower,room:mesh.userData.mirrorRoom};
}

export function createApartment(scene, loadModel) {
  const roomGroups=[];
  const culled=[];
  let movingCamera, cullingEnabled, renderStep=0;
  const lastEye=new T.Vector3(NaN,NaN,NaN);

  function setCameraView(camera, step, allowCulling) {
    movingCamera=camera;
    renderStep=step;
    const enabled=Boolean(camera&&allowCulling);
    // A drag changes the quaternion every frame, not the eye position or
    // which rooms can be hidden behind structural walls.
    if(cullingEnabled===enabled&&(!enabled||lastEye.equals(camera.position))) return;
    cullingEnabled=enabled;
    if(enabled) lastEye.copy(camera.position);
    culled.length=0;
    for(const {node,bounds,lights} of roomGroups) {
      node.visible=!enabled||lights.some(light=>light.visible)||
        !hiddenByWall(bounds,camera.position);
      if(!node.visible) culled.push(node);
    }
  }

  function mirrorRefresh(offset) {
    return (camera,draw)=>{
      if(!movingCamera) {
        draw(false);
      } else if(camera===movingCamera&&(renderStep+offset)%mirrorRefreshFrames===0) {
        for(const room of culled) room.visible=true;
        try {
          draw(true);
        } finally {
          for(const room of culled) room.visible=false;
        }
      }
    };
  }

  const shell=group(scene);
  slab(shell,outline,-.265,P.slab,.26);
  slab(shell,outline,-.012,P.trim,.013);
  const picking=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
  const surfaces=rooms.map(room=>{
    const mesh=slab(shell,room.shape,.007,picking);
    mesh.userData.room=room.id;
    return mesh;
  });

  const selected=standard('#bfc68f',{transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide});
  const selections=rooms.map(room=>{
    const marker=slab(shell,room.shape,.017,selected);
    marker.userData.room=room.id;
    marker.visible=false;
    return marker;
  });
  const ceiling=slab(shell,outline,height,P.ceiling);
  const bays=structuralBays.map(([x1,z1,x2,z2,top])=>
    box(shell,(x1+x2)/2,top/2,(z1+z2)/2,x2-x1,top,z2-z1,P.trim));
  const wallModels=walls.map(wall=>makeWall(shell,wall));
  const planDoors=group(shell);
  for(const wall of walls.filter(part=>part.kind==='door')) addPlanDoor(planDoors,wall);
  planDoors.visible=false;
  const entryOpening=wallModels.find(wall=>wall.entryDoor)?.opening;
  const balconyOpenings=wallModels.filter(wall=>wall.finish==='balcony-front');
  const roomWindows=wallModels.filter(wall=>wall.finish==='secondary-window'||wall.finish==='study-window');
  const roomDoors=wallModels.filter(wall=>wall.doorId);
  const kitchenTracks=wallModels.filter(wall=>wall.kind==='kitchen-track');
  let fittedEntryDoor=false;
  let fittedBalconyFront=false;
  let fittedKitchenTrack=false;
  const fittedWindows=new Set();
  const fittedDoors=new Set();
  const layers=new Map();
  const mirrors=[];
  const roomPreviews=[];
  const shotAlternates=[];
  const roomLights=[];
  let settings;

  function setSpotShadow(light) {
    light.castShadow=true;
    light.shadow.mapSize.set(1024,1024);
    light.shadow.camera.near=.12;
    light.shadow.camera.far=light.distance;
    light.shadow.normalBias=.009;
    light.shadow.bias=-.00012;
  }

  function syncFittings() {
    cullingEnabled=undefined;
    if(!settings) return;
    const {mode,room,shot,showFurniture,showCabinetry,compareAspect}=settings;
    const interior=mode==='interior';
    if(entryOpening) entryOpening.visible=interior&&!fittedEntryDoor;
    if(interior&&fittedBalconyFront) for(const wall of balconyOpenings) wall.opening.visible=false;
    for(const {opening,finish} of roomWindows) opening.visible=!(interior&&fittedWindows.has(finish));
    for(const {opening,doorId} of roomDoors) opening.visible=interior&&!fittedDoors.has(doorId);
    for(const {opening} of kitchenTracks) opening.visible=interior&&!fittedKitchenTrack;
    const visibility={
      moveable:showFurniture,
      fixed:showCabinetry,
      interior,
      'interior-fixed':interior&&showCabinetry,
      floor:true,
    };
    for(const [layer,node] of layers) node.visible=visibility[layer];
    for(const {room:id,mesh,reflector,shower} of mirrors) {
      reflector.visible=interior&&showCabinetry&&(id===room||(!shower&&room==='hall'&&id==='suite'));
      mesh.visible=shower||!reflector.visible;
    }
    for(const mesh of roomPreviews) mesh.visible=interior&&mesh.userData.roomPreview===room;
    const looksIntoLiving=(room==='kitchen'&&shot==='peninsula')||
      (room==='dining'&&(shot==='place-settings'||shot==='chair-detail'));
    for(const alternate of shotAlternates) {
      const {hideForShot,onlyForShot,shotRoom,referenceOnly}=alternate.userData;
      const neutralCove=shotRoom==='living'&&looksIntoLiving;
      const useReference=!referenceOnly||(interior&&compareAspect);
      const visibleShot=neutralCove?'wall':room===shotRoom&&useReference?shot:undefined;
      alternate.visible=onlyForShot?visibleShot===onlyForShot:visibleShot!==hideForShot;
    }
    for(const light of roomLights) {
      light.visible=interior&&(light.userData.room===room||light.userData.adjacentRoom===room||
        (looksIntoLiving&&light.userData.livingDaylight));
      const {boostShot, boostFactor, baseIntensity}=light.userData;
      if(boostShot) light.intensity=baseIntensity*(light.userData.room===room&&shot===boostShot?boostFactor:1);
    }
  }

  const ready=loadModel.then(buffer=>new GLTFLoader().parseAsync(buffer,'')).then(({scene:fittings})=>{
    const mirrorSurfaces=[];
    const lightMounts=[];
    const size=new T.Vector3();
    fittings.updateMatrixWorld(true);
    fittings.traverse(node=>{
      if(node.userData.layer) layers.set(node.userData.layer,node);
      if(node.userData.entryDoor) fittedEntryDoor=true;
      if(node.userData.balconyFront) fittedBalconyFront=true;
      if(node.userData.kitchenTrack) fittedKitchenTrack=true;
      if(node.userData.windowFinish) fittedWindows.add(node.userData.windowFinish);
      if(node.userData.doorId) fittedDoors.add(node.userData.doorId);
      if(node.userData.hideForShot||node.userData.onlyForShot) shotAlternates.push(node);
      if(node.userData.mirrorRoom) mirrorSurfaces.push(node);
      if(node.isLight&&node.userData.nativeOnly) {
        node.visible=false;
      } else if(node.isSpotLight&&node.userData.spotPower!==undefined) {
        const {lightingRoom,spotPower,spotRange,spotShadow}=node.userData;
        node.userData.room=lightingRoom;
        node.intensity=spotPower;
        node.distance=spotRange;
        node.visible=false;
        if(spotShadow) setSpotShadow(node);
        roomLights.push(node);
      } else if(node.userData.lightingRoom) {
        lightMounts.push(node);
      }
      if(node.userData.roomPreview) {
        node.visible=false;
        roomPreviews.push(node);
      }
      if(node.isPointLight&&node.userData.pointPower!==undefined) {
        node.intensity=node.userData.pointPower;
        node.distance=node.userData.pointRange;
      }
      if(node.isMesh) {
        if(Number.isFinite(node.userData.renderOrder)) node.renderOrder=node.userData.renderOrder;
        const materials=Array.isArray(node.material)?node.material:[node.material];
        if(!node.geometry.boundingBox) node.geometry.computeBoundingBox();
        node.geometry.boundingBox.getSize(size);
        const worldSize=Math.max(size.x,size.y,size.z)*node.matrixWorld.getMaxScaleOnAxis();
        const opaque=materials.every(material=>!material.transparent);
        if(worldSize<detailSize) node.layers.set(detailLayer);
        node.castShadow=Boolean(node.userData.shadowOpaque)||
          (!node.userData.noShadow&&opaque&&worldSize>=shadowCasterSize);
        node.receiveShadow=!node.userData.roomPreview;
        for(const material of materials){
          if(material.transmission>0&&!node.userData.mirrorRoom) {
            const transmission=material.transmission;
            material.transmission=0;
            material.transparent=true;
            material.opacity=Math.min(material.opacity,1-transmission*.84);
            material.depthWrite=false;
            material.needsUpdate=true;
          }
          if(material.transparent) material.depthWrite=false;
          if(material.map) material.map.anisotropy=8;
          if(node.userData.pileSurface) {
            if(material.sheen>0) material.onBeforeCompile=addAreaLightSheen;
            for(const map of [material.normalMap,material.roughnessMap,material.sheenColorMap,material.anisotropyMap]) {
              if(map) map.anisotropy=8;
            }
          }
          if(node.userData.roomPreview) material.toneMapped=false;
        }
      }
    });
    if(lightMounts.length) RectAreaLightUniformsLib.init();
    for(const mount of lightMounts) {
      const {areaColor,areaIntensity,areaSize,lightingRoom,adjacentLightingRoom,windowShadow,boostShot,boostFactor}=mount.userData;
      const setBoost=(light,baseIntensity)=>{
        if(boostShot) Object.assign(light.userData,{boostShot,boostFactor,baseIntensity});
      };
      const light=new T.RectAreaLight(areaColor,areaIntensity,...areaSize);
      // The Blender mount's local -Z is local -Y after glTF axis conversion.
      light.rotation.x=-Math.PI/2;
      light.userData.room=lightingRoom;
      if(adjacentLightingRoom) light.userData.adjacentRoom=adjacentLightingRoom;
      light.userData.livingDaylight=lightingRoom==='living'&&Boolean(windowShadow);
      setBoost(light,areaIntensity);
      light.visible=false;
      mount.add(light);
      roomLights.push(light);
      if(windowShadow) {
        const [intensity,angle,distance]=windowShadow;
        const key=new T.SpotLight(areaColor,intensity,distance,T.MathUtils.degToRad(angle),.48,2);
        key.name=mount.name+' shadow';
        key.userData.room=lightingRoom;
        key.userData.livingDaylight=light.userData.livingDaylight;
        setBoost(key,intensity);
        key.target.position.y=-1;
        key.visible=false;
        setSpotShadow(key);
        mount.add(key,key.target);
        roomLights.push(key);
      }
    }
    for(const node of mirrorSurfaces) mirrors.push(addMirror(node,mirrorRefresh(mirrors.length)));
    if(['moveable','fixed','interior','interior-fixed','floor'].some(layer=>!layers.has(layer))) {
      throw new Error('Blender scene is missing a layer');
    }
    scene.add(fittings);
    fittings.updateMatrixWorld(true);
    for(const layer of layers.values()) {
      for(const node of layer.children) {
        if(!node.userData.room) continue;
        batchFittings(node);
        const lights=[];
        node.traverse(object=>{ if(object.isLight) lights.push(object); });
        roomGroups.push({node,lights,bounds:new T.Box3().setFromObject(node)});
      }
    }
    fitStaticBounds(fittings);
    syncFittings();
  });

  function configure(next, windowShadows) {
    settings=next;
    const {mode,room,showStructure}=next;
    const interior=mode==='interior';
    const cut=interior?height:mode==='plan'?.36:1.11;
    ceiling.visible=interior;
    ceiling.castShadow=windowShadows;
    planDoors.visible=mode==='plan';
    syncFittings();
    bays.forEach(bay=>bay.material=showStructure?P.bay:P.trim);
    selections.forEach(mesh=>mesh.visible=!interior&&mesh.userData.room===room);
    for(const wall of wallModels) {
      const {kind,segments,opening,panes,stiles,header,span,sill,livingSlider,finish}=wall;
      const structural=showStructure&&kind==='structure';
      for(const {mesh,cap,low,high} of segments) {
        const above=Math.min(cut,high);
        mesh.visible=above>low;
        mesh.scale.y=Math.max(.001,above-low);
        mesh.position.y=(above+low)/2;
        mesh.material=structural?P.structure:P.wall;
        if(cap) {
          cap.visible=mesh.visible&&!interior;
          cap.position.y=above;
          cap.material=structural?P.structure:P.cap;
        }
      }
      if(!panes) continue; // Fitted doors and tracks are handled by syncFittings.
      if(interior&&(fittedWindows.has(finish)||(fittedBalconyFront&&finish==='balcony-front'))) {
        opening.visible=false;
        continue;
      }
      const openingHeight=Math.min(span,(interior||kind==='rail'?height:cut+.19)-sill);
      opening.visible=openingHeight>.075&&(kind==='balcony-upper'?interior:!(interior&&livingSlider));
      panes.scale.y=Math.max(.001,openingHeight);
      panes.position.y=sill+openingHeight/2;
      for(const stile of stiles) {
        stile.scale.y=panes.scale.y;
        stile.position.y=panes.position.y;
      }
      header.position.y=sill+openingHeight;
    }
  }
  function setCeilingLook(color, emissive, intensity) {
    ceiling.material.color.set(color);
    ceiling.material.emissive.set(emissive);
    ceiling.material.emissiveIntensity=intensity;
  }
  function withPreviewMirrors(draw) {
    const active=mirrors.filter(mirror=>mirror.reflector.visible);
    for(const mirror of active) {
      // Preview reflection targets cannot replace the frames that a live
      // drag reuses. The off-screen camera gets independent targets.
      mirror.preview??=addMirror(mirror.mesh,(_camera,render)=>render(false)).reflector;
      mirror.reflector.visible=false;
      mirror.preview.visible=true;
      mirror.preview.updateMatrixWorld(true);
    }
    try {
      return draw();
    } finally {
      for(const mirror of active) {
        mirror.preview.visible=false;
        mirror.reflector.visible=true;
      }
    }
  }
  return {surfaces,configure,setCameraView,setCeilingLook,withPreviewMirrors,ready};
}
