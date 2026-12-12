import {initModeKnobs} from './ap-knobs.js';
import {updateEngineer} from './engineer.js';
import {initSystems,fdDisplacement} from './systems.js';
// Original vector artwork. All values use normalized simulator-independent units.
const svg=document.querySelector('#panel'), NS='http://www.w3.org/2000/svg';
const el=(tag,attrs={},parent=svg)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e;};
const txt=(p,x,y,s,cls='',size=18)=>{const e=el('text',{x,y,class:cls,'font-size':size},p);e.textContent=s;return e};
const group=(p,x=0,y=0)=>el('g',{transform:`translate(${x} ${y})`},p);
const path=(p,d,cls='mark',attrs={})=>el('path',{d,class:cls,...attrs},p);
const circle=(p,r,cls='face',attrs={})=>el('circle',{r,class:cls,...attrs},p);
const rect=(p,x,y,w,h,cls='face',rx=5)=>el('rect',{x,y,width:w,height:h,rx,class:cls},p);
const rotate=(e,a)=>e.setAttribute('transform',`rotate(${a})`);
const show=(e,b)=>e.setAttribute('visibility',b?'visible':'hidden');
const valid=v=>typeof v==='number'&&Number.isFinite(v);const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));const norm=v=>((v%360)+360)%360;const delta=(a,b)=>((a-b+540)%360+360)%360-180;
const fmt=(v,d=0)=>valid(v)?v.toFixed(d):'---'; const hdg=v=>valid(v)?String(Math.round(norm(v))%360).padStart(3,'0'):'---';
function frame(x,y,r,label,parent=instruments){const p=group(parent,x,y);circle(p,r+9,'bezel');circle(p,r);for(const a of [45,135,225,315]){const q=group(p);rotate(q,a);circle(q,3,'face',{cy:-r-4});}txt(p,0,y<300?17-y:695-y,label,'small');return p;}
function ticks(p,r,values,angle,label=(v)=>v,major=()=>true){for(const v of values){const a=angle(v), q=group(p);rotate(q,a);path(q,`M0 ${-r+7} V${-r+(major(v)?19:12)}`,'mark',{'stroke-width':major(v)?2.4:1});if(major(v)){const rad=a*Math.PI/180;txt(p,Math.sin(rad)*(r-34),-Math.cos(rad)*(r-34),label(v),'',18);}}}
const range=(start,end,step)=>Array.from({length:Math.floor((end-start)/step)+1},(_,i)=>start+i*step);
function needle(p,r,cls='needle'){const g=group(p);path(g,`M-4 17 L-2 ${-r+12} L0 ${-r+5} L2 ${-r+12} L4 17 Z`,cls);return g;}
const hub=p=>{circle(p,8,'bezel');circle(p,3,'face')};
function flag(p,y=48){return txt(p,0,y,'NO DATA','flag');}
function windowText(p,x,y,w,h,s='---'){rect(p,x-w/2,y-h/2,w,h,'face',3);return txt(p,x,y,s,'digit');}
function updateNeedle(n,v,a){show(n,valid(v));if(valid(v))rotate(n,a(v));}
function interp(v,stops){v=clamp(v,stops[0][0],stops.at(-1)[0]);for(let i=1;i<stops.length;i++){const [x0,y0]=stops[i-1],[x1,y1]=stops[i];if(v<=x1)return y0+(y1-y0)*(v-x0)/(x1-x0);}return stops.at(-1)[1]}
const updates=[];
// Selected targets are never smoothed or substituted with actual flight values.
const mcp=group(svg,0,0);
rect(mcp,23,9,1154,96,'bezel',9);
const mcpGroups=[];
const mcpWindows=[['COURSE 1','mcpCourse1','DEG'],['IAS / MACH','mcpSpeed','KTS'],['HEADING','headingBug','DEG'],['ALTITUDE','mcpAltitude','FT'],['VERTICAL SPEED','mcpVerticalSpeed','FT / MIN']];
for(const [i,[label,key,unit]] of mcpWindows.entries()){
 const p=group(mcp,140+i*230,0);mcpGroups.push(p);txt(p,0,24,label,'mcpLabel',13);
 const number=windowText(p,0,55,184,39);number.setAttribute('class','mcpDigit');
 const units=txt(p,0,87,unit,'small');
 updates.push((v,raw)=>{const a=raw[key];let value='---';if(key==='mcpSpeed'){
   const mode=raw.mcpMachMode;units.textContent=mode===1?'MACH':mode===0?'KTS':'---';
   if(valid(a)&&mode===1)value=a.toFixed(3).replace(/^0/,'');else if(valid(a)&&mode===0)value=String(Math.round(a)).padStart(3,'0');
 }else if(key==='mcpAltitude'){if(valid(a))value=String(Math.round(a));}else if(key==='mcpVerticalSpeed'){if(valid(a)){const n=Math.round(a);value=(n>0?'+':'')+String(n);}}else value=hdg(a);
 number.textContent=value;});
}
const instruments=group(svg,0,112);
// Airspeed: explicit nonlinear scale for a generic classic jet.
{
 const p=frame(155,170,125,'AIRSPEED / MACH'), angle=v=>interp(v,[[0,-22],[40,5],[80,40],[120,78],[160,118],[200,158],[240,198],[280,238],[320,270],[360,294],[400,318]]);
 ticks(p,125,range(0,400,10),angle,v=>v,v=>v%40===0); // Monotonic, non-overlapping 0–400 kt scale
 const limit=needle(p,118,'needle');limit.firstChild.setAttribute('style','fill:#e25e53;stroke:#e25e53');limit.firstChild.setAttribute('d','M-4 -91 L-3 -118 L3 -118 L4 -91 Z');const n=needle(p,116);hub(p);const mach=windowText(p,0,-33,85,29), ias=windowText(p,0,43,82,29);txt(p,0,64,'KNOTS','small');txt(p,0,-55,'MACH','small');const f=flag(p,84);
 updates.push(v=>{updateNeedle(n,v.ias,angle);updateNeedle(limit,valid(v.maxIas)&&v.maxIas>0?v.maxIas:null,angle);mach.textContent=valid(v.mach)?v.mach.toFixed(3).replace(/^0/,''):'---';ias.textContent=fmt(v.ias);show(f,!valid(v.ias));});
}
// Primary attitude display with moving horizon, fixed reference aircraft and FD bars.
{
 const p=group(instruments,465,170);rect(p,-145,-136,290,272,'bezel',30);circle(p,130,'face');
 const defs=el('defs',{},p),clip=el('clipPath',{id:'horizon-clip'},defs);circle(clip,126,'',{fill:'white'});
 const mask=el('g',{'clip-path':'url(#horizon-clip)'},p), bank=group(mask), horizon=group(bank);
 el('rect',{x:-650,y:-650,width:1300,height:650,fill:'var(--sky)'},horizon);el('rect',{x:-650,y:0,width:1300,height:650,fill:'var(--earth)'},horizon);path(horizon,'M-650 0 H650','mark',{'stroke-width':3});
 for(const a of range(-90,90,5)){if(!a)continue;const y=-a*4, w=a%10===0?37:16;path(horizon,`M${-w} ${y} H${w}`,'mark',{'stroke-width':2});if(a%10===0){txt(horizon,-w-17,y,Math.abs(a),'',14);txt(horizon,w+17,y,Math.abs(a),'',14);}}
 for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){const q=group(p);rotate(q,a);path(q,`M0 -123 V${a%30===0?-108:-115}`,'mark',{'stroke-width':2});}
 const pointer=group(p);path(pointer,'M0 -105 L-7 -93 H7 Z','needle');path(p,'M-10 -132 H10 L0 -121 Z','needle');
 const fd=group(p);fd.id='fd-bars';show(fd,false);const fdH=path(fd,'M-65 0 H65','fdBar',{'stroke-width':4}),fdV=path(fd,'M0 -55 V55','fdBar',{'stroke-width':4});const fdLabel=txt(fd,89,-79,'FD','fdLabel');path(p,'M-105 0 H-48 L-24 13 M105 0 H48 L24 13','accent',{'stroke-width':8});circle(p,4,'needle');
 const f=flag(p,70);txt(p,0,-153,'ATTITUDE / FLIGHT DIRECTOR','small');
 updates.push(v=>{const ok=valid(v.pitch)&&valid(v.roll);show(mask,ok);show(pointer,ok);if(ok){rotate(bank,-v.roll);horizon.setAttribute('transform',`translate(0 ${clamp(v.pitch,-90,90)*4})`);rotate(pointer,-v.roll);}show(f,!ok);const pos=fdDisplacement(v,systems.showFD());show(fd,!!pos);if(pos){fdH.setAttribute('transform',`translate(0 ${pos.y})`);fdV.setAttribute('transform',`translate(${pos.x} 0)`);}});
}
function altimeter(x,y,r,label,key,baroKey,parent=instruments){const p=frame(x,y,r,label,parent);ticks(p,r,range(0,950,50),v=>v*.36,v=>v/100,v=>v%100===0);const n=needle(p,r-8);hub(p);const alt=windowText(p,0,-27,r*1.05,32);const baro=windowText(p,0,40,r*.98,23);baro.setAttribute('class','baroDigit');const hpa=txt(p,0,61,'---','small'),f=flag(p,79);updates.push(v=>{const a=v[key],b=v[baroKey];updateNeedle(n,a,x=>norm(x*.36));alt.textContent=valid(a)?String(Math.round(a)).padStart(5,'0'):'---';baro.textContent=valid(b)?b.toFixed(2)+' IN HG':'---';hpa.textContent=valid(b)?Math.round(b*33.8638867)+' HPA':'---';show(f,!valid(a));});}
const upperAltimeters = group(instruments);
altimeter(785,170,120,'BAROMETRIC ALTITUDE','altitude','baro',upperAltimeters);
// Radio altitude. Above scale, hide the needle and explicitly display >2500.
{
 const p=frame(1050,170,120,'RADIO ALTITUDE',upperAltimeters);const a=v=>interp(v,[[0,0],[500,135],[1000,225],[2500,315]]);
 ticks(p,118,[0,100,200,300,400,500,600,700,800,900,1000,1250,1500,1750,2000,2250,2500],a,v=>v/100,v=>v%500===0);txt(p,0,-43,'HEIGHT','small');txt(p,0,-26,'×100 FEET','small');const n=needle(p,111),bug=group(p);path(bug,'M-6 -112 L0 -101 L6 -112 Z','needle');hub(p);const num=windowText(p,0,33,96,29),f=flag(p,74);updates.push(v=>{updateNeedle(n,valid(v.radioAltitude)&&v.radioAltitude<=2500?v.radioAltitude:null,a);updateNeedle(bug,v.dh,a);num.textContent=valid(v.radioAltitude)?v.radioAltitude>2500?'>2500':fmt(v.radioAltitude):'---';show(f,!valid(v.radioAltitude));});
}
// DME windows and ground speed (actual aircraft ground speed, not station closure speed).
const d=group(instruments,155,357);const d1=windowText(d,-68,0,115,39),d2=windowText(d,68,0,115,39);txt(d,-68,-31,'DME 1','small');txt(d,68,-31,'DME 2','small');txt(d,0,31,'NAUTICAL MILES','small');updates.push(v=>{d1.textContent=v.dme1Valid===1&&valid(v.dme1)?fmt(v.dme1,1):'---';d2.textContent=v.dme2Valid===1&&valid(v.dme2)?fmt(v.dme2,1):'---';});
const g=group(instruments,465,357);const gs=windowText(g,103,0,96,39),dist=windowText(g,-103,0,96,39),head=windowText(g,0,0,78,39);txt(g,103,-31,'GND SPEED','small');txt(g,-103,-31,'HSI DIST','small');txt(g,0,-31,'HDG','small');txt(g,103,29,'KNOTS','small');txt(g,-103,29,'NM','small');txt(g,0,29,'MAG','small');updates.push(v=>{gs.textContent=fmt(v.groundSpeed);dist.textContent=v.hsiDmeValid===1&&valid(v.hsiDistance)?fmt(v.hsiDistance,1):'---';head.textContent=hdg(v.heading);});
function compass(p,r){const card=group(p);ticks(card,r,range(0,355,5),v=>v,v=>({0:'N',90:'E',180:'S',270:'W'}[v]??v/10),v=>v%30===0);path(p,`M-7 ${-r-1} L0 ${-r+11} L7 ${-r-1} Z`,'needle');return card;}
let rmi=['VOR','VOR'];
for(let i=0;i<2;i++)document.querySelector('#rmi'+(i+1)).onclick=e=>{rmi[i]=rmi[i]==='VOR'?'ADF':'VOR';e.target.textContent=(i+1)+' '+rmi[i]};
// RMI source selection is local only, never writes to the simulator.
{
 const p=frame(155,535,120,'RADIO MAGNETIC INDICATOR'),card=compass(p,117),a=group(p),b=group(p);path(a,'M0 65 V-78 M-7 -65 L0 -80 L7 -65','accent',{'stroke-width':3});path(b,'M-5 65 V-62 L0 -80 L5 -62 V65','mark',{'stroke-width':2.5});hub(p);const f=flag(p,45);updates.push(v=>{const ok=valid(v.heading);show(card,ok);if(ok)rotate(card,-v.heading);for(let i=0;i<2;i++){let key=(rmi[i]==='VOR'?'nav':'adf')+(i+1), bearing=v[key+'Bearing'],id=v[key+'Id'];const n=i===0?a:b;show(n,ok&&valid(bearing)&&!!id&&(rmi[i]==='ADF'||v[key+'Type']===4));if(ok&&valid(bearing))rotate(n,delta(bearing,v.heading));}show(f,!ok);});
}
// HSI, selected standard XP nav source with validity flags.
{
 const p=group(instruments,465,535);rect(p,-148,-136,296,282,'bezel',25);circle(p,131);const card=compass(p,127);const bug=group(p);path(bug,'M-10 -119 H10 V-110 H-10 Z','accent',{'stroke-width':3});const course=group(p);path(course,'M0 -88 V-42 M-8 -73 L0 -89 L8 -73 M0 42 V88','accent',{'stroke-width':3});for(const x of [-36,-18,18,36])circle(course,3,'',{cx:x,fill:'none',stroke:'var(--ink)','stroke-width':1.5});const cdi=path(course,'M0 -39 V39','accent',{'stroke-width':4});const to=path(course,'M-7 -42 L0 -55 L7 -42 Z','needle');const from=path(course,'M-7 42 L0 55 L7 42 Z','needle');
 path(p,'M0 -22 L4 -4 L23 7 L23 11 L4 7 L4 23 L-4 23 L-4 7 L-23 11 L-23 7 L-4 -4 Z','accent',{'stroke-width':2,fill:'var(--face)'});
 for(const y of [-40,-20,0,20,40])circle(p,2,'',{cx:139,cy:y,fill:'var(--ink)'});const gsMark=path(p,'M132 0 L139 -6 L146 0 L139 6 Z','needle');const nav=txt(p,0,138,'---','small'),fl=txt(p,-118,138,'NAV','flag'),gsFlag=txt(p,118,138,'GS','flag');txt(p,0,160,'HORIZONTAL SITUATION INDICATOR','small');
 updates.push(v=>{const ok=valid(v.heading);show(card,ok);if(ok)rotate(card,-v.heading);show(bug,ok&&valid(v.headingBug));if(ok&&valid(v.headingBug))rotate(bug,delta(v.headingBug,v.heading));const c=ok&&valid(v.course);show(course,c);if(c)rotate(course,delta(v.course,v.heading));const hv=c&&v.hValid===1&&valid(v.hdef);show(cdi,hv);if(hv)cdi.setAttribute('transform',`translate(${clamp(v.hdef,-2.5,2.5)*18} 0)`);show(to,hv&&v.fromTo===1);show(from,hv&&v.fromTo===2);const gv=v.vValid===1&&valid(v.vdef);show(gsMark,gv);if(gv)gsMark.setAttribute('transform',`translate(0 ${clamp(v.vdef,-2.5,2.5)*20})`);show(fl,!hv);show(gsFlag,!gv);nav.textContent=({0:'NAV 1',1:'NAV 2',2:'GPS'}[v.source]??'SOURCE ---')+' · CRS '+hdg(v.course);});
}
// VSI nonlinear symmetric classic scale.
{
 const p=frame(785,535,120,'VERTICAL SPEED');const angle=v=>Math.sign(v)*interp(Math.abs(v),[[0,0],[500,35],[1000,70],[2000,115],[4000,145],[6000,165]])-90; // 0 at left; climb clockwise toward top, descent counterclockwise
 ticks(p,120,[-6000,-5000,-4000,-3000,-2000,-1500,-1000,-500,0,500,1000,1500,2000,3000,4000,5000,6000],angle,v=>Math.abs(v)/1000,v=>[0,500,1000,2000,4000,6000].includes(Math.abs(v)));txt(p,0,-44,'×1000','small');txt(p,0,-27,'FT / MIN','small');const n=needle(p,111);hub(p);const num=windowText(p,9,43,86,29),f=flag(p,76);updates.push(v=>{updateNeedle(n,v.vsi,angle);num.textContent=valid(v.vsi)?(Math.round(v.vsi)>0?'+':'')+Math.round(v.vsi):'---';show(f,!valid(v.vsi));});
}
altimeter(1050,535,120,'STANDBY ALTITUDE','standbyAltitude','standbyBaro');
const updateModes = initModeKnobs(svg,upperAltimeters);
const systems=initSystems({svg,mcp,mcpGroups,el,txt,group,path,circle,rect,show,valid,clamp,updates});
// Render latest valid snapshot with short, bounded smoothing. No extrapolation.
let target={},current={},state='connecting',lastEvent=performance.now(),lastDraw=0;const angles=new Set(['heading','headingBug','course','roll','fdRoll','nav1Bearing','nav2Bearing','adf1Bearing','adf2Bearing']);const smooth=new Set(['ias','pitch','roll','heading','altitude','standbyAltitude','radioAltitude','vsi','groundSpeed','mach','maxIas','headingBug','course','hdef','vdef','fdPitch','fdRoll','fdPitchRatio','fdRollRatio','nav1Bearing','nav2Bearing','adf1Bearing','adf2Bearing']);
const status=document.querySelector('#status'),detail=document.querySelector('#detail'),overlay=document.querySelector('#overlay');
function display(s,d){if(s!=='live'&&s!=='demo'){updateEngineer(null);updateModes(null);}state=s;status.className=s;status.textContent=s.toUpperCase();detail.textContent=d;overlay.hidden=s==='live'||s==='demo';overlay.textContent=s==='offline'?'SIMULATOR DISCONNECTED — RECONNECTING':'WAITING FOR FLIGHT DATA';}
const es=new EventSource('/events');es.onmessage=e=>{try{const m=JSON.parse(e.data);lastEvent=performance.now();if(m.status!=='live'&&m.status!=='demo'){current={};target={};}else target=m.values||{};display(m.status,m.detail);updateModes((m.status==="live"||m.status==="demo")?m.modes:null);updateEngineer((m.status==="live"||m.status==="demo")?m.engineer:null);}catch{}};es.onerror=()=>{target={};current={};display('offline','Local bridge unavailable');};
function draw(now){requestAnimationFrame(draw);if(now-lastDraw<32)return;const dt=Math.min(100,now-lastDraw||33);lastDraw=now;if((state==='live'||state==='demo')&&now-lastEvent>6500){target={};current={};display('offline','No data from local bridge');}for(const [k,v] of Object.entries(target)){if(!smooth.has(k)||!valid(v)||!valid(current[k]))current[k]=v;else{let diff=angles.has(k)?delta(v,current[k]):v-current[k];current[k]=Math.abs(diff)<.001?v:current[k]+diff*(1-Math.exp(-dt/65));}}for(const fn of updates)fn(current,target);}
requestAnimationFrame(draw);
document.querySelector('#theme').onclick=()=>{document.body.classList.toggle('day');try{localStorage.setItem('theme',document.body.classList.contains('day')?'day':'night')}catch{}};try{if(localStorage.getItem('theme')==='day')document.body.classList.add('day')}catch{}
document.querySelector('#full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});};
