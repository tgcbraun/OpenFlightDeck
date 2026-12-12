// Simulator-independent engine / flap presentation and persistent display preferences.
const metrics=[['N1','engineN1','%',1,110],['EGT','engineEGT','°C',0,1000],['N2','engineN2','%',1,110],['FF','engineFF','',2,12000],['EPR','engineEPR','RATIO',2,2.5],['ITT','engineITT','°C',0,1000]];
const defaults=()=>({engines:true,fd:true,flaps:true,flapMode:'angle',total:true,fuel:'th',metrics:['N1','EGT','N2','FF','EPR']});
export function loadSettings(){const d=defaults();try{const x=JSON.parse(localStorage.getItem('ofd.systems.v1'));if(!x||typeof x!=='object')return d;for(const k of ['engines','fd','flaps','total'])if(typeof x[k]==='boolean')d[k]=x[k];if(['angle','percent'].includes(x.flapMode))d.flapMode=x.flapMode;if(['th','kg','lb'].includes(x.fuel))d.fuel=x.fuel;if(Array.isArray(x.metrics))d.metrics=metrics.map(m=>m[0]).filter(k=>x.metrics.includes(k));}catch{}return d;}
export const engineCount=v=>Number.isInteger(v)&&v>=0?Math.min(4,v):null;
const numeric=v=>typeof v==='number'&&Number.isFinite(v);
export function flapReading(v,mode){const actual=numeric(v.flapActual)?v.flapActual:null, selected=numeric(v.flapSelected)?v.flapSelected:null;const surfaces=[...(Array.isArray(v.flapAngle1)?v.flapAngle1:[]),...(Array.isArray(v.flapAngle2)?v.flapAngle2:[])].filter(numeric);const angle=surfaces.length?Math.max(...surfaces.map(Math.abs)):null;const ratio=x=>numeric(x)?`${Math.round(x*100)}%`:'---';const disagree=v.flapDisagree===1;const different=actual!==null&&selected!==null&&Math.abs(actual-selected)>.025; // ratios may describe different mechanisms; do not infer motion
return {value:mode==='percent'?ratio(actual):angle===null?'---':`${Math.round(angle)}°`,detail:disagree?'DISAGREE':`SEL ${ratio(selected)}${different?' · DIFF':''}`,disagree};}
export function totalFuel(v,n){if(!n||!Array.isArray(v)||v.length<n||!v.slice(0,n).every(x=>numeric(x)&&x>=0))return null;return v.slice(0,n).reduce((a,b)=>a+b,0);}
export function fuelValue(v,unit){return !numeric(v)?null:unit==='th'?v/1000:unit==='lb'?v*2.20462262185:v;}
// Fuel mass in kg, flow in kg/h. Endurance assumes constant engine fuel flow.
export function endurance(fuelKg,flowKgHour){if(!numeric(fuelKg)||fuelKg<0||!numeric(flowKgHour)||flowKgHour<=0)return '---';const minutes=Math.floor(fuelKg/flowKgHour*60);if(!Number.isSafeInteger(minutes))return '---';return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
// Renderer accepts a normalized displacement ratio or standard commanded angles.
// Ratio calibration is provisional: 1.0 = 40 SVG units, pitch positive up, roll positive right.
// Never show invented centered bars for missing data.
export function fdDisplacement(v,enabled=true){
 if(!enabled||v.fdOn!==1||!numeric(v.pitch)||!numeric(v.roll))return null;
 const bound=(x,m)=>Math.max(-m,Math.min(m,x));
 if(v.fdMode==='ratio'){
  if(!numeric(v.fdPitchRatio)||!numeric(v.fdRollRatio))return null;
  return {x:bound(v.fdRollRatio*40,65),y:bound(-v.fdPitchRatio*40,62)};
 }
 if(!numeric(v.fdPitch)||!numeric(v.fdRoll))return null;
 const delta=((v.fdRoll-v.roll+540)%360+360)%360-180;
 return {x:bound(delta*2,65),y:bound((v.pitch-v.fdPitch)*4,62)};
}
export function initSystems({svg,mcp,mcpGroups,el,txt,group,path,circle,rect,show,valid,clamp,updates}){
 const by=id=>document.getElementById(id);let settings=loadSettings();let last={},signature='';const menu=by('settings');const btn=by('engines');const custom=by('customize');
 const flaps=group(mcp,1075,0);const flapLabel=txt(flaps,0,24,'FLAPS MAX ANGLE','mcpLabel',13);rect(flaps,-92,35.5,184,39,'face',3);const flapValue=txt(flaps,0,55,'---','mcpDigit');const flapDetail=txt(flaps,0,87,'SEL ---','small');
 const panel=group(svg,1200,0);rect(panel,10,9,548,806,'bezel',9);txt(panel,284,32,'ENGINE INSTRUMENTS','mcpLabel',15);const grid=group(panel);const total=group(panel,0,0);rect(total,24,0,520,57,'face',5);const summary=[['TOTAL FUEL',111],['FUEL FLOW',284],['ENDURANCE',457]].map(([label,x])=>({label:txt(total,x,11,label,'small'),value:txt(total,x,30,'---','fuelDigit',22),unit:txt(total,x,47,'','small',10)}));for(const x of [197.5,370.5])path(total,`M${x} 5 V52`,'summaryDivider');const countText=txt(panel,284,55,'AWAITING ENGINE DATA','small');
 const boxes={};const options=by('engine-options');for(const [label] of metrics){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.id='opt-'+label;c.onchange=()=>{settings.metrics=metrics.map(m=>m[0]).filter(k=>by('opt-'+k).checked);save();};l.append(c,' '+label);options.append(l);}
 const fuelUnit=()=>({th:'T/H',kg:'KG/H',lb:'LB/H'}[settings.fuel]);
 function save(){try{localStorage.setItem('ofd.systems.v1',JSON.stringify(settings))}catch{}sync();refresh(last);}
 function sync(){btn.setAttribute('aria-pressed',String(settings.engines));btn.textContent=settings.engines?'ENGINES ON':'ENGINES OFF';by('opt-flaps').checked=settings.flaps;by('opt-fd').checked=settings.fd;by('opt-flapMode').value=settings.flapMode;by('opt-total').checked=settings.total;by('opt-fuel').value=settings.fuel;for(const [k] of metrics)by('opt-'+k).checked=settings.metrics.includes(k);}
 function menuOpen(open){menu.hidden=!open;custom.setAttribute('aria-expanded',String(open));if(open)by('opt-flaps').focus();else custom.focus();}
 btn.onclick=()=>{settings.engines=!settings.engines;save();};custom.onclick=()=>menuOpen(menu.hidden);by('settings-close').onclick=()=>menuOpen(false);by('settings-reset').onclick=()=>{settings=defaults();save();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden)menuOpen(false);});
 for(const [id,k] of [['opt-flaps','flaps'],['opt-fd','fd'],['opt-total','total'],['opt-flapMode','flapMode'],['opt-fuel','fuel']])by(id).onchange=e=>{settings[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;save();};
 function rebuild(n,rows){grid.replaceChildren();for(const k of Object.keys(boxes))delete boxes[k];if(!n||!rows.length)return;const rowHeight=Math.min(137,(settings.total?665:728)/rows.length), colWidth=Math.min(120,450/n), left=310-n*colWidth/2;for(let i=0;i<n;i++)txt(grid,left+(i+.5)*colWidth,82,`ENG ${i+1}`,'small',12);
 for(const [j,m] of rows.entries()){const [label,key,unit,precision,max]=m;const y=99+j*rowHeight;txt(grid,55,y+rowHeight*.35,label,'engineLabel',17);txt(grid,55,y+rowHeight*.35+17,key==='engineFF'?fuelUnit():unit,'small',10);boxes[key]=[];for(let i=0;i<n;i++){const p=group(grid,left+(i+.5)*colWidth,y+rowHeight*.45),r=Math.min(42,rowHeight*.37,colWidth*.41);circle(p,r,'face');const x=r*.81, end=r*.56;const arc=`M${-x} ${end} A${r*.97} ${r*.97} 0 1 1 ${x} ${end}`;path(p,arc,'engineTrack',{'stroke-width':3});const needle=path(p,`M0 3 V${-r+7}`,'accent',{'stroke-width':2.4});const value=txt(p,0,r*.58,'---','engineDigit',Math.min(21,colWidth*.19));boxes[key].push({needle,value,max});}}
 }
 function refresh(v){last=v;const n=engineCount(v.engineCount);const rows=metrics.filter(m=>settings.metrics.includes(m[0]));const sig=JSON.stringify([n,settings.metrics,settings.total,settings.fuel]);const panelVisible=settings.engines;svg.setAttribute('viewBox',`0 0 ${panelVisible?1770:1200} 824`);panel.style.display=panelVisible?'':'none';show(flaps,settings.flaps);mcpGroups.forEach((g,i)=>g.setAttribute('transform',`translate(${settings.flaps?125+i*190:140+i*230} 0)`));const f=flapReading(v,settings.flapMode);flapLabel.textContent=settings.flapMode==='angle'?'FLAPS MAX ANGLE':'FLAPS ACTUAL';flapValue.textContent=f.value;flapDetail.textContent=f.detail;flapDetail.setAttribute('class',f.disagree?'flag':'small');if(!panelVisible)return;
 if(signature!==sig){signature=sig;rebuild(n,rows);total.setAttribute('transform',`translate(0 746)`);}
 countText.textContent=n===null?'AWAITING ENGINE DATA':n===0?'NO ENGINES':`${n} ENGINE${n===1?'':'S'}${v.engineCount>4?' · FIRST FOUR':''}${rows.length?'':' · SELECT INDICATIONS'}`;show(total,settings.total);const sum=totalFuel(v.engineFF,n),mass=valid(v.fuelOnBoard)&&v.fuelOnBoard>=0?v.fuelOnBoard:null;const precision=settings.fuel==='th'?2:0;const quantity=fuelValue(mass,settings.fuel),flow=fuelValue(sum,settings.fuel);summary[0].value.textContent=valid(quantity)?quantity.toFixed(precision):'---';summary[0].unit.textContent=({th:'T',kg:'KG',lb:'LB'}[settings.fuel]);summary[1].label.textContent=v.engineCount>4?'FIRST 4 FLOW':'FUEL FLOW';summary[1].value.textContent=valid(flow)?flow.toFixed(precision):'---';summary[1].unit.textContent=fuelUnit();summary[2].value.textContent=v.engineCount>4?'---':endurance(mass,sum);summary[2].unit.textContent='HH:MM · EST';
 for(const m of rows){const [label,key,unit,precision,max]=m;for(const [i,b] of (boxes[key]||[]).entries()){const raw=v[key]?.[i];const displayed=key==='engineFF'?fuelValue(raw,settings.fuel):raw;b.value.textContent=valid(displayed)?displayed.toFixed(key==='engineFF'&&settings.fuel!=='th'?0:precision):'---';show(b.needle,valid(raw));if(valid(raw))b.needle.setAttribute('transform',`rotate(${-125+250*clamp(raw/max,0,1)})`);}}
 }
 sync();refresh({});updates.push((v,raw)=>{if(raw!==last)refresh(raw);});
 return {showFD:()=>settings.fd};
}
