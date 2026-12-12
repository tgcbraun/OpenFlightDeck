import {test} from 'node:test';import assert from 'node:assert/strict';import {mapping,resolveRefs,mergeValues,normalize} from '../connector.mjs';
test('all mappings are standard and session ids are discovered',()=>{assert.equal(Object.keys(mapping).length,60);assert.ok(Object.values(mapping).every(n=>n.startsWith('sim/')));assert.deepEqual(resolveRefs([{name:mapping.ias,id:123},{name:mapping.heading,id:456}]),{ias:123,heading:456});assert.equal(resolveRefs([{name:mapping.ias,id:987}]).ias,987)});
test('partial updates preserve previous data; zeros are not missing',()=>{const v={};mergeValues(v,{ias:1,heading:2},{1:200,2:359});mergeValues(v,{ias:1,heading:2},{2:0});assert.deepEqual(v,{ias:200,heading:0})});
test('unit conversion, base64 strings, missing values',()=>{assert.ok(Math.abs(normalize('groundSpeed',100)-194.384449244)<1e-8);assert.equal(normalize('nav1Id','Vl9PUgA='),'V_OR');assert.equal(normalize('ias',null),null);assert.equal(normalize('ias',0),0)});

test('selected vertical speed uses the stock target rather than the measured VSI',()=>{assert.equal(mapping.mcpVerticalSpeed,'sim/cockpit2/autopilot/vvi_dial_fpm');assert.notEqual(mapping.mcpVerticalSpeed,mapping.vsi);assert.ok(!('mcpCourse2' in mapping));const v={};mergeValues(v,{mcpVerticalSpeed:47,vsi:9},{47:-800,9:150});assert.deepEqual(v,{mcpVerticalSpeed:-800,vsi:150});mergeValues(v,{mcpVerticalSpeed:47,vsi:9},{47:0});assert.equal(v.mcpVerticalSpeed,0);});

import {applyProfile,optionalMapping} from '../profiles.mjs';
test('Felis override converts verified wheel samples; actual VSI untouched',()=>{
 const ids={felisVsWheel:51,aircraftPathId:48};
 for(const [raw,expected] of [[1.677284,1700],[2.013912,2000],[-1.0078552,-1000],[0,0],[-0.05,-100]]){
  const result=applyProfile({aircraftPathId:'Aircraft/Felis 747-200/B742.acf',felisVsWheel:raw,mcpVerticalSpeed:0,vsi:123},ids);
  assert.equal(result.profile,'Felis 742');assert.equal(result.values.mcpVerticalSpeed,expected);assert.equal(result.values.vsi,123);assert.ok(!('felisVsWheel' in result.values));
 }
});
test('other aircraft retain stock VS, including zero even if a custom ref remains registered',()=>{
 const ids={felisVsWheel:51,aircraftPathId:48};
 assert.equal(applyProfile({aircraftPathId:'Aircraft/Laminar Research/Cessna 172/C172.acf',mcpVerticalSpeed:0,felisVsWheel:2},ids).values.mcpVerticalSpeed,0);
 assert.equal(applyProfile({aircraftPathId:'Aircraft/Other/B738.acf',mcpVerticalSpeed:-900,felisVsWheel:2},ids).values.mcpVerticalSpeed,-900);
 assert.equal(applyProfile({aircraftPathId:'Aircraft/Felis/B742.acf',mcpVerticalSpeed:0},ids).values.mcpVerticalSpeed,null);
 assert.equal(applyProfile({mcpVerticalSpeed:0},ids).values.mcpVerticalSpeed,null);
});
test('optional profile refs resolve dynamically and aircraft metadata decodes',()=>{
 const ids=resolveRefs([{name:mapping.ias,id:1},{name:optionalMapping.aircraftPathId,id:48},{name:optionalMapping.felisVsWheel,id:51}]);
 assert.deepEqual(ids,{ias:1,aircraftPathId:48,felisVsWheel:51});
 const v={};mergeValues(v,ids,{48:Buffer.from('Aircraft/Boeing 747-200/B742.acf\0').toString('base64'),51:2.013912});
 assert.equal(applyProfile(v,ids).values.mcpVerticalSpeed,2000);
});

