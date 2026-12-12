import {fields,sections} from './engineer-layout.mjs';

const $ = selector => document.querySelector(selector);
const tab = $('#engineer-tab'), panel = $('#engineer-panel'), note = $('#fe-message');
const board = $('#fe-board'), engineView = $('#fe-engine-view'), engineKey = $('#fe-engine');
const overhead=$('#overhead-tab'), roof=$('#oh-board');
let upper=false;
const cells = new Map(), catalog = new Map(fields.map(field=>[field.id,field]));
let model=null, opened=false, busy=false, revision=0;

function showEngine(show) {
  const active=opened && show;
  engineView.hidden=!active;
  board.hidden=active || upper;
  engineKey.setAttribute('aria-pressed',String(active));
  panel.scrollTop=0;
}
function show(open,top=false) {
  upper=open && top;
  opened=open && Boolean(model);
  tab.setAttribute('aria-pressed',String(opened && !upper));
  overhead.setAttribute('aria-pressed',String(upper));
  roof.hidden=!upper;
  panel.setAttribute('aria-label',upper?'Felis overhead':'Felis flight engineer');
  $('#fe-title').textContent=upper?'Overhead':'Flight Engineer';
  engineKey.hidden=upper;
  panel.hidden=!opened;
  engineKey.disabled=!opened || upper;
  document.body.classList.toggle('fe-open',opened);
  showEngine(false);
  if(opened) {
    if(!cells.size)build();
    $('#settings').hidden=true;
    $('#customize').setAttribute('aria-expanded','false');
    draw();
  }
}
tab.onclick=()=>show(!opened || upper);
overhead.onclick=()=>show(!opened || !upper,true);
engineKey.onclick=()=>{if(opened)showEngine(engineView.hidden);};
$('#fe-back').onclick=()=>{const key=upper?overhead:tab;show(false);key.focus();};
for(const id of ['engines','customize']) $('#'+id).addEventListener('click',()=>show(false));

function node(tag,cls,content) {
  const element=document.createElement(tag);
  element.className=cls;
  if(content!==undefined) element.textContent=content;
  return element;
}

// Artwork uses display scales only. Absolute values are always shown in the window.
function gauge(min,max,step,unit) {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('aria-hidden','true');
  function mark(tag,attrs,content) {
    const n=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
    if(content!==undefined)n.textContent=content;
    svg.append(n);return n;
  }
  function point(angle,r) {const a=angle*Math.PI/180;return [50+r*Math.sin(a),50-r*Math.cos(a)];}
  mark('circle',{cx:50,cy:50,r:48,class:'fe-rim'});
  mark('circle',{cx:50,cy:50,r:43,class:'fe-face'});
  const major=(max-min)/step;
  for(let i=0;i<=major*4;i++){
    const angle=-132+264*i/(major*4),large=i%4===0;
    const [x1,y1]=point(angle,large?34:37),[x2,y2]=point(angle,40);
    mark('line',{x1,y1,x2,y2,class:large?'fe-major':'fe-minor'});
    if(large){const [x,y]=point(angle,28);mark('text',{x,y:y+2.6,class:'fe-ticktext'},String(min+i*step/4));}
  }
  mark('text',{x:50,y:74,class:'fe-unit'},unit);
  const pointer=mark('path',{d:'M48.4 57 L48.7 24 L50 12 L51.3 24 L51.6 57 Z',class:'fe-needle',visibility:'hidden'});
  mark('circle',{cx:50,cy:50,r:4,class:'fe-hub'});
  return {svg,move(v){
    pointer.setAttribute('visibility',Number.isFinite(v)?'visible':'hidden');
    if(Number.isFinite(v))pointer.setAttribute('transform','rotate('+(-132+264*Math.max(0,Math.min(1,(v-min)/(max-min))))+' 50 50)');
  }};
}
const spans={apuSpeed:[0,120,20,'% RPM'],apuEgt:[0,1000,200,'°C'],mainV:[0,40,10,'VOLTS'],apuV:[0,40,10,'VOLTS'],mainA:[-150,150,50,'AMPS'],apuA:[-150,150,50,'AMPS']};

