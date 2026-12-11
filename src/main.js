import { rooms, roomById, outline, walls, viewpoints } from './plan.js';
import { startViewer } from './viewer.js';
import video from 'frames:frame:10,11,14,17,24.5,25,30,41,47,49,53,57,65,66,68,82,92';
import extra from 'frames:alt:7,10,16,18,19,21,22,25,26,29,30,32,33,34,36,37,38,39,41,42.6,43,46,52,54,55,57,58,59,61,63,64';
import livingPhoto from './media/ref-living-room.jpg';
import wallPhoto from './media/ref-tv-wall.jpg';

const photos={
  living:[livingPhoto,'客厅实拍','img_20261205_155945.HEIC'],
  wall:[wallPhoto,'电视背景墙实拍','IMG_7195.JPG'],
};
const extraLabels={
  7:'玄关',10:'厨房',16:'客厅',18:'阳台单椅与边几',19:'阳台',21:'沙发旁书柜与绿植',22:'客餐厅反向',
  25:'餐厅与长凳',26:'餐桌与靠墙长凳',29:'公卫门口看过道',30:'卧室过道',
  32:'公卫门口',33:'公卫镜柜和淋浴',34:'公卫',36:'多功能房和主卧门口',37:'多功能房',38:'多功能房挂衣区',39:'多功能房地台',
  41:'次卧窗边卧榻',43:'次卧与书桌',46:'主卧与主卫入口',52:'主卧床品',54:'主卧玻璃展柜',55:'展柜与窗角陈列近景',
  57:'南窗坐榻',58:'主卧床头',59:'主卫外墙饰面',61:'主卧过道',63:'过道挂画',64:'主卫',42.6:'次卧画桌与靠门窄开放格',
};
const videoLabels={11:'玄关柜开放格',17:'厨房正面与闭合百叶',24.5:'两把餐椅和长凳',25:'餐厅桌面与吊灯',47:'从餐厅看卧室过道',57:'次卧百叶升起时的卧榻',65:'主卫门口',68:'主卫镜柜收纳',92:'主卧门套与过道对面的挂衣区'};
const defaultAlt={entry:7,kitchen:10,dining:25,balcony:19,study:37,bed:43,bath:34,suite:64};
const stamp=frame=>'0'+Math.floor(frame/60)+':'+String(frame%60).padStart(2,'0');
const layers={furniture:'showFurniture',cabinetry:'showCabinetry',structure:'showStructure','labels-toggle':'showLabels'};
const state={mode:'interior',room:'living',shot:null,compare:false,showFurniture:true,showCabinetry:true,
  showStructure:false,showLabels:true,measure:false};
const dom=Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
const {scene,viewer:stage,labels,'room-shots':shots,'source-dialog':dialog}=dom;
const modes=[...stage.querySelectorAll('[data-mode]')];
const touch=matchMedia('(pointer: coarse)');
const icon=name=>'<i class="ph ph-'+name+'" aria-hidden="true"></i>';
const set=(node,key,value)=>{if(node[key]!==value) node[key]=value;};
const press=(node,value)=>{if(node.ariaPressed!==String(value)) node.ariaPressed=String(value);};
const create=(parent,tag,attrs={},text,svg=false)=>{
  const node=svg?document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if(text!==undefined) node.textContent=text;
  parent.append(node);
  return node;
};
const map=create(dom['mini-plan'],'svg',{viewBox:'-1.9 -.75 15 12.0','aria-hidden':'true'},undefined,true);
const mapNode=(tag,attrs,text)=>create(map,tag,attrs,text,true);
const poly=shape=>shape.map(point=>point.join(',')).join(' ');
mapNode('polygon',{points:poly(outline),fill:'#dfe4d4'});
const markers=rooms.map(({id,icon:mark,name,shape,label})=>{
  const attrs={'data-room':id};
  const button=create(dom['room-list'],'button',{type:'button',...attrs});
  button.innerHTML=icon(mark)+name;
  const marker=create(labels,'button',{type:'button',class:'room-label',tabindex:-1,hidden:'',...attrs},name);
  const area=mapNode('polygon',{points:poly(shape),class:'map-room',...attrs});
  mapNode('text',{x:label[0],y:label[1]+.15},name);
  return {id,label,button,marker,area};
});
for(const {kind,x1,x2,z1,z2} of walls) {
  if(!['door','balcony-upper'].includes(kind)) mapNode('line',{x1,y1:z1,x2,y2:z2,class:'map-wall '+
    (['window','sliding','kitchen-track','rail','interior-window'].includes(kind)?'map-window':'')});
}
mapNode('text',{x:11.23,y:.61},'N');
mapNode('path',{d:'M11.23 .79 L10.98 1.41 L11.23 1.25 L11.48 1.41 Z',fill:'#6b785d'});