test('engine arrays preserve first four, invalid elements and fuel kg/h conversion',()=>{const v={};mergeValues(v,{engineN1:1,engineFF:2,flapAngle1:3,engineCount:4},{1:[83.9,84,0,null,0],2:[.7992996,.7998011,.807283,.79638743,0],3:[0,10,10,0,0,30],4:4});assert.deepEqual(v.engineN1,[83.9,84,0,null]);assert.equal(v.engineFF.length,4);assert.ok(Math.abs(v.engineFF[0]-2877.47856)<1e-8);assert.equal(v.flapAngle1[5],30);mergeValues(v,{engineN1:1,engineFF:2},{1:[0,0,0,0]});assert.equal(v.engineFF.length,4);assert.deepEqual(v.engineN1,[0,0,0,0]);assert.equal(normalize('engineFF',0),null);});
import {engineCount,flapReading,totalFuel,fuelValue} from '../public/systems.js';
test('systems formatting handles missing, zero, deployment and different engine counts',()=>{assert.equal(engineCount(undefined),null);assert.equal(engineCount(2),2);assert.equal(engineCount(6),4);assert.equal(flapReading({flapActual:0,flapSelected:0,flapAngle1:[0]},'angle').value,'0°');assert.equal(flapReading({flapActual:.25,flapSelected:.5,flapAngle1:[0,10],flapAngle2:[15]},'angle').value,'15°');assert.equal(flapReading({flapActual:.25,flapSelected:.5},'percent').detail,'SEL 50% · DIFF');assert.equal(flapReading({},'angle').value,'---');assert.equal(totalFuel([2000,2100,0,0],2),4100);assert.equal(totalFuel([2000,null],2),null);assert.equal(totalFuel([0,0],2),0);assert.equal(fuelValue(4100,'th'),4.1);});

import {endurance} from '../public/systems.js';
test('fuel endurance in hours/minutes handles missing, zero, negative and large values',()=>{assert.equal(mapping.fuelOnBoard,'sim/flightmodel/weight/m_fuel_total');assert.equal(normalize('fuelOnBoard',58000),58000);assert.equal(endurance(58000,11529.976068),'05:01');assert.equal(endurance(2500,1000),'02:30');assert.equal(endurance(0,1000),'00:00');assert.equal(endurance(5000,0),'---');assert.equal(endurance(null,1000),'---');assert.equal(endurance(1000,-100),'---');assert.equal(endurance(-1,1000),'---');assert.equal(totalFuel([100,-20],2),null);assert.equal(endurance(10000,100),'100:00');});

import {fdDisplacement,loadSettings} from '../public/systems.js';
test('Felis captain FD arrays are normalized, selected and kept separate from stock commands',()=>{
 const ids=resolveRefs([{name:optionalMapping.aircraftPathId,id:61},{name:optionalMapping.felisFdOn,id:65},{name:optionalMapping.felisFdPitchRatio,id:66},{name:optionalMapping.felisFdRollRatio,id:67}]);
 const v={pitch:3.241012,roll:-.01776597,fdOn:0,fdPitch:3.279876,fdRoll:-.015993409};
 mergeValues(v,ids,{61:Buffer.from('Aircraft/Felis 747-200/B742.acf').toString('base64'),65:[1,0],66:[.01982031,0.5],67:[.00028897717,-0.5]});
 let out=applyProfile(v,ids).values;
 assert.equal(out.fdMode,'ratio');assert.equal(out.fdOn,1);assert.equal(out.fdPitchRatio,.01982031);assert.equal(out.fdRollRatio,.00028897717);assert.equal(out.fdPitch,null);assert.equal(out.fdRoll,null);assert.ok(!('felisFdOn' in out));assert.deepEqual(fdDisplacement(out),{x:.00028897717*40,y:-.01982031*40});
 mergeValues(v,ids,{65:[0,1]});out=applyProfile(v,ids).values;assert.equal(out.fdOn,0);assert.equal(fdDisplacement(out),null);
 mergeValues(v,ids,{65:[1,1],66:[null,.5]});assert.equal(fdDisplacement(applyProfile(v,ids).values),null);
 assert.equal(normalize('felisFdOn',1),null);
});
test('FD coordinates, both signs, limits, valid center, visibility, missing data and standard compatibility',()=>{
 const v={fdOn:1,pitch:2,roll:3,fdPitch:5,fdRoll:-7};
 assert.deepEqual(fdDisplacement(v),{x:-20,y:-12});assert.equal(fdDisplacement(v,false),null);
 const a={...v,fdMode:'ratio',fdPitchRatio:.5,fdRollRatio:-.75};
 assert.deepEqual(fdDisplacement(a),{x:-30,y:-20});assert.deepEqual(fdDisplacement({...a,fdPitchRatio:-.5,fdRollRatio:.75}),{x:30,y:20});
 assert.deepEqual(fdDisplacement({...a,fdPitchRatio:10,fdRollRatio:-10}),{x:-65,y:-62});assert.equal(fdDisplacement({...a,fdPitchRatio:null}),null);assert.equal(fdDisplacement({...a,fdOn:0}),null);assert.equal(fdDisplacement({...a,roll:null}),null);
 const center=fdDisplacement({...a,fdPitchRatio:0,fdRollRatio:0});assert.ok(center.x===0&&center.y===0);
 const stock=applyProfile({...v,aircraftPathId:'Aircraft/Other/B738.acf',felisFdOn:[0,0]}, {felisVsWheel:64,felisFdOn:65}).values;assert.deepEqual(fdDisplacement(stock),{x:-20,y:-12});
 assert.equal(fdDisplacement(applyProfile(v,{felisFdOn:65}).values),null);
 assert.equal(fdDisplacement(applyProfile({...v,aircraftPathId:'Aircraft/Felis/B742.acf'},{felisVsWheel:64}).values),null);
});
