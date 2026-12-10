import { rooms, roomById, outline, walls, viewpoints } from './plan.js';
import { startViewer } from './viewer.js';
import entryFrame from './media/frame-10.jpg';
import nicheFrame from './media/frame-11.jpg';
import suiteDoorFrame from './media/frame-65.jpg';
import suiteMirrorFrame from './media/frame-68.jpg';
import diningFrame from './media/frame-14.jpg';
import kitchenFrame from './media/frame-17.jpg';
import livingFrame from './media/frame-30.jpg';
import balconyFrame from './media/frame-41.jpg';
import hallFrame from './media/frame-47.jpg';
import bathFrame from './media/frame-49.jpg';
import studyFrame from './media/frame-53.jpg';
import bedFrame from './media/frame-57.jpg';
import suiteFrame from './media/frame-66.jpg';
import primaryFrame from './media/frame-82.jpg';
import primaryDoorFrame from './media/frame-92.jpg';

import photoLiving from './media/ref-living-room.jpg';
import photoWall from './media/ref-tv-wall.jpg';
import alt7 from './media/alt-7.jpg';
import alt10 from './media/alt-10.jpg';
import alt16 from './media/alt-16.jpg';
import alt18 from './media/alt-18.jpg';
import alt19 from './media/alt-19.jpg';
import alt21 from './media/alt-21.jpg';
import alt22 from './media/alt-22.jpg';
import alt25 from './media/alt-25.jpg';
import alt26 from './media/alt-26.jpg';
import diningChairs from './media/frame-24-5.jpg';
import diningNear from './media/frame-25.jpg';
import alt29 from './media/alt-29.jpg';
import alt30 from './media/alt-30.jpg';
import alt32 from './media/alt-32.jpg';
import alt33 from './media/alt-33.jpg';
import alt34 from './media/alt-34.jpg';
import alt36 from './media/alt-36.jpg';
import alt37 from './media/alt-37.jpg';
import alt38 from './media/alt-38.jpg';
import alt39 from './media/alt-39.jpg';
import alt41 from './media/alt-41.jpg';
import alt426 from './media/alt-42-6.jpg';
import alt43 from './media/alt-43.jpg';
import alt52 from './media/alt-52.jpg';
import alt46 from './media/alt-46.jpg';
import alt54 from './media/alt-54.jpg';
import alt55 from './media/alt-55.jpg';
import alt57 from './media/alt-57.jpg';
import alt59 from './media/alt-59.jpg';
import alt63 from './media/alt-63.jpg';
import alt58 from './media/alt-58.jpg';
import alt61 from './media/alt-61.jpg';
import alt64 from './media/alt-64.jpg';

const photos={
  living:{image:photoLiving,label:'客厅实拍',filename:'img_20261205_155945.HEIC'},
  wall:{image:photoWall,label:'电视背景墙实拍',filename:'IMG_7195.JPG'},
};
const alternative={
  7:[alt7,'玄关'],10:[alt10,'厨房'],16:[alt16,'客厅'],18:[alt18,'阳台单椅与边几'],19:[alt19,'阳台'],21:[alt21,'沙发旁书柜与绿植'],22:[alt22,'客餐厅反向'],
  25:[alt25,'餐厅与长凳'],26:[alt26,'餐桌与靠墙长凳'],29:[alt29,'公卫门口看过道'],30:[alt30,'卧室过道'],32:[alt32,'公卫门口'],33:[alt33,'公卫镜柜和淋浴'],34:[alt34,'公卫'],36:[alt36,'多功能房和主卧门口'],37:[alt37,'多功能房'],38:[alt38,'多功能房挂衣区'],39:[alt39,'多功能房地台'],41:[alt41,'次卧窗边卧榻'],43:[alt43,'次卧与书桌'],46:[alt46,'主卧与主卫入口'],
  52:[alt52,'主卧床品'],54:[alt54,'主卧玻璃展柜'],55:[alt55,'展柜与窗角陈列近景'],57:[alt57,'南窗坐榻'],58:[alt58,'主卧床头'],59:[alt59,'主卫外墙饰面'],61:[alt61,'主卧过道'],63:[alt63,'过道挂画'],64:[alt64,'主卫'],
  42.6:[alt426,'次卧画桌与靠门窄开放格'],
};
const roomAlternative={entry:7,kitchen:10,dining:25,balcony:19,study:37,bed:43,bath:34,suite:64};

