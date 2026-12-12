import { activeLayout as layout, layouts } from './plan.js';
import { layoutLink, selectedStyle } from './catalog.js';
import { finishes } from './finishes.js';
import { drawPlan } from './mini-plan.js';
import modern from './media/interiors/modern-thumb.jpg';
import french from './media/interiors/french-thumb.jpg';
import italian from './media/interiors/italian-thumb.jpg';
import luxe from './media/interiors/luxe-thumb.jpg';
import oak from './media/study-joinery-from-video.jpg';
import walnut from './media/chair-frame-from-photo.jpg';

const samples={modern,french,italian,luxe,oak,walnut};

export function mountCatalog(dom,state,onStyle) {
  const trigger=dom['layout-trigger'], menu=dom['layout-options'], styles=dom['style-list'];
  document.title=layout.title+' · 空间图鉴';
  dom.title.textContent=layout.title;
  dom.project.textContent=layout.project;
  dom['layout-meta'].textContent=(layout.concept?'轮廓约 ':'约 ')+layout.area+' m²   ·   '+layout.summary;
  const choices=layout.styles.map(id=>finishes.find(finish=>finish.id===id));
  for(const {id,name,description} of choices) {
    const button=document.createElement('button');
    button.dataset.style=id;
    button.title=(id==='oak'||id==='walnut'?'样板间材质 · ':'')+description;
    const chip=document.createElement('span');
    chip.className='sample';
    if(samples[id]) chip.style.backgroundImage='url('+samples[id]+')';
    const check=document.createElement('i');
    check.className='ph ph-check';
    check.setAttribute('aria-hidden','true');
    button.append(chip,name,check);
    styles.append(button);
  }
  function selectStyle(id) {
    const choice=choices.find(item=>item.id===id);
    dom['finish-note'].textContent=choice.name+' · '+choice.description;
    for(const button of styles.children) button.setAttribute('aria-pressed',button.dataset.style===id);
    if(id!==state.style) onStyle(id);
  }
  selectStyle(state.style);
  styles.addEventListener('click',event=>{
    const id=event.target.closest('button')?.dataset.style;
    if(!id||id===state.style) return;
    selectStyle(id);
    // Changing the query of a file: URL via replaceState is forbidden.
    const hash='#'+new URLSearchParams({style:id});
    try { history.replaceState(null,'',hash); } catch { location.hash=hash; }
  });
  window.addEventListener('hashchange',()=>selectStyle(selectedStyle(layout,new URL(location.href))));

  function closeMenu() {
    menu.hidden=true;
    trigger.setAttribute('aria-expanded','false');
  }
  function showMenu() {
    // Create the extra plan drawings only on the first explicit request.
    if(!menu.children.length) for(const plan of layouts) {
      const option=document.createElement('a');
      option.dataset.layout=plan.id;
      if(plan===layout) option.setAttribute('aria-current','page');
      const thumb=document.createElement('span'), copy=document.createElement('span');
      drawPlan(thumb,plan);
      const title=document.createElement('strong'), meta=document.createElement('small');
      title.textContent=plan.title;
      meta.textContent='约 '+plan.area+' m² · '+plan.summary;
      copy.append(title,meta);
      const check=document.createElement('i');
      check.className='ph ph-'+(plan===layout?'check-circle':'caret-right');
      check.setAttribute('aria-hidden','true');
      option.append(thumb,copy,check);
      menu.append(option);
    }
    layouts.forEach((plan,i)=>menu.children[i].href=layoutLink(plan,state.style,location.href));
    menu.hidden=false;
    trigger.setAttribute('aria-expanded','true');
  }
  trigger.addEventListener('click',()=>menu.hidden?showMenu():closeMenu());
  menu.addEventListener('click',event=>{
    const option=event.target.closest('a');
    if(option?.dataset.layout===layout.id) {
      event.preventDefault();
      closeMenu();
      trigger.focus();
    }
  });
  const dismiss=event=>{
    if(!menu.hidden&&!trigger.contains(event.target)&&!menu.contains(event.target)) closeMenu();
  };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('focusin',dismiss);
  trigger.closest('.layout-picker').addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!menu.hidden) {
      event.stopPropagation();
      closeMenu();
      trigger.focus();
    } else if(event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();
      if(menu.hidden) showMenu();
      const i=[...menu.children].indexOf(document.activeElement);
      const next=event.key==='ArrowDown'?i+1:(i<=0?menu.children.length-1:i-1);
      menu.children[next%menu.children.length].focus();
    }
  });
}