function dialFor(field) {
  if(Object.hasOwn(spans,field.id))return gauge(...spans[field.id]);
  if(/^hydPress[1-4]$/.test(field.id)){
    const dial=gauge(0,4,1,'×1000');
    return {svg:dial.svg,move:v=>dial.move(Number.isFinite(v)?v/1000:null)};
  }
  if(/^n2[1-4]$/.test(field.id))return gauge(0,120,20,'% N2');
  if(/^egt[1-4]$/.test(field.id))return gauge(0,1000,200,'°C');
  return null;
}
function legends(field) {
  // Placard directions visible on the supplied cockpit photograph.
  if(/^hydAdp/.test(field.id))return {1:'Auto',0:'Off',[-1]:'Continuous'};
  if(field.id==='standby')return {1:'Normal',0:'Off',[-1]:'Manual on'};
  if(field.id==='apuRelay1'||field.id==='ext1')return {1:'Close',0:'Off',[-1]:'Grd serv'};
  return field.options;
}
function dialFace(field){
  const face=node('div','oh-dial'), input=node('input','oh-range');
  const {min,max,step}=field.range;
  input.type='range';input.min=min;input.max=max;input.step=step;
  input.setAttribute('aria-label',field.label);
  let live=null,editing=false;
  const redraw=()=>{input.value=Number.isFinite(live)?live:min;};
  input.addEventListener('input',()=>{editing=true;});
  input.addEventListener('change',()=>{
    const choice=Number(input.value);
    editing=false;redraw();act(field,choice);
  });
  input.addEventListener('pointercancel',()=>{editing=false;redraw();});
  face.append(input);
  return {face,inputs:[],flip:input,move(value){
    live=value;
    if(!editing)redraw();
  }};
}
function switchFace(field) {
  if(field.range)return dialFace(field);
  if(field.key){
    const face=node('button','ins-key',field.label);
    face.type='button';face.setAttribute('aria-label',field.section+' '+field.label);
    face.addEventListener('click',()=>act(field,1));
    return {face,inputs:[[1,face]],move(){}};
  }
  const labels=legends(field), positions=Object.keys(labels).map(Number).sort((a,b)=>field.reverse?a-b:b-a);
  const rotary=field.rotary || /^(pack\d|isol\d|bleed\d|valve\d)/.test(field.id);
  const guarded=field.id.endsWith('Cap')||field.id==='guard'||field.id==='hydGuard';
  const face=node('div','fe-switchface '+(rotary?'fe-rotary':guarded?'fe-cover':'fe-toggle'));
  const mechanism=node('span','fe-mechanism'),handle=node('span','fe-handle');
  mechanism.append(handle);face.append(mechanism);
  const inputs=[];
  for(const [i,value] of positions.entries()){
    const rest=labels[value]==='Rest';
    const target=node(rest?'span':'button','fe-detent',rest?'—':labels[value]);
    target.style.gridRow=String(i+1);
    if(!rest){
      target.type='button';
      target.setAttribute('aria-label',field.label+' '+labels[value]);
      target.addEventListener('click',()=>act(field,value));inputs.push([value,target]);
    }
    face.append(target);
  }
  face.style.setProperty('--positions',String(positions.length));
  // A binary lever can also be flipped by its handle. Three-position faces
  // have a separate full-width target at the height of each engraved legend.
  let flip=null;
  if(positions.length===2&&!field.release){
    flip=node('button','fe-flip');flip.type='button';
    flip.setAttribute('aria-label','Operate '+field.label);flip.title='Operate '+field.label;
    flip.addEventListener('click',()=>{
      const next=positions.find(v=>v!==model?.values[field.id]);
      if(next!==undefined)return act(field,next);
    });face.append(flip);
  }
  return {face,inputs,flip,move(v){
    const index=positions.indexOf(v), known=index!==-1;
    const travel=known?1-2*index/(positions.length-1):0;
    face.classList.toggle('fe-unknown',!known);
    face.style.setProperty('--inclination',String(travel));
    face.style.setProperty('--turn',String(index<0?0:90*index/(positions.length-1))+'deg');
    face.setAttribute('data-position',known?String(v):'unknown');
    face.title=field.label+' · '+(known?labels[v]:'Unavailable');
  }};
}

