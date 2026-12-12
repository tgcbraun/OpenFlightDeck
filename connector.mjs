import http from 'node:http';
import {modeSelectors} from './public/ap-modes.mjs';
import {EngineerSession,isFelis} from './engineer.mjs';
import {optionalMapping,applyProfile} from './profiles.mjs';
import { readFileSync } from 'node:fs';
export const mapping = JSON.parse(readFileSync(new URL('./datarefs.json', import.meta.url)));
const engineArrays = new Set(['engineN1','engineN2','engineEGT','engineITT','engineEPR','engineFF']);
const profileArrays = new Set(['felisFdOn','felisFdPitchRatio','felisFdRollRatio']);
const flapArrays = new Set(['flapAngle1','flapAngle2']);
export const normalize = (key, value) => {
  if (key.endsWith('Id')) return typeof value === 'string' ? Buffer.from(value,'base64').toString('utf8').replace(/\0/g,'').trim() : null;
  if (profileArrays.has(key)) return Array.isArray(value)?value.slice(0,2).map(v=>typeof v==='number'&&Number.isFinite(v)?v:null):null;
  if (engineArrays.has(key)||flapArrays.has(key)) return Array.isArray(value)?value.slice(0,engineArrays.has(key)?4:value.length).map(v=>typeof v==='number'&&Number.isFinite(v)?(key==='engineFF'?v*3600:v):null):null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return key === 'groundSpeed' ? value * 1.94384449244 : value;
};
export function resolveRefs(list) {
  const names = new Map(list.map(r => [r.name,r.id]));
  return Object.fromEntries(Object.entries({...mapping,...optionalMapping}).filter(([,n])=>names.has(n)).map(([k,n])=>[k,names.get(n)]));
}
export function mergeValues(current, ids, data) {
  for (const [k,id] of Object.entries(ids)) if (Object.hasOwn(data,String(id))) current[k]=normalize(k,data[id]);
  return current;
}
export class XPlaneConnector {
  constructor(base, publish) { this.base=base; this.publish=publish; this.stopped=false; this.values={}; }
  // Keep REST sockets separate from the native WebSocket client. Required for the
  // live XP12 12.4.4 / Node 26 configuration tested with v0.1.
  async json(path) {
    return new Promise((resolve,reject)=>{
      const req=http.get(this.base+path,{agent:false,headers:{Accept:'application/json',Connection:'close'},signal:AbortSignal.timeout(4000)},res=>{
        res.on('error',reject);
        if(res.statusCode!==200){res.resume();reject(Error(`XP HTTP ${res.statusCode}: ${path}`));return;}
        let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk;});
        res.on('end',()=>{try{resolve(JSON.parse(body));}catch(e){reject(e);}});
      });
      req.on('error',reject);
    });
  }
  emit(status, detail='') { this.publish({status,detail,values:{...this.values}}); }
  async run() {
    while(!this.stopped) {
      this.values={}; this.emit('connecting','Looking for X-Plane and a loaded flight');
      try {
        let version='v1';
        try { const cap=await this.json('/api/capabilities'); version=['v3','v2','v1'].find(v=>cap.api?.versions?.includes(v))||'v1'; } catch(e) { if(!String(e).includes('404')) throw e; }
        const list=(await this.json(`/api/${version}/datarefs`)).data;
        if(!Array.isArray(list)||!list.length) throw Error('Load a flight in X-Plane');
        const ids=resolveRefs(list);
        if(!ids.heartbeat || !ids.ias || !ids.pitch || !ids.roll) throw Error('Required datarefs missing');
        await this.stream(version,ids,list);
      } catch(e) { if(!this.stopped) {this.values={};this.emit('offline',e.message||String(e));} }
      if(!this.stopped) await new Promise(r=>setTimeout(r,2000));
    }
  }
  stream(version,ids,list=[]) {
    return new Promise((resolve,reject)=>{
      const ws=this.ws=new WebSocket(this.base.replace(/^http/,'ws')+`/api/${version}`);
      const engineer = this.engineer = new EngineerSession(list,ws);
      const subscribed = new Set(Object.values(ids));
      const sharedIds = [...engineer.refs.values()].map(row=>row.id).filter(id=>subscribed.has(id));
      const sharedValues = {};
      let engineerFailed=false;
      let last=Date.now(), done=false, seen=false;
      const finish=(err)=>{ if(done)return; done=true;engineer.close();clearInterval(timer);try{ws.close()}catch{};this.ws=null;err?reject(err):resolve(); };
      const timer=setInterval(()=>{if(this.stopped)finish();else if(Date.now()-last>5000)finish(Error('No simulator updates for 5 seconds'));},1000);
      ws.addEventListener('open',()=>ws.send(JSON.stringify({req_id:1,type:'dataref_subscribe_values',params:{datarefs:[...new Set(Object.values(ids))].map(id=>({id}))}})));
      ws.addEventListener('message',e=>{try{
        if(done)return;
        const msg=JSON.parse(e.data);
        if(msg.type==='result' && msg.req_id!==1){
          if(msg.req_id===2 && msg.success===false){engineer.close();engineerFailed=true;}
          else engineer.complete(msg.req_id,msg.success?null:Error(msg.error_message||'X-Plane rejected switch'));
          return;
        }
        if(msg.type==='result' && msg.success===false) return finish(Error(msg.error_message||msg.error_code||'Subscription rejected'));
        if(msg.type==='dataref_update_values' && msg.data){last=Date.now();
          const previousPath=this.values.aircraftPathId;
          mergeValues(this.values,ids,msg.data);
          if(previousPath && this.values.aircraftPathId && previousPath!==this.values.aircraftPathId) return finish(Error('Aircraft changed — rediscovering datarefs'));
          seen=true;
          const snapshot=applyProfile(this.values,ids);
          for(const id of sharedIds) if(Object.hasOwn(msg.data,id))sharedValues[id]=msg.data[id];
          const matched=isFelis(this.values);
          if(matched && !engineerFailed && !engineer.active) {
            engineer.subscribe(subscribed);engineer.update(sharedValues);
            if(version !== 'v1' && (modeSelectors.some(s => engineer.refs.has(s.ref)) || engineer.refs.has('B742/OVHD/engine_ignition_sys_1') || engineer.refs.has('B742/controls/fuel_cut_off_pos_1'))) {
              this.json('/api/'+version+'/commands').then(({data}) => {
                if (Array.isArray(data)) engineer.loadModeCommands(data);
              }).catch(error => console.warn('[Felis selector commands]',error.message));
            }
          }
          if(!matched && engineer.active) return finish(Error('Aircraft identity changed'));
          if(engineer.active) engineer.update(msg.data);
          this.publish({modes:engineer.modeSnapshot(),engineer:engineer.active?engineer.snapshot():null,status:'live',detail:`${version} · ${Object.keys(ids).length} datarefs · ${snapshot.profile}`,values:snapshot.values});}
      }catch(err){finish(err)}});
      ws.addEventListener('error',e=>{if(done)return;console.error('[XP WebSocket]',e.error||e.message||e);finish(Error('WebSocket connection failed - see console'));});
      ws.addEventListener('close',()=>finish(Error(seen?'Simulator disconnected':'WebSocket closed before data arrived')));
    });
  }
  stop(){this.stopped=true;this.ws?.close();}
}
