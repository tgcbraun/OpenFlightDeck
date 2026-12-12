// Exercise the real panel module with DOM/event test doubles and the local demo bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemo} from '../engineer-demo.mjs';
class Element {
  constructor(tag){this.style={setProperty(k,v){this[k]=v;}};this.tag=tag;this.children=[];this.attrs={};this.handlers={};this.textContent='';this.hidden=false;
    const classes=new Set();this.classList={add:k=>classes.add(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)};
  }
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attrs[k]=String(v);}
  addEventListener(k,f){this.handlers[k]=f;}
  click(){if(!this.disabled){this.onclick?.();return this.handlers.click?.();}}
  focus(){}
  *walk(){yield this;for(const child of this.children)yield*child.walk();}
}
test('Felis-only tab, two-way fuel switch, zero and missing readings, aircraft change and return',async()=>{
  const elements=new Map(), firstFetch=globalThis.fetch;
  function get(sel){if(!elements.has(sel))elements.set(sel,new Element('div'));return elements.get(sel);}
  globalThis.document={body:new Element('body'),querySelector:get,createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)};
  try{
    const {updateEngineer}=await import('../public/engineer.js');
    const station=makeDemo(),calls=[];
    globalThis.fetch=async(path,req)=>{calls.push(JSON.parse(req.body));await station.set(calls.at(-1));return {ok:true};};
    const tab=get('#engineer-tab'),panel=get('#engineer-panel');
    updateEngineer(null);assert(tab.hidden);
    let snap=station.snapshot();snap.values.cabalt=null;updateEngineer(snap);assert(!tab.hidden);
    tab.click();assert.equal(panel.hidden,false);
    const all=[...get('#fe-board').walk()];
    const pump=all.find(n=>n.attrs['aria-label']==='Pump 4 FWD On');
    assert(all.some(n=>n.tag==='output' && n.textContent==='—'));
    assert(all.some(n=>n.tag==='output' && n.textContent==='Off'));assert(!pump.disabled);
    await pump.click();assert.equal(calls[0].id,'pump8');
    updateEngineer(station.snapshot());assert.equal(pump.attrs['aria-pressed'],'true');
    assert.equal(all.find(n=>n.attrs['aria-label']==='Pump 4 AFT On').attrs['aria-pressed'],'false');
    const engineKey=get('#fe-engine'),engineView=get('#fe-engine-view'),board=get('#fe-board');
    assert(engineView.hidden);assert(!board.hidden);
    engineKey.click();assert(!engineView.hidden);assert(board.hidden);
    const stationFields=[...board.walk(),...engineView.walk(),...get('#oh-board').walk()].filter(n=>n.attrs['data-field']);
    const {fields}=await import('../public/engineer-layout.mjs');
    assert.deepEqual(stationFields.map(n=>n.attrs['data-field']).sort(),fields.map(f=>f.id).sort());
    assert.equal([...engineView.walk()].filter(n=>n.attrs['data-field']).length,20);
    assert(![...board.walk()].some(n=>n.attrs['data-field']==='n21'));
    engineKey.click();assert(engineView.hidden);assert(!board.hidden);
    const auto=all.find(n=>n.attrs['aria-label']==='Air pump selector 1 Auto');
    await auto.click();assert.deepEqual([calls.at(-1).id,calls.at(-1).value],['hydAdp1',1]);
    updateEngineer(station.snapshot());
    const handle=all.find(n=>n.attrs['aria-label']==='Operate Pump 4 FWD');
    await handle.click();assert.deepEqual([calls.at(-1).id,calls.at(-1).value],['pump8',0]);
    updateEngineer(station.snapshot());
    engineKey.click();get('#fe-back').click();assert(panel.hidden);assert(engineKey.disabled);engineKey.click();assert(engineView.hidden);
    tab.click();assert(engineView.hidden);assert(!board.hidden);
    const oh=get('#overhead-tab'),roof=get('#oh-board');
    oh.click();assert(!roof.hidden);assert(board.hidden);assert(engineKey.hidden);
    await [...roof.walk()].find(n=>n.attrs['aria-label']==='Beacon On').click();
    assert.equal(calls.at(-1).id,'beacon');
    updateEngineer(station.snapshot());
    tab.click();assert(roof.hidden);assert(!board.hidden);
    oh.click();updateEngineer(null);assert(tab.hidden);assert(oh.hidden);assert(panel.hidden);
  }finally{delete globalThis.document;globalThis.fetch=firstFetch;}
});