function fieldCell(id,caption) {
  const field=catalog.get(id),label=caption??field.label;
  const cell=node('div','fe-cell'), name=node('span','fe-label',label);
  const output=node('output','fe-reading','—');
  const dial=dialFor(field);
  const control=field.options?switchFace(field):null;

  const lamp=['lamp','state'].includes(field.unit);
  cell.setAttribute('data-field',id);
  if(/^qty[0-6]$/.test(id))cell.classList.add('fe-quantity');
  cell.append(name);
  if(control){cell.classList.add(field.range?'oh-adjust':'fe-switch');cell.append(control.face);}
  if(dial){cell.classList.add('fe-gauge');cell.append(dial.svg);}
  if(lamp)cell.classList.add('fe-lamp');
  cell.append(output);
  cells.set(id,{field,output,dial,control,cell,previous:Symbol('initial')});
  return cell;
}
function plate(section,title,parent=board){
  const block=node('section','fe-block fe-'+section);
  block.append(node('h3','fe-heading',title??sections[section]));parent.append(block);
  return block;
}
function group(parent,cls,ids,labels=[]){
  const row=node('div',cls);
  for(const [i,id] of ids.entries())row.append(fieldCell(id,labels[i]));
  parent.append(row);return row;
}
function more(block,label){
  const detail=node('details','fe-details'),body=node('div','fe-extra');
  detail.append(node('summary','',label),body);block.append(detail);return body;
}
function lane(parent,title) {
  const box=node('div','fe-lane');box.append(node('h4','fe-placard',title));parent.append(box);return box;
}
function build(){
  buildOverhead();
  const power=plate('power','AC power distribution'), sources=node('div','fe-sourcebank');
  power.append(sources);
  for(let n=1;n<=2;n++){
    const col=lane(sources,'APU GEN '+n);
    col.append(fieldCell('apuRelay'+n,'Close switch'),fieldCell('apuField'+n,'Trip switch'),fieldCell('apuBus'+n,'On bus'));
  }
  for(let n=1;n<=4;n++){
    const col=lane(sources,'GEN '+n);
    col.append(fieldCell('genSwitch'+n,'Breaker'),fieldCell('ac'+n,'AC bus'),fieldCell('gen'+n,'On bus'));
  }
  const split=lane(sources,'Split system');
  split.append(fieldCell('splitSwitch','Breaker'),fieldCell('split','Closed'));
  split.append(fieldCell('gpuService','GPU service'));
  const extras=more(power,'Bus ties, generator fields & galleys');
  for(let n=1;n<=4;n++){
    const col=lane(extras,'GEN '+n);
    for(const [prefix,label] of [['tieSwitch','Bus tie'],['fieldSwitch','Field'],['tie','Tie closed'],['genV','Voltage'],['genHz','Frequency'],['galley','Galley']])col.append(fieldCell(prefix+n,label));
  }
  for(let n=1;n<=2;n++){
    const col=lane(sources,'EXT PWR '+n);
    col.append(fieldCell('ext'+n,'Source'),fieldCell('connected'+n,'AC conn'),fieldCell('gpu'+n,'On bus'));
  }
  const apu=plate('apu','Auxiliary power unit');
  group(apu,'fe-apu-bank',['apuSpeed','apuEgt','apuMaster','apuBleed'],['Speed','Exhaust temp','APU master','Bleed air']);
  group(apu,'fe-lampbank',['door','dcPump','fuelLamp','fault']);
  const dc=plate('dc','DC meters & battery');
  group(dc,'fe-meterbank',['mainV','mainA','apuV','apuA'],['Main volts','Main amps','APU volts','APU amps']);
  group(dc,'fe-dc-bank',['guard','battery','standby'],['Guard','Battery','Standby power']);
  group(dc,'fe-three',['ess','essOff','essV'],['ESS AC','ESS bus off','ESS DC']);
  group(more(dc,'DC isolation'),'fe-three',['dcIso2','dcIso3','dcIso4']);
  const air=plate('air','Bleed air & packs');
  group(air,'fe-airbank',['pack1','pack2','pack3','isol1','isol2'],['Pack 1','Pack 2','Pack 3','Isolation L','Isolation R']);
  group(air,'fe-four',['bleed1','bleed2','bleed3','bleed4'],['Bleed 1','Bleed 2','Bleed 3','Bleed 4']);
  group(air,'fe-pair',['ductL','ductR']);
  const cabin=more(air,'Pressurization, pack control & ventilation');
  group(cabin,'fe-three',['cabalt','cabrate','cabdiff']);
  group(cabin,'fe-three',['pressMode','pressRate','pressAlt','pressBaro','pressSet','trimAir']);
  group(cabin,'fe-four',['packCtl1','packCtl2','packCtl3','gasper']);
  group(cabin,'fe-four',['recirc1','recirc2','recirc3','recirc4']);
  const hyd=plate('hyd','Hydraulic systems'), systems=node('div','fe-hyd-bank');hyd.append(systems);
  for(let n=1;n<=4;n++){
    const col=lane(systems,'SYS '+n);
    col.append(fieldCell('hydPress'+n,'Pressure'),fieldCell('hydAdp'+n,'Air pump'));
  }
  const electric=lane(systems,'Elec 4');
  electric.append(fieldCell('hydGuard','Guard'),fieldCell('hyd4','Pump'));
  const pumps=more(hyd,'Engine pumps & indications');
  for(let n=1;n<=4;n++){
    const col=lane(pumps,'SYS '+n);
    for(const [pre,label] of [['edpLimit','Limiter'],['hydEdp','Engine pump'],['hydQty','Quantity'],['hydLow','Low qty'],['hydPressLamp','EDP press']])col.append(fieldCell(pre+n,label));
  }
  group(pumps,'fe-pair',['brakeCap','brakeSource']);
  const fuel=plate('fuel','Fuel control'), tanks=node('div','fe-tanks');fuel.append(tanks);
  const bays=[
    ['Reserve 1',5,4,[]],['Main 1',1,0,[0,1]],['Main 2',2,1,[2,3]],['Center',0,null,[4,5]],
    ['Main 3',3,2,[6,7]],['Main 4',4,3,[8,9]],['Reserve 4',6,5,[]]
  ];
  for(const [title,qty,valve,indices] of bays){
    const col=lane(tanks,title),head=node('div','fe-tank-head');
    col.append(head);head.append(fieldCell('qty'+qty,'Fuel'));
    head.append(valve===null?fieldCell('scavenge','Scavenge'):fieldCell('valve'+valve,title.startsWith('Reserve')?'Transfer valve':'Crossfeed'));
    if(indices.length){
      const pair=node('div','fe-pump-pair');col.append(pair);
      for(const [i,idx] of indices.entries()){
        const end=node('div','fe-pump');
        end.append(fieldCell('pump'+idx,(title==='Center'?['Left','Right']:['Fwd','Aft'])[i]+' pump'),fieldCell('press'+idx,'PRESS'));
        pair.append(end);
      }
    }
  }
  const start=plate('start','Engine start monitor',engineView),rack=node('div','fe-engine-rack');
  start.append(rack);engineActions(engineView);
  for(let n=1;n<=4;n++){
    const col=lane(rack,'Engine '+n);
    for(const [key,label] of [['n2','N2'],['egt','EGT'],['ff','Fuel flow'],['oil','Oil pressure'],['startvalve','Start valve open']])col.append(fieldCell(key+n,label));
  }
}