const references = {
  10:entryFrame,11:nicheFrame,14:diningFrame,17:kitchenFrame,24.5:diningChairs,25:diningNear,30:livingFrame,41:balconyFrame,47:hallFrame,49:bathFrame,
  53:studyFrame,57:bedFrame,65:suiteDoorFrame,66:suiteFrame,68:suiteMirrorFrame,82:primaryFrame,92:primaryDoorFrame,
};
const videoLabels = {11:'玄关柜开放格',17:'厨房正面与闭合百叶',24.5:'两把餐椅和长凳',25:'餐厅桌面与吊灯',47:'从餐厅看卧室过道',57:'次卧百叶升起时的卧榻',65:'主卫门口',68:'主卫镜柜收纳',92:'主卧门套与过道对面的挂衣区'};
const $ = selector=>document.querySelector(selector);
const $$ = selector=>[...document.querySelectorAll(selector)];
const icon = name=>'<i class="ph ph-'+name+'" aria-hidden="true"></i>';
const state={mode:'interior',room:'living',shot:null,compare:false,showFurniture:true,showCabinetry:true,showStructure:false,showLabels:true,measure:false};
const element=$('#scene');
const viewerElement=$('#viewer');
const roomList=$('#room-list');
const labelHost=$('#labels');
const dialog=$('#source-dialog');
const frames=$('#source-video');
const supplement=$('#source-extra');
const touch=matchMedia('(pointer: coarse)');
let viewer;

const buttons={};
const markers={};
const mapRooms={};
for(const room of rooms) {
  const button=document.createElement('button');
  button.type='button';
  button.innerHTML=icon(room.icon)+room.name;
  button.addEventListener('click',()=>chooseRoom(room.id));
  roomList.append(button);
  buttons[room.id]=button;

  const marker=document.createElement('button');
  marker.type='button';
  marker.className='room-label';
  marker.textContent=room.name;
  marker.tabIndex=-1;
  marker.hidden=true;
  marker.addEventListener('click',()=>chooseRoom(room.id));
  labelHost.append(marker);
  markers[room.id]=marker;
}

const namespace='http://www.w3.org/2000/svg';
function svg(tag,attributes,parent) {
  const result=document.createElementNS(namespace,tag);
  for(const [key,value] of Object.entries(attributes)) result.setAttribute(key,value);
  parent.append(result);
  return result;
}
const map=svg('svg',{viewBox:'-1.9 -.75 15 12.0','aria-hidden':'true'},$('#mini-plan'));
const polygon=points=>points.map(point=>point.join(',')).join(' ');
svg('polygon',{points:polygon(outline),fill:'#dfe4d4'},map);
for(const room of rooms) {
  const area=svg('polygon',{points:polygon(room.shape),class:'map-room'},map);
  area.addEventListener('click',()=>chooseRoom(room.id));
  mapRooms[room.id]=area;
  svg('text',{x:room.label[0],y:room.label[1]+.15},map).textContent=room.name;
}
for(const wall of walls) {
  if(wall.kind==='door'||wall.kind==='balcony-upper') continue;
  svg('line',{x1:wall.x1,y1:wall.z1,x2:wall.x2,y2:wall.z2,class:'map-wall '+(['window','sliding','kitchen-track','rail','interior-window'].includes(wall.kind)?'map-window':'')},map);
}
svg('text',{x:11.23,y:.61},map).textContent='N';
svg('path',{d:'M11.23 .79 L10.98 1.41 L11.23 1.25 L11.48 1.41 Z',fill:'#6b785d'},map);