let viewer, source, selected, compassAngle, labelPositionDirty=true;
function currentSource(room,shot) {
  if(!room||shot?.reference===false) return;
  if(shot?.photo) {
    const [image,label]=photos[shot.photo];
    return {image,label,tab:'extra',key:shot.photo,stamp:'',aspect:4/3};
  }
  const alt=shot?.alt??(!shot?.video&&defaultAlt[room.id]);
  const frame=alt||shot?.video||room.frame;
  if(frame) return {image:(alt?extra:video)[frame],label:alt?'补充视频':'原视频',
    tab:alt?'extra':'video',key:String(frame),stamp:stamp(frame),aspect:9/16};
}
function update(options) {
  const {room:id,mode,compare,measure,showLabels,showStructure}=state;
  const room=roomById[id], views=viewpoints[id]??[], shot=views.find(item=>item.id===state.shot)??views[0];
  const interior=mode==='interior', plan=mode==='plan';
  source=currentSource(room,shot);
  const comparing=compare&&interior&&!!source;
  state.compareAspect=comparing?source.aspect:undefined;
  // Only the old and new room receive selection updates.
  if(selected?.id!==id) {
    const next=markers.find(mark=>mark.id===id);
    for(const mark of [selected,next].filter(Boolean)) {
      const active=mark===next;
      press(mark.button,active);
      mark.marker.classList.toggle('is-selected',active);
      mark.area.classList.toggle('is-active',active);
    }
    selected=next;
  }
  press(dom.overview,!id);
  modes.forEach(button=>press(button,button.dataset.mode===mode));
  for(const [id,key] of Object.entries(layers)) press(dom[id],state[key]);
  press(dom.measure,measure);
  press(dom['compare-button'],comparing);
  set(dom['compare-button'],'disabled',!source);
  stage.classList.toggle('is-comparing',comparing);
  const visibility={labels:!measure&&showLabels&&!interior,'structure-legend':showStructure,
    'plan-note':plan&&!measure,'room-reference':!!source,'reference-frame':!!source,
    'mini-plan':!(interior&&source),compare:comparing,'room-shots':interior&&views.length>0};
  for(const [id,visible] of Object.entries(visibility)) set(dom[id],'hidden',!visible);
  const texts={'room-title':room?.name??'全屋布局','scene-title':room?.name??'全屋',
    'room-note':room?.note??'入口连着厨房和餐厅，客厅向阳台展开。经中部过道可进入三个房间及公卫，主卧带独立卫生间。',
    'scene-type':interior?'3D 样板间':plan?'俯视布局':'轴测模型',
    'help-text':measure?'在户型内点两处 · 第三次点击重测':interior
      ? (touch.matches?'拖动看向四周 · 按加减缩放':'拖动看向四周 · WASD 移动 · 滚轮缩放')
      : plan?'拖动平移 · 滚轮或双指缩放':touch.matches?'单指旋转 · 双指平移和缩放':'拖动旋转 · 滚轮缩放 · 右键平移'};
  for(const [id,text] of Object.entries(texts)) set(dom[id],'textContent',text);
  for(const scope of [source&&'reference',comparing&&'compare'].filter(Boolean)) {
    const image=dom[scope+'-image'];
    set(image,'src',source.image);
    set(image,'alt',room.name+source.label);
    set(dom[scope+'-caption'],'textContent',source.label);
    set(dom[scope+'-time'],'textContent',source.stamp);
    if(scope==='reference') Object.assign(image.dataset,{room:id,source:source.key});
  }
  if(shots.dataset.room!==(id??'')) {
    shots.dataset.room=id??'';
    shots.replaceChildren();
    for(const view of views) create(shots,'button',{type:'button','data-shot':view.id},view.label);
  }
  for(const button of shots.children) press(button,button.dataset.shot===shot?.id);
  Object.assign(scene.dataset,{view:mode,measuring:String(measure)});
  labelPositionDirty=true;
  viewer?.update(state,options);
}
function measureStatus(count,distance) {
  dom['measure-readout'].hidden=!state.measure;
  dom['measure-readout'].textContent=count===2?'水平距离 ≈ '+distance.toFixed(2)+' m':
    count===1?'选择第二个测量点':'选择第一个测量点';
}
function clearMeasure() {
  if(state.measure) { state.measure=false; viewer?.setMeasure(false); }
}
function chooseRoom(id) {
  if(state.room!==id) state.shot=null;
  state.room=id;
  if(state.mode==='interior'&&!id) state.mode='orbit';
  clearMeasure();
  update({reframe:true});
}
function chooseMode(mode) {
  if(mode!=='plan') clearMeasure();
  if(mode!=='interior') state.compare=false;
  if(mode==='interior'&&!state.room) state.room='living';
  state.mode=mode;
  update({reframe:true});
}
function placeLabels(project,angle) {
  if(compassAngle!==angle) {
    compassAngle=angle;
    dom['compass-needle'].style.transform='rotate('+angle+'rad)';
  }
  if(labels.hidden&&!labelPositionDirty) return;
  labelPositionDirty=false;
  for(const {id,marker,label} of markers) {
    if(labels.hidden||(state.room&&state.room!==id)) { set(marker,'hidden',true); continue; }
    const [x,y,z]=project(label[0],state.mode==='plan'?1.38:1.12,label[1]);
    const visible=Math.abs(x)<.90&&Math.abs(y)<.83&&Math.abs(z)<1;
    set(marker,'hidden',!visible);
    if(visible) Object.assign(marker.style,{left:(x*.5+.5)*100+'%',top:(.5-y*.5)*100+'%'});
  }
}
function showSource(tab,frame) {
  for(const key of ['plan','video','extra']) {
    press(dom[key+'-tab'],tab===key);
    set(dom['source-'+key],'hidden',tab!==key);
  }
  if(tab==='plan') return;
  const host=dom['source-'+tab];
  if(!host.childElementCount) {
    const entries=tab==='video'?Object.keys(video).sort((a,b)=>a-b)
      .map(key=>[key,video[key],videoLabels[key]??rooms.find(room=>room.frame===Number(key))?.name??'原视频',stamp(Number(key))])
      : [...Object.entries(photos).map(([key,photo])=>[key,...photo,true]),
        ...Object.entries(extra).map(([key,image])=>[key,image,extraLabels[key],stamp(Number(key))])];
    for(const [key,image,title,meta,wide] of entries) {
      const figure=create(host,'figure',{'data-frame':key,...(wide?{class:'source-photo'}:{})});
      create(figure,'img',{src:image,alt:title});
      create(figure,'figcaption',{},title+' · '+meta);
    }
  }
  for(const figure of host.children) figure.classList.toggle('frame-focus',figure.dataset.frame===frame);
  if(frame) requestAnimationFrame(()=>host.querySelector('.frame-focus')?.scrollIntoView({block:'nearest'}));
}
const openSource=(tab,frame)=>{showSource(tab,frame);dialog.showModal();};
function fullscreenLabel() {
  const enabled=document.fullscreenElement===stage||stage.classList.contains('is-expanded');
  const button=dom.fullscreen, label=enabled?'退出全屏':'全屏查看';
  button.title=button.ariaLabel=label;
  button.innerHTML=icon(enabled?'corners-in':'corners-out');
}
async function fullscreen() {
  if(document.fullscreenElement===stage) await document.exitFullscreen();
  else if(stage.classList.contains('is-expanded')) stage.classList.remove('is-expanded');
  else {
    try { await stage.requestFullscreen(); }
    catch { stage.classList.add('is-expanded'); }
  }
  fullscreenLabel();
}
function toggleComparison() {
  if(!source) return;
  state.compare=!state.compare;
  if(state.compare) chooseMode('interior');
  else update();
}
const actions={
  overview:()=>{if(state.mode!=='plan') state.mode='orbit';state.compare=false;chooseRoom(null);},
  'compare-button':toggleComparison,'reference-frame':toggleComparison,
  fullscreen,reference:()=>openSource('plan'),
  'room-reference':()=>{if(source) openSource(source.tab,source.key);},
  'source-close':()=>dialog.close(),
  measure:()=>{
    state.measure=!state.measure;
    if(state.measure) {state.mode='plan';state.room=null;}
    viewer?.setMeasure(state.measure);
    update({reframe:true});
  },
};
for(const tab of ['plan','video','extra']) actions[tab+'-tab']=()=>showSource(tab);
for(const [id,key] of Object.entries(layers)) actions[id]=()=>{state[key]=!state[key];update();};
function prefetchButton(event) {
  const button=event.target.closest?.('#room-list [data-room], #room-shots [data-shot], #overview, [data-mode=orbit]');
  if(!button||button.contains(event.relatedTarget)) return;
  if(button===dom.overview||button.dataset.mode==='orbit') viewer?.prefetchOverview();
  else if(button.dataset.room) viewer?.prefetch(button.dataset.room);
  else viewer?.prefetch(state.room,button.dataset.shot);
}
document.addEventListener('pointerover',prefetchButton,{passive:true});
document.addEventListener('focusin',prefetchButton);
document.addEventListener('click',event=>{
  const target=event.target.closest('button,[data-room].map-room');
  if(!target) return;
  const {room,shot,mode,camera}=target.dataset;
  if(room) chooseRoom(room);
  else if(shot) {state.shot=shot;update({reframe:true});}
  else if(mode) chooseMode(mode);
  else if(camera==='reset') {
    if(state.measure) viewer?.setMeasure(true);
    update({reframe:true});
  } else if(camera) viewer?.zoom(camera==='in'?1:-1);
  else if(Object.hasOwn(actions,target.id)) actions[target.id]();
});
document.addEventListener('fullscreenchange',fullscreenLabel);
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||dialog.open) return;
  if(stage.classList.contains('is-expanded')) {stage.classList.remove('is-expanded');fullscreenLabel();}
  else if(state.measure) {clearMeasure();update();}
});
function initViewer() {
  try {
    viewer=startViewer({element:scene,onPick:chooseRoom,onMeasure:measureStatus,onFrame:placeLabels});
    if(state.measure) viewer.setMeasure(true);
    viewer.update(state);
  } catch(error) {
    console.error(error);
    scene.removeAttribute('aria-busy');
    dom['viewer-fallback'].hidden=false;
    document.querySelectorAll('[data-mode], [data-camera], .layers button').forEach(button=>button.disabled=true);
  }
}
for(const {button} of markers) press(button,false);
update();
// Paint the shell and working room controls before starting WebGL.
if(document.hidden) setTimeout(initViewer,0);
else requestAnimationFrame(()=>setTimeout(initViewer,0));
