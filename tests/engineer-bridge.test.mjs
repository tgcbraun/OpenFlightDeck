// Run the real demo entry point using in-memory HTTP request/response streams.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';

test('normal server routes deliver the tab, accept its control request, and publish its readback via SSE',async()=>{
  const listen=http.Server.prototype.listen,interval=globalThis.setInterval,argv=process.argv;
  let server,tick;
  try{
    http.Server.prototype.listen=function(){server=this;return this;};
    globalThis.setInterval=fn=>{tick=fn;return {unref(){}};};
    process.argv=[...argv,'--demo'];
    await import('../server.mjs');
    globalThis.setInterval=interval;http.Server.prototype.listen=listen;
    const dispatch=server.listeners('request')[0];
    async function request(url,method='GET',payload) {
      const req=Readable.from(payload?[Buffer.from(JSON.stringify(payload))]:[]);
      Object.assign(req,{url,method,headers:{host:'127.0.0.1:8090',origin:'http://127.0.0.1:8090','content-type':'application/json'}});
      const res=Object.assign(new EventEmitter(),{frames:[],writableLength:0,
        writeHead(code){this.code=code;return this;},write(s){this.frames.push(String(s));},end(s){if(s)this.write(s);}
      });
      await dispatch(req,res);return res;
    }
    const index=await request('/');assert.match(index.frames[0],/id="engineer-tab"/);
    for(const asset of ['engineer.js','engineer-layout.mjs','engineer.css','panel.js','systems.js','ap-knobs.js','ap-modes.mjs'])assert.equal((await request('/'+asset)).code,200);
    tick();
    const events=await request('/events'),snapshot=()=>JSON.parse(events.frames.at(-1).slice(6));
    const {engineer,values}=snapshot();assert.equal(values.engineCount,4);
    const response=await request('/engineer/set','POST',{session:engineer.session,id:'pump8',expected:0,value:1});
    assert.equal(response.code,204);tick();
    assert.equal(snapshot().engineer.values.pump8,1);
    assert.equal(snapshot().engineer.values.pump9,0);
    const modes=snapshot().modes;
    const select=await request('/ap/set','POST',{session:modes.session,id:'rollMode',expected:0,value:3});
    assert.equal(select.code,204);tick();
    assert.equal(snapshot().modes.values.rollMode,3);
    assert.equal((await request('/ap/set','POST',{session:modes.session,id:'pump8',expected:1,value:0})).code,409);
    assert.equal((await request('/not-a-control','POST',{})).code,405);
    events.emit('close');
  }finally{process.argv=argv;globalThis.setInterval=interval;http.Server.prototype.listen=listen;}
});