function timestamp(frame) { return '0'+Math.floor(frame/60)+':'+String(frame%60).padStart(2,'0'); }
function currentSource() {
  const room=roomById[state.room];
  if(!room) return null;
  const list=viewpoints[room.id]??[];
  const shot=list.find(item=>item.id===state.shot)??list[0];
  if(shot?.reference===false) return null;
  if(shot?.photo) {
    const {image,label}=photos[shot.photo];
    return {image,label,tab:'extra',key:shot.photo,stamp:'',aspect:4/3};
  }
  const alt=shot?.alt??(!shot?.video&&roomAlternative[room.id]);
  if(alt){
    return {image:alternative[alt][0],label:'补充视频',tab:'extra',key:String(alt),stamp:timestamp(alt),aspect:9/16};
  }
  const frame=shot?.video??room.frame;
  return frame?{image:references[frame],label:'原视频',tab:'video',key:String(frame),stamp:timestamp(frame),aspect:9/16}:null;
}
function updateRoomShots(room) {
  const host=$('#room-shots');
  const list=viewpoints[room?.id]??[];
  host.hidden=state.mode!=='interior'||!list.length;
  if(!list.length) {
    host.replaceChildren();
    return;
  }
  if(host.dataset.room!==room.id||host.childElementCount!==list.length) {
    host.dataset.room=room.id;
    host.replaceChildren();
    for(const shot of list) {
      const button=document.createElement('button');
      button.type='button';
      button.dataset.shot=shot.id;
      button.textContent=shot.label;
      button.addEventListener('click',()=>{
        state.shot=shot.id;
        update({reframe:true});
      });
      host.append(button);
    }
  }
  const active=state.shot??list[0].id;
  for(const button of host.children) pressed(button,button.dataset.shot===active);
}
function pressed(button,value) {
  const next=String(value);
  if(button.getAttribute('aria-pressed')!==next) button.setAttribute('aria-pressed',next);
}
function updateUI() {
  const room=roomById[state.room];
  for(const item of rooms) {
    const selected=state.room===item.id;
    pressed(buttons[item.id],selected);
    markers[item.id].classList.toggle('is-selected',selected);
    mapRooms[item.id].classList.toggle('is-active',selected);
  }
  pressed($('#overview'),!state.room);
  $$('[data-mode]').forEach(button=>pressed(button,button.dataset.mode===state.mode));
  pressed($('#furniture'),state.showFurniture);
  pressed($('#cabinetry'),state.showCabinetry);
  pressed($('#structure'),state.showStructure);
  pressed($('#labels-toggle'),state.showLabels);
  pressed($('#measure'),state.measure);
  $('#structure-legend').hidden=!state.showStructure;
  labelHost.hidden=state.measure||!state.showLabels||state.mode==='interior';
  $('#room-title').textContent=room?.name??'全屋布局';
  $('#room-note').textContent=room?.note??'入口连着厨房和餐厅，客厅向阳台展开。经中部过道可进入三个房间及公卫，主卧带独立卫生间。';
  const source=currentSource();
  $('#room-reference').hidden=!source;
  updateRoomShots(room);
  $('#scene-title').textContent=room?.name??'全屋';
  $('#scene-type').textContent=state.mode==='interior'?'3D 样板间':state.mode==='plan'?'俯视布局':'轴测模型';
  $('#plan-note').hidden=state.mode!=='plan'||state.measure;
  $('#reference-frame').hidden=!source;
  $('#mini-plan').hidden=state.mode==='interior'&&Boolean(source);
  if(source) {
    const image=$('#reference-image');
    if(image.src!==source.image) image.src=source.image;
    image.alt=(room?.name??'')+source.label;
    image.dataset.room=room.id;
    image.dataset.source=source.key;
    $('#reference-caption').textContent=source.label;
    $('#reference-time').textContent=source.stamp;
  }
  const comparing=state.compare&&state.mode==='interior'&&Boolean(source);
  pressed($('#compare-button'),comparing);
  $('#compare-button').disabled=!source;
  $('#compare').hidden=!comparing;
  viewerElement.classList.toggle('is-comparing',comparing);
  state.compareAspect=comparing?source.aspect:undefined;
  if(comparing) {
    const image=$('#compare-image');
    if(image.src!==source.image) image.src=source.image;
    image.alt=(room?.name??'')+source.label;
    $('#compare-caption').textContent=source.label;
    $('#compare-time').textContent=source.stamp;
  }
  element.dataset.view=state.mode;
  element.dataset.measuring=String(state.measure);
  $('#help-text').textContent=state.measure
    ? '在户型内点两处 · 第三次点击重测'
    : state.mode==='interior' ? (touch.matches?'拖动看向四周 · 按加减缩放':'拖动看向四周 · WASD 移动 · 滚轮缩放')
      : state.mode==='plan' ? '拖动平移 · 滚轮或双指缩放'
        : touch.matches?'单指旋转 · 双指平移和缩放':'拖动旋转 · 滚轮缩放 · 右键平移';
}
function update(options={}) {
  updateUI();
  viewer?.update(state,options);
}
function chooseRoom(id) {
  if(state.room!==id) state.shot=null;
  state.room=id;
  if(state.mode==='interior'&&!id) state.mode='orbit';
  closeMeasure();
  update({reframe:true});
}
function chooseMode(mode) {
  if(mode!=='plan') closeMeasure();
  if(mode!=='interior') state.compare=false;
  state.mode=mode;
  if(mode==='interior'&&!state.room) state.room='living';
  update({reframe:true});
}
function closeMeasure() {
  if (!state.measure) return;
  state.measure=false;
  viewer?.setMeasure(false);
}
function measureStatus(count,distance) {
  const readout=$('#measure-readout');
  readout.hidden=!state.measure;
  readout.textContent=count===2?('水平距离 ≈ '+distance.toFixed(2)+' m')
    :count===1?'选择第二个测量点':'选择第一个测量点';
}

