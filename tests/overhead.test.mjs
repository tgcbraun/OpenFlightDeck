import test from 'node:test';
import assert from 'node:assert/strict';
import {fields} from '../public/engineer-layout.mjs';
import {makeDemo} from '../engineer-demo.mjs';

import {EngineerSession} from '../engineer.mjs';
test('Felis ignition directions, probe detents and emergency lights',()=>{
 const field=id=>fields.find(f=>f.id===id);
 assert.deepEqual(field('ign10').release,{1:0});
 assert.equal(field('ign23').options[-1],'Flight');
 assert.equal(field('probeL').options[-1],'Up');
 assert.equal(field('emergency').options[1],'Arm');
});
test('INS text, indexed guards and momentary keys are isolated by unit',async()=>{
 const d=makeDemo();
 const apply=(id,value)=>d.set({session:d.snapshot().session,id,value,expected:d.snapshot().values[id]});
 assert.equal(d.snapshot().values.cdu1left,'------');
 await apply('elev_rud0Cap',1);
 await assert.rejects(apply('elev_rud1',1));await apply('elev_rud0',1);
 const press=apply('cdu2key7',1);
 assert.equal(d.snapshot().values.cdu2key7,1);
 assert.equal(d.snapshot().values.cdu1key7,0);
 await press;assert.equal(d.snapshot().values.cdu2key7,0);
});
test('ground power does not fabricate on-bus feedback, guarded switches and ranges',async()=>{
 const d=makeDemo();
 const apply=(id,value)=>d.set({session:d.snapshot().session,id,value,expected:d.snapshot().values[id]});
 await apply('ext1',1);await apply('ext2',1);
 assert.equal(d.snapshot().values.gpu2,0);assert.equal(d.snapshot().values.ext2,1);
 await assert.rejects(apply('skid',1));await apply('skidCap',1);await apply('skid',1);
 await apply('dome',.55);await assert.rejects(apply('dome',.555));await assert.rejects(apply('dome',1.05));
 await apply('pressSet',-3);await apply('pressAlt',25.8);
 await apply('ins2',3);assert.equal(d.snapshot().values.ins1,2);
 await apply('nacelle3',1);assert.equal(d.snapshot().values.nacelle2,0);
});
test('starter and fuel commands use discovered IDs, time limits and fresh cockpit feedback',async()=>{
 const packets=[];
 const s=new EngineerSession([{id:6,name:'B742/OVHD/engine_ignition_sys_2'},{id:7,name:'B742/controls/fuel_cut_off_pos_4'}],{send:x=>packets.push(JSON.parse(x))});
 s.subscribe(new Set());s.update({6:[0,0,0,0],7:0});
 s.loadModeCommands([{name:'B742/command/Starter_4_sys_2',id:23},{name:'B742/command/Fuel_Cutoff_4',id:44}]);
 const fire=(id,expected=0)=>s.set({session:s.token,id:'act:'+id,expected,value:1});
 await assert.rejects(fire('ign22'));await assert.rejects(fire('cut4',1));await assert.rejects(fire('battery'));
 for(const [key,id,duration] of [['ign23',23,1.5],['cut4',44,0]]){
   const work=fire(key),p=packets.at(-1);
   assert.equal(p.type,'command_set_is_active');assert.deepEqual(p.params.commands,[{id,is_active:true,duration}]);
   s.complete(p.req_id);await work;
 }
 s.close();await assert.rejects(fire('ign23'));
});
