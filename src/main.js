import { activeLayout as layout, rooms, roomById, viewpoints } from './plan.js';
import { startViewer,createRenderer } from './viewer.js';
import { selectedStyle } from './catalog.js';
import { mountCatalog } from './catalog-ui.js';
import { drawPlan } from './mini-plan.js';
import { designs } from './interiors.js';
import { referenceSets } from './reference-sets.js';

const references=referenceSets[layout.referenceSet];
const {photos,extraLabels,videoLabels,defaultAlt,video,extra}=references??{};
const stamp=frame=>'0'+Math.floor(frame/60)+':'+String(frame%60).padStart(2,'0');
const layers={furniture:'showFurniture',cabinetry:'showCabinetry',structure:'showStructure','labels-toggle':'showLabels'};
const state={mode:'interior',table:'pulled',room:layout.defaultRoom,style:selectedStyle(layout,new URL(location.href)),shot:null,compare:false,showFurniture:true,showCabinetry:true,
  showStructure:false,showLabels:true,measure:false};
const dom=Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
const {scene,viewer:stage,labels,'room-shots':shots,'source-dialog':dialog}=dom;
const modes=[...stage.querySelectorAll('[data-mode]')];
const touch=matchMedia('(pointer: coarse)');
const icon=name=>'<i class="ph ph-'+name+'" aria-hidden="true"></i>';
const set=(node,key,value)=>{if(node[key]!==value) node[key]=value;};
const press=(node,value)=>{if(node.ariaPressed!==String(value)) node.ariaPressed=String(value);};
const create=(parent,tag,attrs={},text)=>{
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if(text!==undefined) node.textContent=text;
  parent.append(node);
  return node;
};
let viewer, source, selected, selectedTable, compassAngle, labelPositionDirty=true;
const selectOnPlan=drawPlan(dom['mini-plan'],layout);
const markers=rooms.map(({id,icon:mark,name,label})=>{
  const attrs={'data-room':id};
  const button=create(dom['room-list'],'button',{type:'button',...attrs});
  button.innerHTML=icon(mark);
  button.append(name);
  const marker=create(labels,'button',{type:'button',class:'room-label',tabindex:-1,hidden:'',...attrs},name);
  return {id,label,button,marker};
});
mountCatalog(dom,state,style=>{
  state.style=style;
  if(state.shot==='sideboard'&&!designs.includes(style)) state.shot=null;
  update();
});
scene.addEventListener('design-error',()=>{
  dom['style-list'].querySelector('[data-style=modern]').click();
  dom['finish-note'].textContent='方案加载失败，已返回样板间。请检查离线文件是否完整。';
  dom['room-dialog'].showModal();
});
dom.reference.hidden=dom['compare-button'].hidden=!references;


