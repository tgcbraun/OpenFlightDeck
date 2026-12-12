// Optional evidence check: node tests/check-installed-bindings.mjs "PATH TO Reference"
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

import {fields} from '../public/engineer-layout.mjs';
const dir=process.argv[2];if(!dir)throw Error('Supply the folder containing XP12_Datarefs.json and Felis_FE_bindings.txt plus OFD-switches.txt');
function read(name) {
  const b=fs.readFileSync(path.join(dir,name));
  return b.toString(b[0]===255?'utf16le':'utf8').replace(/^\uFEFF/,'');
}
const registry=new Map(JSON.parse(read('XP12_Datarefs.json')).map(r=>[r.name,r]));
const controls=(read('Felis_FE_bindings.txt')+'\n'+read('OFD-switches.txt')).trim().split(/\r?\n/).map(line=>line.trim().split(/\s+/));
for(const f of fields) {
  if(f.ref.startsWith('sim/'))continue;
  const meta=registry.get(f.ref);
  assert(meta,'Missing '+f.ref);if(!f.options)continue;
  assert.equal(meta.is_writable,true,f.id);assert.equal(meta.value_type,f.type,f.id);

  const target=f.ref+(f.index===null?'':'['+f.index+']');
  const matches=controls.filter(row=>row.includes(target));
  assert(matches.length,'Missing manipulator '+target);
  if(f.range){
    const {min,max,step}=f.range;
    assert(matches.some(([kind,,a,b,c])=>kind==='ATTR_manip_axis_knob'&&+a===min&&+b===max&&Math.abs(+c)===step),target);
  }
  const detents=new Set();
  for(const [kind,,a,b,step] of matches){
    if(['ATTR_manip_push','ATTR_manip_toggle'].includes(kind)){detents.add(+a);detents.add(+b);}
    if(kind==='ATTR_manip_axis_knob'){
      for(let v=Math.min(+a,+b);v<=Math.max(+a,+b)+1e-8;v+=Math.abs(+step))detents.add(Number(v.toFixed(5)));
    }
  }
  for(const value of Object.keys(f.options))assert(detents.has(+value),target+' unsupported detent '+value);
  for(const [kind,,a,b] of matches)if(kind==='ATTR_manip_push')assert.equal(f.release?.[+a],+b,target+' missing return');
  for(const [press,release] of Object.entries(f.release??{})) assert(matches.some(([kind,,a,b])=>kind==='ATTR_manip_push' && +a===+press && +b===release),target+' unsupported spring return');
}
console.log('PASS:',fields.length,'panel fields,',new Set(fields.map(f=>f.ref).filter(n=>n.startsWith('B742/'))).size,'registered refs,',fields.filter(f=>f.options).length,'control types, positions and releases checked.');
