import {randomUUID} from 'node:crypto';
import {fields} from './public/engineer-layout.mjs';

import {modeSelectors} from './public/ap-modes.mjs';

const byId = new Map(fields.map(field => [field.id,field]));
export const references = [...new Set(fields.map(field => field.ref))];
const numeric = Number.isFinite;
export function isFelis(values) {
  const identity = [values.aircraftPathId,values.aircraftAuthorId,values.aircraftNameId].filter(Boolean).join(' ');
  return Boolean(values.aircraftPathId && /felis/i.test(identity) && /b742|747[\s_-]*200/i.test(identity));
}
export class EngineerSession {
  constructor(rows, ws) {
    this.ws = ws;
    const registry = new Map(rows.map(row => [row.name,row]));
    this.refs = new Map(references.filter(ref => registry.has(ref)).map(ref => [ref,registry.get(ref)]));
    for (const selector of modeSelectors) {
      const row = registry.get(selector.ref);
      if (row?.value_type === 'int') this.refs.set(selector.ref, row);
    }
    this.commands = new Map();
    this.values = new Map();
    this.pending = new Map();
    this.seq = 10;
    this.token = randomUUID();
    this.active = false;
  }
  subscribe(existing) {
    this.active = true;
    const newIds = [...this.refs.values()].map(row => row.id).filter(id => !existing.has(id));
    if (newIds.length) this.ws.send(JSON.stringify({req_id:2,type:'dataref_subscribe_values',params:{datarefs:newIds.map(id=>({id}))}}));
  }
  update(data) {
    for (const [ref,row] of this.refs) if (Object.hasOwn(data,row.id)) this.values.set(ref,data[row.id]);
    this.updated = Date.now();
  }
  read(field) {
    const raw = this.values.get(field.ref);
    const value = field.index === null ? raw : raw?.[field.index];
    if(field.unit==='text')return typeof raw==='string'?Buffer.from(raw,'base64').toString('utf8').replace(/\0/g,'').slice(0,32):null;
    return numeric(value) ? value : null;
  }
  loadModeCommands(rows) {
    if (!this.active) return;
    const registry = new Map(rows.map(row => [row.name, row.id]));
    for(const f of fields)if(f.command){
      const id=registry.get('B742/command/'+f.command);
      if(Number.isSafeInteger(id))this.commands.set(f.command,id);
    }
    for (const selector of modeSelectors) {
      for (const [, , name] of selector.detents) {
        const id = registry.get('B742/command/' + name);
        if (Number.isSafeInteger(id)) this.commands.set(name, id);
      }
    }
  }
  modeSnapshot() {
    if (!this.active) return null;
    const values = {}, available = {};
    for (const selector of modeSelectors) {
      const position = this.values.get(selector.ref);
      const known = selector.detents.some(([value]) => value === position);
      values[selector.id] = known ? position : null;
      available[selector.id] = known ? selector.detents
        .filter(([, , name]) => this.commands.has(name)).map(([value]) => value) : [];
    }
    return {session:this.token, values, available};
  }
  async setMode({session, id, expected, value}) {
    if (!this.active || session !== this.token || Date.now() - this.updated > 4500)
      throw Error('Aircraft session expired');
    const selector = modeSelectors.find(item => item.id === id);
    const detent = selector?.detents.find(([position]) => position === value);
    if (!detent || !selector.detents.some(([position]) => position === expected) ||
        !this.commands.has(detent[2])) throw Error('Selector unavailable');
    if (this.values.get(selector.ref) !== expected) throw Error('Selector moved in the cockpit');
    if (this.busy) throw Error('Another control request is pending');
    if (expected === value) return;
    this.busy = true;
    try {
      await this.sendPacket('command_set_is_active', {commands:[
        {id:this.commands.get(detent[2]), is_active:true, duration:0}
      ]});
    } finally { this.busy = false; }
  }
  snapshot() {
    const values = {}, writable = [];
    for (const field of fields) {
      const value = values[field.id] = this.read(field);
      if (this.canSet(field,value)) writable.push(field.id);
    }
    const actions=fields.filter(f=>f.command && this.commands.has(f.command) && numeric(values[f.id])).map(f=>f.id);
    return {session:this.token,values,writable,actions};
  }
  canSet(field,value) {
    const meta = this.refs.get(field.ref);
    return field.options && numeric(value) && (field.range ? value>=field.range.min && value<=field.range.max : Object.hasOwn(field.options,value)) &&
      meta?.is_writable === true && meta.value_type === field.type &&
      (!field.guard || (field.guardIndex===undefined?this.values.get(field.guard):this.values.get(field.guard)?.[field.guardIndex])===1);
  }
  async set({session,id,value,expected}) {
    const command=typeof id==='string' && id.startsWith('act:');
    const field = byId.get(command?id.slice(4):id);
    if (!this.active || session !== this.token || Date.now()-this.updated>4500) throw Error('Aircraft session expired');
    if(command){
      const target=this.commands.get(field?.command);
      if(!field?.command||!Number.isSafeInteger(target)||value!==1||!numeric(expected)||expected!==this.read(field))
        throw Error('Command unavailable or cockpit position changed');
      if(this.busy)throw Error('Another switch request is pending');
      const duration=field.command.startsWith('Starter_')?1.5:0;
      this.busy=true;
      try{
        await this.sendPacket('command_set_is_active',{commands:[{id:target,is_active:true,duration}]});
      }finally{this.busy=false;}
      return;
    }
    if (!field || !this.canSet(field,this.read(field)) || !numeric(value) || !(field.range ? validStep(field.range,value) : Object.hasOwn(field.options,value))) throw Error('Control unavailable');
    if (this.busy) throw Error('Another switch request is pending');
    if (this.read(field)!==expected) throw Error('Switch moved in the cockpit');
    if (value===expected) return;
    const rest=field.release?.[value];
    if(rest!==undefined && expected!==rest) throw Error('Move the switch to its resting position first');
    if(field.release && Object.hasOwn(field.release,expected)) throw Error('Switch is in motion');
    this.busy=true;
    try {
      if(rest===undefined) {await this.sendValue(field,value);return;}
      try {
        await this.sendValue(field,value);
        await new Promise(resolve=>setTimeout(resolve,field.hold??240));
      } finally {
        // Release on the original connection even if the press acknowledgement was lost.
        // Never send an old release into a new flight or aircraft.
        if(!this.active)throw Error('Connection lost during press. Check the switch in the cockpit.');
        await this.sendValue(field,rest);
      }
    } finally {this.busy=false;}
  }
  async sendValue(field,value) {
    const target = {id:this.refs.get(field.ref).id,value};
    if (field.index!==null) target.index=field.index;
    await this.sendPacket('dataref_set_values', {datarefs:[target]});
  }
  async sendPacket(type,params) {
    const req_id = ++this.seq;
    const message = {req_id,type,params};
    await new Promise((resolve,reject) => {
      const timer=setTimeout(()=>{this.pending.delete(req_id);reject(Error('No acknowledgement from X-Plane'));},1800);
      this.pending.set(req_id,{resolve,reject,timer});
      try { this.ws.send(JSON.stringify(message)); }
      catch(error) { this.complete(req_id,error); }
    });
  }
  complete(id,error) {
    const job = this.pending.get(id);
    if (!job) return;
    this.pending.delete(id);
    clearTimeout(job.timer);
    if (error) job.reject(error); else job.resolve();
  }
  close() {
    this.active=false;
    for(const id of this.pending.keys()) this.complete(id,Error('Aircraft disconnected'));
  }
}

function validStep({min,max,step},value) {
  const count=(value-min)/step;
  return value>=min && value<=max && Math.abs(count-Math.round(count))<1e-5;
}
