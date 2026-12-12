import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {isFelis,EngineerSession} from '../engineer.mjs';
import {controlRequest} from '../engineer-http.mjs';
import {fields} from '../public/engineer-layout.mjs';
import {XPlaneConnector} from '../connector.mjs';
import {makeDemo} from '../engineer-demo.mjs';

const pumps={id:570099,name:'B742/FUEL/fuel_boost_pump_sw',is_writable:true,value_type:'int_array'};
const volts={id:9004,name:'B742/INT_elec/bat_main_volt',is_writable:true,value_type:'float'};
const switchInput=(session,extra={})=>({session:session.token,id:'pump8',expected:0,value:1,...extra});
function fixture(rows=[pumps,volts]) {
  const sent=[];
  const station=new EngineerSession(rows,{send:x=>sent.push(JSON.parse(x))});
  station.subscribe(new Set());station.update({[pumps.id]:Array(10).fill(0),[volts.id]:0});
  return {station,sent};
}
test('requires a branded classic aircraft and a known path',()=>{
  assert.equal(isFelis({aircraftPathId:'Aircraft/B742F_Felis.acf'}),true);
  assert.equal(isFelis({aircraftPathId:'Aircraft/737.acf'}),false);
  assert.equal(isFelis({aircraftPathId:'Aircraft/other B742.acf'}),false);
  assert.equal(isFelis({aircraftAuthorId:'Felis',aircraftNameId:'B742'}),false);
});
test('distinct display IDs, available zero, missing index, no writes to gauge or internals',async()=>{
  assert.equal(new Set(fields.map(f=>f.id)).size,fields.length);
  const {station}=fixture();
  assert.equal(station.snapshot().values.mainV,0);
  assert.equal(station.snapshot().values.apuEgt,null);
  assert(!station.snapshot().writable.includes('mainV'));
  for(const id of ['mainV','toString','constructor','B742/INT_elec/bat_main_volt']) await assert.rejects(station.set(switchInput(station,{id})));
  station.update({[pumps.id]:[1,null]});assert.equal(station.snapshot().values.pump8,null);
  assert(!station.snapshot().writable.includes('pump8'));
});
test('indexed write, acknowledgement, cockpit feedback and rejection',async()=>{
  const {station,sent}=fixture();
  const write=station.set(switchInput(station));
  assert.deepEqual(sent.at(-1).params.datarefs,[{id:pumps.id,index:8,value:1}]);
  await assert.rejects(station.set(switchInput(station)),/pending/);
  station.complete(sent.at(-1).req_id);await write;
  assert.equal(station.snapshot().values.pump8,0);
  station.update({[pumps.id]:[0,0,0,0,0,0,0,0,1,0]});
  assert.equal(station.snapshot().values.pump8,1);assert.equal(station.snapshot().values.pump9,0);
  await assert.rejects(station.set(switchInput(station)),/moved/);
  const back=station.set(switchInput(station,{value:0,expected:1}));
  station.complete(sent.at(-1).req_id,Error('Rejected by XP'));await assert.rejects(back,/Rejected/);
});
test('reject read-only registration, missing metadata, wrong shape, detached and stale sessions',async()=>{
  for(const mod of [{is_writable:false},{is_writable:undefined},{value_type:'float'}]){
    const {station}=fixture([{...pumps,...mod}]);await assert.rejects(station.set(switchInput(station)));
  }
  const {station}=fixture();
  for(const obj of [{session:'old'},{value:20},{value:'1'},{value:0.5}])await assert.rejects(station.set(switchInput(station,obj)));
  station.updated-=5000;await assert.rejects(station.set(switchInput(station)),/expired/);
  station.update({});const wait=station.set(switchInput(station));station.close();await assert.rejects(wait,/disconnected/);
  await assert.rejects(station.set(switchInput(station)),/expired/);
});
test('local HTTP request validates origin, media type, schema and routes only intended control',async()=>{
  const headers={host:'127.0.0.1:8090',origin:'http://127.0.0.1:8090','content-type':'application/json'};
  const input={session:'s',id:'pump0',expected:0,value:1}, calls=[];
  async function post(patch={},body=JSON.stringify(input)){
    const req=Readable.from([Buffer.from(body)]);req.headers={...headers,...patch};
    const res={writeHead(code){this.code=code;return this;},end(){}};
    await controlRequest(req,res,8090,x=>calls.push(x));return res.code;
  }
  assert.equal(await post({origin:'http://elsewhere'}),403);
  assert.equal(await post({host:'example.test:8090',origin:'http://example.test:8090'}),403);
  assert.equal(await post({'content-type':'text/plain'}),415);
  assert.equal(await post({},'{}'),400);assert.equal(await post({},'x'.repeat(1200)),413);
  assert.equal(await post(),204);assert.deepEqual(calls,[input]);
});
test('demo feedback is local and battery switch respects guard',async()=>{
  const demo=makeDemo();const m=demo.snapshot();
  assert(!m.writable.includes('battery'));
  await demo.set({session:m.session,id:'guard',expected:0,value:1});
  assert(demo.snapshot().writable.includes('battery'));
  assert.equal(demo.snapshot().values.guard,1);
});
test('production connector subscribes after identification, echoes writes and drops stale aircraft',async()=>{
  const old=globalThis.WebSocket;
  class Socket extends EventTarget {
    constructor(){super();Socket.latest=this;this.sent=[];}
    send(value){this.sent.push(JSON.parse(value));}
    close(){}
    packet(obj){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(obj)}));}
  }
  globalThis.WebSocket=Socket;
  try{
    const frames=[],c=new XPlaneConnector('http://127.0.0.1:8086',s=>frames.push(s));
    const stream=c.stream('v3',{aircraftPathId:10,ias:11},[pumps,volts]);
    const ws=Socket.latest;ws.dispatchEvent(new Event('open'));
    const update=data=>ws.packet({type:'dataref_update_values',data});
    update({11:205});assert.equal(frames.at(-1).engineer,null);
    update({10:Buffer.from('Aircraft/B742_Felis.acf').toString('base64')});
    assert.equal(ws.sent[1].req_id,2);update({[pumps.id]:Array(10).fill(0)});
    const m=frames.at(-1).engineer;assert(m.writable.includes('pump8'));
    const action=c.engineer.set({session:m.session,id:'pump8',value:1,expected:0});
    ws.packet({req_id:ws.sent.at(-1).req_id,type:'result',success:true});await action;
    update({[pumps.id]:[0,0,0,0,0,0,0,0,1,0]});
    assert.equal(frames.at(-1).engineer.values.pump8,1);assert.equal(frames.at(-1).values.ias,205);
    update({10:Buffer.from('Aircraft/C172.acf').toString('base64')});await assert.rejects(stream,/Aircraft changed/);
    await assert.rejects(c.engineer.set({session:m.session,id:'pump8',value:0,expected:1}),/expired/);
  }finally{globalThis.WebSocket=old;}
});
test('APU OFF to ON and spring START to ON, even if caller closes the tab',async()=>{
  const demo=makeDemo(),s=demo.snapshot().session;
  const set=(expected,value)=>demo.set({session:s,id:'apuMaster',expected,value});
  await assert.rejects(set(0,2),/resting position/);
  await set(0,1);const start=set(1,2);
  assert.equal(demo.snapshot().values.apuMaster,2);
  await assert.rejects(set(2,0),/pending/);
  await start;assert.equal(demo.snapshot().values.apuMaster,1);
});
test('half-open pack detent and signed generator push with neutral release',async()=>{
  const demo=makeDemo(),session=demo.snapshot().session;
  const set=(id,expected,value)=>demo.set({session,id,expected,value});
  await set('pack2',0,.5);
  assert.equal(demo.snapshot().values.pack2,.5);assert.equal(demo.snapshot().values.pack1,0);
  await assert.rejects(set('pack2',.5,.75));
  const trip=set('genSwitch4',0,-1);
  assert.equal(demo.snapshot().values.genSwitch4,-1);await trip;
  assert.equal(demo.snapshot().values.genSwitch4,0);
  await assert.rejects(set('hyd4',0,1));await set('hydGuard',0,1);await set('hyd4',0,1);
});
