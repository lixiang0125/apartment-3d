// Optional furniture symbols in centimetres, traced from the furnished plan.
// A layout can reuse individual rooms without inheriting a different plan's furniture.
const symbols = {
  yunSong: {
    // Extend the floor polygon across the secondary bedroom's window seat.
    floor:{bed:[[5.10,5.58],[7.60,5.58],[7.60,9.59],[5.10,9.59]]},
    marker:{living:[2.37,8.28]},
    tables: {
      // integrated.py + hutch.py: the east end continues under the drawer bridge.
      nested: 'M321.5 278H366.5V427H321.5Z M321.5 326.9H366.5 M321.5 421.9H366.5 '+
        'M189 331.4H350V409.4H189Z M233.25 331.4V322Q233.25 303 255.25 303T277.25 322V331.4 '+
        'M233.25 409.4V419Q233.25 437.8 255.25 437.8T277.25 419V409.4',
      pulled: 'M321.5 278H366.5V427H321.5Z M321.5 326.9H366.5 M321.5 421.9H366.5 '+
        'M177 339.4H338V417.4H177Z M221.25 339.4V330Q221.25 311 243.25 311T265.25 330V339.4 '+
        'M221.25 417.4V419Q221.25 437.8 243.25 437.8T265.25 419V417.4',
      // dining.py + sideboard.py: west cupboard, two chairs and east banquette.
      long: 'M46 275.5H91V430.5H46Z M46 314H91 M46 353H91 M46 392H91 '+
        'M231.3 303Q231.3 289.7 245 289.7H306Q319.7 289.7 319.7 303V437Q319.7 450.4 306 450.4H245Q231.3 450.4 231.3 437Z '+
        'M231.3 316H211Q189 316 189 338T211 360H231.3 M231.3 381H211Q189 381 189 403T211 425H231.3 '+
        'M319.7 296H364V427.8H319.7 M351.6 296V427.8',
    },
    paths: {
      entry: 'M7 40H45V276H7ZM7 140H45M7 209H45',
      kitchen: 'M182 7H370V264H193V207H315V60H182ZM220 16H292V53H220ZM325 104H361V174H325Z M232 34a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M264 34a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
      dining: 'M235 315Q235 294 256 294H300Q321 294 321 315V429Q321 450 300 450H256Q235 450 235 429Z M235 321H222Q200 321 200 345T222 369H235 M235 384H222Q200 384 200 408T222 432H235 M326 298H365V427H326Z M355 298V427',
      living: 'M10 439H46V854H10M10 548H46M10 784H46 M463 579H492V866H463Z M405 560Q333 562 373 652Q390 692 358 747Q320 839 415 835Q460 835 460 782V592Q457 560 405 560Z M381 576Q429 563 429 595V775Q428 836 355 807 M380 677H429 M358 747H429 M233 673C284 665 310 714 263 740Q246 751 239 769Q217 798 194 761Q174 714 202 684Q215 674 233 673Z M181 700a30 30 0 1 0 1 0 M219 576a31 29 0 1 0 1 0',
      balcony: 'M10 891H48V1037H10 M451 891H489V982H451Z M201 892H275V945Q272 962 238 962T201 945Z M208 939Q238 956 268 939 M170 893a22 22 0 1 0 1 0',
      study: 'M580 231H639V413H580 M640 207H799V261H640Z M712 261V270Q712 293 733 293T754 270V261 M801 217H957V418H801ZM801 310H957M801 323H957 M817 371H940V409H817Z',
      bed: 'M526 810H754V926H526ZM678 810V926M693 810V926 M542 827H582V906H542Z M512 611H565V800H512Z M565 680H585Q609 680 609 702T585 724H565 M512 567H632V611H512Z',
      primary: 'M791 589H1007V810H791ZM802 589V810M931 589V810M945 589V810 M816 602H856V689H816Z M816 711H856V798H816Z M791 545H830V584H791Z M791 815H830V854H791Z M783 555H792V854H783 M792 874H1146V945H792ZM1070 594H1146V870H1070Z M1070 696H1146M1070 779H1146',
      bath: 'M392 270H560M392 225H417M409 212V238 M397 276H410V325H397Z M410 281H438Q462 281 462 301T438 321H410Z M392 342H442V416H392ZM400 356H433V402H400Z',
      suite: 'M982 389H1149M1149 344H1124M1132 331V357 M1140 398H1128V447H1140Z M1128 403H1100Q1076 403 1076 423T1100 443H1128Z M1149 458H1098V539H1149ZM1140 473H1109V521H1140Z',
    },
  },
};