const needle=$('#compass-needle');
function placeLabels(project,angle) {
  needle.style.transform='rotate('+angle+'rad)';
  for(const room of rooms) {
    const marker=markers[room.id];
    const [x,y,z]=project(room.label[0],state.mode==='plan'?1.38:1.12,room.label[1]);
    const visible=state.showLabels&&!state.measure&&state.mode!=='interior'
      &&(!state.room||state.room===room.id)
      &&Math.abs(x)<.90&&Math.abs(y)<.83&&Math.abs(z)<1;
    marker.hidden=!visible;
    if(visible) {
      marker.style.left=(x*.5+.5)*100+'%';
      marker.style.top=(.5-y*.5)*100+'%';
    }
  }
}

try {
  viewer=startViewer({element,onPick:chooseRoom,onMeasure:measureStatus,onFrame:placeLabels});
} catch(error) {
  console.error(error);
  $('#viewer-fallback').hidden=false;
  $$('[data-mode], [data-camera], .layers button').forEach(button=>button.disabled=true);
}
update();
$('#overview').addEventListener('click',()=>{
  state.mode=state.mode==='plan'?'plan':'orbit';
  state.compare=false;
  chooseRoom(null);
});
function toggleComparison() {
  if(!currentSource()) return;
  state.compare=!state.compare;
  if(state.compare) {
    chooseMode('interior');
  } else {
    update();
  }
}
$('#compare-button').addEventListener('click',toggleComparison);
$('#reference-frame').addEventListener('click',toggleComparison);
$$('[data-mode]').forEach(button=>button.addEventListener('click',()=>chooseMode(button.dataset.mode)));
$$('[data-camera]').forEach(button=>button.addEventListener('click',()=>{
  const cmd=button.dataset.camera;
  if(cmd==='reset') {
    if(state.measure) viewer?.setMeasure(true);
    update({reframe:true});
  } else {
    viewer?.zoom(cmd==='in'?1:-1);
  }
}));
for(const [selector,key] of [['#furniture','showFurniture'],['#cabinetry','showCabinetry'],['#structure','showStructure'],['#labels-toggle','showLabels']]){
  $(selector).addEventListener('click',()=>{state[key]=!state[key];update();});
}
$('#measure').addEventListener('click',()=>{
  state.measure=!state.measure;
  if(state.measure) {state.mode='plan';state.room=null;}
  viewer?.setMeasure(state.measure);
  update({reframe:true});
});