const actionKeys=[];
function engineActions(parent){
  const block=plate('commands','Engine start commands',parent);
  const grid=node('div','fe-four');block.append(grid);
  for(let n=1;n<=4;n++){
    const col=lane(grid,'Engine '+n);
    for(const [id,title] of [['ign1'+(n-1),'Starter 1'],['ign2'+(n-1),'Starter 2'],['cut'+n,'Toggle fuel lever']]){
      const key=node('button','oh-command',title);
      key.type='button';key.setAttribute('aria-label','Engine '+n+' '+title);
      key.addEventListener('click',()=>{
        if(id.startsWith('cut')&&!confirm('Toggle fuel lever for engine '+n+'? This can shut down a running engine.'))return;
        return act(catalog.get(id),1,true);
      });
      col.append(key);actionKeys.push({key,id,title});
    }
  }
  block.append(node('p','oh-caption','Starter commands last 1.5 s. Check the valve and N2. Fuel lever values are raw cockpit readings.'));
}
async function act(field,value,command=false) {
  if(busy || !opened || !(command?model?.actions:model?.writable)?.includes(field.id)) return;
  const expected=model.values[field.id], rest=field.release?.[value];
  if(!command && (expected===value || (!field.range && !Object.hasOwn(field.options,value)) || (field.release && Object.hasOwn(field.release,expected)) || (rest!==undefined && rest!==expected)))return;
  const session=model.session, generation=revision;
  busy=true;draw();
  note.textContent='Sending '+field.label+'…';
  try {
    const response=await fetch('/engineer/set',{method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({session,id:(command?'act:':'')+field.id,value,expected}),
      signal:AbortSignal.timeout(6000)});
    if(!response.ok) throw Error((await response.text())||'Switch request failed');
    if(generation===revision) note.textContent=field.label+' request accepted. Indications follow simulator feedback.';
  } catch(error) {
    if(generation===revision) note.textContent=error.message;
  } finally { if(generation===revision) {busy=false;draw();} }
}
export function formatField(field,v) {
  if(field.unit==='text')return v??'—';
  if(!Number.isFinite(v)) return '—';

  if(field.options && Object.hasOwn(field.options,v)) return field.options[v];
  if(field.unit==='lamp') return v>0.01?'LIT':'DARK';
  if(field.unit==='state') return v===1?'YES':v===0?'NO':String(v);
  if(field.unit==='detent' || field.unit==='raw') return String(Math.round(v*100)/100)+' raw';
  const decimals=field.unit==='kg/s'?3:['%','V','A','psi'].includes(field.unit)?1:0;
  return v.toFixed(decimals)+(field.unit?' '+field.unit:'');
}
function draw() {
  if(!model || !opened)return;
  for(const {key,id,title} of actionKeys){
    key.disabled=busy||!model.actions?.includes(id);
    key.textContent=title+' · '+formatField(catalog.get(id),model.values[id]);
  }
  const allowed=new Set(model.writable);
  for(const [id,view] of cells) {
    const {field,output,dial,control,cell}=view, value=model.values[id];
    if(view.previous!==value) {
      view.previous=value;
      output.textContent=control && Number.isFinite(value)?(legends(field)[value]??formatField(field,value)):formatField(field,value);
      cell.classList.toggle('fe-lit',field.unit==='lamp' && value>0.01);
      cell.classList.toggle('fe-onbus',field.unit==='state' && value===1);
      cell.classList.toggle('fe-missing',value==null);
      dial?.move(value);control?.move(value);
    }
    if(!control)continue;
    const disabled=busy || !allowed.has(id);
    cell.classList.toggle('fe-locked',!allowed.has(id));
    for(const [choice,button] of control.inputs) {
      const rest=field.release?.[choice];
      const inMotion=field.release && Object.hasOwn(field.release,value);
      button.disabled=disabled || choice===value || Boolean(inMotion) || (rest!==undefined && rest!==value);
      button.setAttribute('aria-pressed',String(choice===value));
    }
    if(control.flip)control.flip.disabled=disabled;
  }
}
export function updateEngineer(next) {
  if(next?.session!==model?.session) {
    revision++;busy=false;note.textContent='';
    if(model)show(false);
  }
  model=next??null;overhead.hidden=tab.hidden=!model;
  if(!model && opened)show(false);
  if(opened)draw();
}