// Reference photos follow the critical model data in the offline file.
function showPhoto(image,file) {
  if(image.dataset.file===file) return;
  image.dataset.file=file;
  function reveal() {
    if(image.dataset.file===file)
      image.src='data:image/jpeg;base64,'+document.getElementById('photo-'+file).textContent;
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',reveal,{once:true});
  else reveal();
}
function currentSource(room,shot) {
  if(!references||!room||shot?.reference===false) return;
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
  const room=roomById[id], designed=designs.includes(state.style);
  const arranging=designed&&id==='dining';
  let views=viewpoints[id]??[];
  let note=room?.note??layout.overviewNote;
  if(arranging) {
    note=state.table==='pulled'
      ?'餐边柜深 45 厘米，两把椅子相对摆放。桌面外拉 12 厘米、向客厅移 8 厘米后，仍嵌入 16.5 厘米。椅背与厨房半岛相距约 40 至 42 厘米。'
      :state.table==='nested'
      ?'餐边柜沿厨房与卧室过道之间的短墙布置。柜宽 1.49 米、深 45 厘米，桌面嵌入 28.5 厘米。桌边距厨房台面约 61 厘米，椅子收好后椅背离台面仅约 32 至 34 厘米，建议现场试坐。'
      :'餐桌长边顺着东墙，两把椅子与卡座相对。入户一侧设 45 厘米深的餐边柜。';
    const titles={bench:'餐桌全景','chair-detail':'入户视角','place-settings':'厨房视角','tabletop-detail':'桌面细节'};
    views=views.map(view=>({...view,label:titles[view.id]??view.label}));
    views.splice(1,0,{id:'sideboard',label:'餐边柜',reference:false});
  }
  if(designed&&id==='living') {
    views=views.map(v=>v.id==='console-detail'?{...v,label:'背景墙细节'}:v);
    note='客厅开间约 5 米，南侧连通阳台，北侧通往餐厅和卧室过道。';
  }
  const shot=views.find(item=>item.id===state.shot)??views[0];
  dom['table-layout'].hidden=!arranging;
  for(const button of dom['table-layout'].children) press(button,button.dataset.table===state.table);
  const table=designed?state.table:undefined;
  if(selected?.id!==id||selectedTable!==table) {
    selectOnPlan(id,table);
    selectedTable=table;
  }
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
    'plan-note':!!references&&plan&&!measure&&!designed,'room-reference':!!source,'reference-frame':!!source,
    'overview-note':!interior||!views.length,compare:comparing,'room-shots':interior&&views.length>0};
  for(const [id,visible] of Object.entries(visibility)) set(dom[id],'hidden',!visible);
  const texts={'room-title':room?.name??'全屋布局','scene-title':room?.name??'全屋',
    'info-title':room?.name??layout.title,'room-note':note,
    'overview-note':note,
    'scene-type':interior?'':plan?'俯视布局':'轴测模型',
    'help-text':measure?'在户型内点两处 · 第三次点击重测':interior
      ? (touch.matches?'拖动看向四周 · 按加减缩放':'拖动看向四周 · WASD 移动 · 滚轮缩放')
      : plan?'拖动平移 · 滚轮或双指缩放':touch.matches?'单指旋转 · 双指平移和缩放':'拖动旋转 · 滚轮缩放 · 右键平移'};
  for(const [id,text] of Object.entries(texts)) set(dom[id],'textContent',text);
  if(comparing) showFrame('compare');
  const shotKey=(id??'')+(designed?'-design':'');
  if(shots.dataset.room!==shotKey) {
    shots.dataset.room=shotKey;
    shots.replaceChildren();
    for(const view of views) {
      const button=create(shots,'button',{type:'button','data-shot':view.id,title:view.label});
      button.innerHTML=icon('camera');
      button.append(view.label);
    }
  }
  for(const button of shots.children) press(button,button.dataset.shot===shot?.id);
  Object.assign(scene.dataset,{view:mode,table:state.table,measuring:String(measure)});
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
  if(mode==='interior'&&!state.room) state.room=layout.defaultRoom;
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
function showFrame(scope) {
  const image=dom[scope+'-image'];
  showPhoto(image,source.image);
  image.alt=roomById[state.room].name+source.label;
  dom[scope+'-caption'].textContent=source.label;
  dom[scope+'-time'].textContent=source.stamp;
  Object.assign(image.dataset,{room:state.room,source:source.key});
}
function showSource(tab,frame) {
  for(const key of ['plan','video','extra']) {
    press(dom[key+'-tab'],tab===key);
    set(dom['source-'+key],'hidden',tab!==key);
  }
  if(tab==='plan') return showPhoto(dom['plan-image'],references.plan);
  const host=dom['source-'+tab];
  if(!host.childElementCount) {
    const entries=tab==='video'?Object.keys(video).sort((a,b)=>a-b)
      .map(key=>[key,video[key],videoLabels[key]??rooms.find(room=>room.frame===Number(key))?.name??'原视频',stamp(Number(key))])
      : [...Object.entries(photos).map(([key,photo])=>[key,...photo,true]),
        ...Object.entries(extra).map(([key,image])=>[key,image,extraLabels[key],stamp(Number(key))])];
    for(const [key,image,title,meta,wide] of entries) {
      const figure=create(host,'figure',{'data-frame':key,...(wide?{class:'source-photo'}:{})});
      showPhoto(create(figure,'img',{alt:title}),image);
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
  'compare-button':toggleComparison,'reference-frame':()=>{dom['room-dialog'].close();toggleComparison();},
  help:()=>dom['help-dialog'].showModal(),
  'room-info':()=>{ if(source) showFrame('reference'); dom['room-dialog'].showModal(); },
  fullscreen,reference:()=>openSource('plan'),
  'room-reference':()=>{if(source) openSource(source.tab,source.key);},

  measure:()=>{
    state.measure=!state.measure;
    if(state.measure) {state.mode='plan';state.room=state.shot=null;state.compare=false;}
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
  const target=event.target.closest('button,#mini-plan .map-room');
  if(!target) return;
  const {room,shot,mode,camera,table}=target.dataset;
  if(target.classList.contains('close-button')) target.closest('dialog').close();
  else if(table) {
    if(state.table===table) return;
    const changeLayout=(state.table==='long')!==(table==='long');
    state.table=table;
    if(changeLayout) {
      state.shot=null;
      state.compare=false;
    }
    update({reframe:changeLayout&&state.mode==='interior'});
  }
  else if(room) chooseRoom(room);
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
  if(event.key!=='Escape'||document.querySelector('dialog[open]')) return;
  if(stage.classList.contains('is-expanded')) {stage.classList.remove('is-expanded');fullscreenLabel();}
  else if(state.measure) {clearMeasure();update();}
});
async function initViewer() {
  try {
    const renderer=createRenderer();
    await new Promise(resolve=>setTimeout(resolve,0));
    viewer=startViewer({renderer,element:scene,onPick:chooseRoom,onMeasure:measureStatus,onFrame:placeLabels});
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
// Yield between creating the WebGL context and preparing the scene.
initViewer();