function fullscreenLabel() {
  const enabled=document.fullscreenElement===viewerElement||viewerElement.classList.contains('is-expanded');
  const button=$('#fullscreen');
  const label=enabled?'退出全屏':'全屏查看';
  button.title=label;
  button.setAttribute('aria-label',label);
  button.innerHTML=icon(enabled?'corners-in':'corners-out');
}
$('#fullscreen').addEventListener('click',async()=>{
  if(document.fullscreenElement===viewerElement) {
    await document.exitFullscreen();
  } else if(viewerElement.classList.contains('is-expanded')){
    viewerElement.classList.remove('is-expanded');
  } else {
    try {
      await viewerElement.requestFullscreen();
    } catch {
      viewerElement.classList.add('is-expanded');
    }
  }
  fullscreenLabel();
});
document.addEventListener('fullscreenchange',fullscreenLabel);
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||dialog.open) return;
  if(viewerElement.classList.contains('is-expanded')) {
    viewerElement.classList.remove('is-expanded');
    fullscreenLabel();
  } else if(state.measure) {
    closeMeasure();
    update();
  }
});

function sourceFigure(container,key,uri,title,meta,wide=false) {
  const figure=document.createElement('figure');
  figure.dataset.frame=key;
  figure.classList.toggle('source-photo',wide);
  const image=document.createElement('img');
  image.src=uri;
  image.alt=title;
  const caption=document.createElement('figcaption');
  caption.textContent=title+(meta?' · '+meta:'');
  figure.append(image,caption);
  container.append(figure);
}
function showSource(tab,frame) {
  pressed($('#plan-tab'),tab==='plan');
  pressed($('#video-tab'),tab==='video');
  pressed($('#extra-tab'),tab==='extra');
  $('#source-plan').hidden=tab!=='plan';
  frames.hidden=tab!=='video';
  supplement.hidden=tab!=='extra';
  if(tab==='plan') return;
  const host=tab==='video'?frames:supplement;
  if(!host.childElementCount&&tab==='video') {
    for(const [key,image] of Object.entries(references).sort(([a],[b])=>Number(a)-Number(b))) {
      const frame=Number(key);
      const label=videoLabels[frame]??rooms.find(room=>room.frame===frame)?.name??'原视频';
      sourceFigure(host,key,image,label,timestamp(frame));
    }
  }
  if(!host.childElementCount&&tab==='extra') {
    for(const [key,photo] of Object.entries(photos))
      sourceFigure(host,key,photo.image,photo.label,photo.filename,true);
    for(const [key,[image,label]] of Object.entries(alternative))
      sourceFigure(host,key,image,label,timestamp(Number(key)));
  }
  for(const figure of host.children) figure.classList.toggle('frame-focus',figure.dataset.frame===frame);
  if(frame) requestAnimationFrame(()=>host.querySelector('.frame-focus')?.scrollIntoView({block:'nearest'}));
}
function openSource(tab,frame) {
  showSource(tab,frame);
  dialog.showModal();
}
$('#reference').addEventListener('click',()=>openSource('plan'));
$('#room-reference').addEventListener('click',()=>{
  const source=currentSource();
  if(source) openSource(source.tab,source.key);
});
$('#source-close').addEventListener('click',()=>dialog.close());
$('#plan-tab').addEventListener('click',()=>showSource('plan'));
$('#video-tab').addEventListener('click',()=>showSource('video'));

$('#extra-tab').addEventListener('click',()=>showSource('extra'));