function buildOverhead(){
  // Positions seen from the pilots' seats. The lower edge faces the windscreen.
  const column=side=>{const el=node('div','oh-column oh-'+side);roof.append(el);return el;};
  const left=column('left'),center=column('center'),right=column('right');
  const idsFor=section=>fields.filter(f=>f.section===section).map(f=>f.id);
  const panelLights=['storm_on_off','main_panel_bkgr','ovhd','dome','ind_lights_ovhd'];
  const ignition=['ign10','ign20','ign11','ign21','stbyIgn','ign12','ign22','ign13','ign23'];
  for(const [parent,section,title,count,ids] of [
    [left,'hydraulics','Flight control hydraulics',4,idsFor('extra').filter(id=>/^(elev_rud|spoil_ail)/.test(id))],
    [left,'gear','Yaw dampers & gear',4],
    [left,'inside','Cockpit lighting',4,idsFor('inside').filter(id=>!panelLights.includes(id))],
    [center,'ignition','Engine ignition & start',9,ignition],
    [center,'ins','Inertial navigation',3],
    [center,'cabin','Signs & emergency lights',4,['emergencyCap','emergency','unarmed','belts','beltLit','smoking','smokeLit']],
    [right,'avionics','Instruments & radio',3,['essRadio','no2Radio','stall','fd0','compass','fd1']],
    [right,'ice','Anti-ice',4],
    [right,'probe','Probe heat',4,['probeL','main_pitotL','main_pitotR','probeR','aux_pitotL','aux_pitotR','TAT_probeL','TAT_probeR']],
    [right,'glass','Window heat',4],
    [roof,'outside','Exterior lights & panel lighting',16,[
      ...panelLights.slice(0,3),'landOL','landIL','landIR','landOR','turnL','turnR',
      'navLight','beacon','wingLight','strobe','logo',...panelLights.slice(3)]]
  ]){
    const block=plate('oh-'+section,title,parent);
    const grid=group(block,'oh-grid',ids??idsFor(section));
    grid.style.setProperty('--cols',String(count));
    if(section==='ignition'){
      const readings=group(block,'oh-grid oh-start-status',idsFor('ignition').filter(id=>!ignition.includes(id)));
      readings.style.setProperty('--cols','4');
    }
    if(section==='ins'){
      const detail=more(block,'INS control displays · 1 / 2 / 3');
      for(const unit of ['cdu1','cdu2','cdu3']){
        const box=node('details','ins-unit');box.append(node('summary','',unit.toUpperCase()));
        detail.append(box);
        const ids=fields.filter(f=>f.section===unit).map(f=>f.id);
        group(box,'fe-three',ids.slice(0,3));
        group(box,'fe-four',ids.slice(3,7));
        group(box,'fe-three',ids.slice(7,10));
        group(box,'fe-four',ids.slice(10,14));
        group(box,'ins-keys',ids.slice(14,24));
        group(box,'fe-four',ids.slice(24));
      }
    }
    if(section==='cabin'){
      group(block,'fe-four oh-wipers',['wiperL','startOverrideCap','startOverride','wiperR']);
    }
    if(section==='inside'){
      const moreGrid=more(block,'Additional lighting');
      group(moreGrid,'fe-four',fields.filter(f=>f.section==='extra'&&f.ref.includes('cockpit_light')).map(f=>f.id));
    }
  }
}
