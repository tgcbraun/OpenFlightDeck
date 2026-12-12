import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EngineerSession} from '../engineer.mjs';
import {makeDemo} from '../engineer-demo.mjs';
import {XPlaneConnector} from '../connector.mjs';
import {modeSelectors} from '../public/ap-modes.mjs';

const rows = modeSelectors.map(({ref},i) => ({name:ref,id:20+i,value_type:'int'}));
const commands = modeSelectors.flatMap(({detents},i) =>
  detents.map(([value,,name],j) => ({name:'B742/command/'+name,id:500+i*5+j,value})));

test('pitch and roll use installed detents and issue the named command once, with independent readback',async()=>{
  const packets = [];
  const session = new EngineerSession(rows,{send:message=>packets.push(JSON.parse(message))});
  session.subscribe(new Set());session.loadModeCommands(commands);
  for(const [i,selector] of modeSelectors.entries()){
    for(const [j,[value]] of selector.detents.entries()){
      const expected=selector.detents[(j+1)%5][0];
      session.update({[20+i]:expected});
      const write=session.setMode({session:session.token,id:selector.id,expected,value});
      const packet=packets.at(-1);
      assert.equal(packet.type,'command_set_is_active');
      assert.deepEqual(packet.params.commands,[{id:500+i*5+j,is_active:true,duration:0}]);
      session.complete(packet.req_id);await write;
      assert.equal(session.modeSnapshot().values[selector.id],expected);
      session.update({[20+i]:value});assert.equal(session.modeSnapshot().values[selector.id],value);
    }
  }
  session.close();assert.equal(session.modeSnapshot(),null);
});

test('missing commands permit readback, bad positions and expired or conflicting requests cannot actuate',async()=>{
  const sent=[];
  const session=new EngineerSession(rows,{send:raw=>sent.push(JSON.parse(raw))});
  session.subscribe(new Set());session.update({20:0,21:6});
  const input={session:session.token,id:'pitchMode',value:1,expected:0};
  assert.deepEqual(session.modeSnapshot().available.pitchMode,[]);
  assert.equal(session.modeSnapshot().values.pitchMode,0);
  assert.equal(session.modeSnapshot().values.rollMode,null);
  await assert.rejects(session.setMode(input),/unavailable/);
  session.loadModeCommands([commands[2]]);
  for(const patch of [{id:'rollMode'},{value:10},{value:'1'},{id:'arbitrary'}])
    await assert.rejects(session.setMode({...input,...patch}),/unavailable/);
  await assert.rejects(session.setMode({...input,expected:-1}),/moved/);
  await assert.rejects(session.setMode({...input,session:'other'}),/expired/);
  session.updated-=5000;await assert.rejects(session.setMode(input),/expired/);
  session.update({20:0});const pending=session.setMode(input);
  await assert.rejects(session.setMode(input),/pending/);
  session.close();await assert.rejects(pending,/disconnected/);
  assert.equal(sent.filter(p=>p.type==='command_set_is_active').length,1);
});

test('live connector gates modes, discovers command IDs and invalidates the aircraft session',async()=>{
  const original=globalThis.WebSocket;
  class Socket extends EventTarget {
    constructor(){super();Socket.instance=this;this.sent=[];}
    send(raw){this.sent.push(JSON.parse(raw));}
    close(){}
    packet(obj){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(obj)}));}
  }
  globalThis.WebSocket=Socket;
  try {
    const frames=[],calls=[];
    const c=new XPlaneConnector('http://127.0.0.1:8086',frame=>frames.push(frame));
    c.json=async path=>{calls.push(path);return {data:commands};};
    const stream=c.stream('v3',{aircraftPathId:10,ias:11},rows);
    const ws=Socket.instance;ws.dispatchEvent(new Event('open'));
    const update=data=>ws.packet({type:'dataref_update_values',data});
    update({11:250});assert.equal(frames.at(-1).modes,null);assert.equal(calls.length,0);
    update({10:Buffer.from('Aircraft/Felis_B742.acf').toString('base64')});
    await Promise.resolve();
    update({20:1,21:4});
    const model=frames.at(-1).modes;
    assert.deepEqual(calls,['/api/v3/commands']);
    assert.deepEqual(model.values,{pitchMode:1,rollMode:4});
    assert.deepEqual(model.available.pitchMode,[-1,0,1,2,3]);
    const old=c.engineer;
    const pending=old.setMode({session:model.session,id:'pitchMode',expected:1,value:2});
    update({10:Buffer.from('Aircraft/C172.acf').toString('base64')});
    await assert.rejects(stream,/Aircraft changed/);await assert.rejects(pending,/disconnected/);
    await assert.rejects(old.setMode({session:model.session,id:'rollMode',expected:4,value:3}),/expired/);
  } finally {globalThis.WebSocket=original;}
});

test('demo mode selection is isolated from engine or AP engagement controls',async()=>{
  const demo=makeDemo(),initial=demo.modeSnapshot();
  await demo.setMode({session:initial.session,id:'pitchMode',expected:1,value:-1});
  assert.deepEqual(demo.modeSnapshot().values,{pitchMode:-1,rollMode:0});
  assert.equal(demo.snapshot().values.pump8,0);
});