function door({x1,z1,x2,z2,hinge,angle}) {
  // Rotate the closed leaf around the same hinge used for the 3D plan.
  const [x,z,dx,dz]=hinge===1?[x2,z2,x1-x2,z1-z2]:[x1,z1,x2-x1,z2-z1];
  const r=Math.hypot(dx,dz),c=Math.cos(angle),s=Math.sin(angle);
  return `M${x+dx} ${z+dz} A${r} ${r} 0 0 ${angle<0?1:0} ${x+dx*c+dz*s} ${z+dz*c-dx*s} L${x} ${z}`;
}

export function drawPlan(host,layout) {
  const {outline,rooms,walls}=layout;
  const x=outline.map(p=>p[0]),z=outline.map(p=>p[1]);
  const left=Math.min(...x)-.18,top=Math.min(...z)-.18;
  const add=(parent,type,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',type);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    parent.append(node);
    return node;
  };
  const svg=add(host,'svg',{viewBox:[left,top,Math.max(...x)-left+.18,Math.max(...z)-top+.18].join(' '),
    'aria-hidden':'true',fill:'#fffdfa'});
  const furniture=symbols[layout.planSymbols];
  const regions=new Map();
  add(svg,'polygon',{points:outline.join(' '),'pointer-events':'none'});
  for(const {id,shape,label,name} of rooms) {
    const floor=furniture?.floor?.[id]??shape;
    const area=add(svg,'polygon',{points:floor.join(' '),class:'map-room','data-room':id});
    add(area,'title',{}).textContent=name;
    regions.set(id,{area,label:furniture?.marker?.[id]??label});
  }

  // Group strokes by weight so wall segments do not each need a DOM node.
  const lines=add(svg,'g',{'pointer-events':'none',fill:'none','stroke-linejoin':'round'});
  const trace=(d,stroke,width,attrs={})=>d&&add(lines,'path',{d,stroke,'stroke-width':width,...attrs});
  const symbol=d=>trace(d,'#a7a499',3.4,{transform:'scale(.01)'});
  const tables=regions.has('dining')&&furniture?.tables;
  if(furniture) symbol(rooms.map(({id})=>tables&&id==='dining'?'':furniture.paths[id]).join(' '));
  const dining=tables&&symbol(furniture.paths.dining);
  const solids=new Map();
  let arcs='',windows='',mullions='';
  for(const wall of walls) {
    const {x1,z1,x2,z2,kind,thickness=.14,stops=[]}=wall;
    const line=`M${x1} ${z1}L${x2} ${z2}`;
    if(kind==='balcony-upper') continue;
    if(kind==='door') arcs+=door(wall);
    else if(['window','sliding','kitchen-track','rail','interior-window'].includes(kind)) {
      windows+=line;
      for(const t of stops) {
        const x=x1+(x2-x1)*t,z=z1+(z2-z1)*t;
        mullions+=x1===x2?`M${x-.08} ${z}h.16`:`M${x} ${z-.08}v.16`;
      }
    } else solids.set(thickness,(solids.get(thickness)??'')+line);
  }
  trace(arcs,'#84827a',.042);
  trace(windows,'#67665f',.155);
  trace(windows,'#fffdfa',.078);
  trace(mullions,'#67665f',.055);
  for(const [width,d] of solids) trace(d,'#474744',width,{'stroke-linecap':'square'});

  const marker=add(lines,'g',{display:'none'});
  add(marker,'circle',{r:.30,fill:'#fffdfa',stroke:'#294a36','stroke-width':.046});
  add(marker,'circle',{r:.194,fill:'#21472f'});
  let last,lastTable;
  return (id,table)=>{
    if(dining&&lastTable!==table) {
      dining.setAttribute('d',Object.hasOwn(tables,table)?tables[table]:furniture.paths.dining);
      lastTable=table;
    }
    if(last) {
      last.area.classList.remove('is-active');
      last.area.removeAttribute('fill');
    }
    last=regions.get(id);
    if(!last) return marker.setAttribute('display','none');
    last.area.classList.add('is-active');
    last.area.setAttribute('fill','#d7e4c7');
    marker.setAttribute('transform',`translate(${last.label.join(' ')})`);
    marker.removeAttribute('display');
  };
}
