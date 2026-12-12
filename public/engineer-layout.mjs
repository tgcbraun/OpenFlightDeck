// Display ids are also the only ids accepted from the browser. Array indices are zero-based.
const rows = [];
function item(section, id, label, ref, index = null, unit = '', options = null) {
  rows.push({section,id,label,ref:ref.startsWith('sim/') ? ref : 'B742/'+ref,index,unit,options});
}
const offOn = ['Off','On'];
const spring={[-1]:'Trip',0:'Rest',1:'Close'};
const direction={[-1]:'Down',0:'Center',1:'Up'};
const pack={0:'Closed',0.5:'Half',1:'Open'};
const closedOpen = ['Closed','Open'];
function bank(section, id, label, ref, count, unit = '', options = null) {
  for (let i=0; i<count; i++) item(section,id+(i+1),label+' '+(i+1),ref,i,unit,options);
}
for (const [prefix,label,ref,unit] of [
  ['n2','N2','sim/cockpit2/engine/indicators/N2_percent','%'],
  ['egt','EGT','sim/cockpit2/engine/indicators/EGT_deg_C','°C'],
  ['ff','Fuel flow','sim/cockpit2/engine/indicators/fuel_flow_kg_sec','kg/s'],
  ['oil','Oil pressure','sim/cockpit2/engine/indicators/oil_pressure_psi','psi'],
  ['startvalve','Start valve','INT_air/start_valve_open','state']]) bank('start',prefix,label,ref,4,unit);
item('apu','apuSpeed','Speed','sim/cockpit2/electrical/APU_N1_percent',null,'%');
item('apu','apuEgt','EGT','sim/cockpit2/electrical/APU_EGT_c',null,'°C');
item('apu','apuMaster','Master selector','APU/APU_start_sw',null,'',{0:'Stop',1:'On',2:'Start'});
item('apu','apuBleed','Bleed air','APU/APU_bleed_air_sw',null,'',closedOpen);
for (const [id,label,ref] of [['door','Door','APU_door_lit'],['dcPump','DC pump','APU_dc_pump_on_lit'],['fuelLamp','Fuel valve','APU_fuel_valve_lit'],['fault','Fault','APU_fault_lit']]) item('apu',id,label,'FE_lamps/'+ref,null,'lamp');
for(let n=1;n<=2;n++){
  item('power','apuRelay'+n,'APU GEN '+n+' · close switch','AUX_PWR/APU_GEN'+n+'_close_sw',null,'',n===1?direction:spring);
  item('power','apuField'+n,'APU GEN '+n+' · trip switch','AUX_PWR/APU_GEN'+n+'_trip_sw',null,'',spring);
}
bank('power','genSwitch','Generator breaker','ELEC/bus_gen_close_sw',4,'',spring);
item('power','splitSwitch','Split system','AUX_PWR/APU_split_sys_sw',null,'',spring);
bank('power','tieSwitch','Bus tie switch','ELEC/bus_tie_close_sw',4,'',spring);
bank('power','fieldSwitch','Generator field','ELEC/field_close_sw',4,'',spring);
item('power','ext1','External power 1','AUX_PWR/EXT_PWR_1_sw',null,'',direction);
item('power','ext2','External power 2','AUX_PWR/EXT_PWR_2_sw',null,'',['Off','Close']);
bank('power','galley','Galley power','FE/galley_pwr_sw',4,'',offOn);
bank('power','genV','Gen voltage','INT_elec/AC_gen_volt',4,'V');
bank('power','genHz','Gen frequency','INT_elec/AC_gen_freq',4,'Hz');
bank('power','apuBus','APU gen on bus','INT_elec/APU_gen_on_bus_act',2,'state');
bank('power','gpu','External on bus','INT_elec/AUX_gpu_on_bus_act',2,'state');
bank('power','gen','Engine gen on bus','INT_elec/eng_gen_on_bus_act',4,'state');
bank('power','tie','Bus tie closed','INT_elec/eng_gen_bus_tie_act',4,'state');
item('power','split','Split breaker closed','INT_elec/bus_split_close_act',null,'state');
for(let i=1;i<=4;i++) item('power','ac'+i,'AC bus '+i,'INT_elec/AC_bus_volt_'+i,null,'V');
item('dc','guard','Battery guard','ELEC/battery_cap',null,'',closedOpen);
item('dc','battery','Battery','ELEC/battery_sw',null,'',offOn);
item('dc','standby','Standby power','ELEC/standby_power_sw',null,'',direction);
item('dc','ess','ESS AC selector','ELEC/ESS_bus_sel',null,'',['0','1','2','3','4']);
for (const [id,label,ref,unit] of [['mainV','Main battery','bat_main_volt','V'],['mainA','Main current','bat_main_amp','A'],['apuV','APU battery','bat_apu_volt','V'],['apuA','APU current','bat_apu_amp','A'],['essV','ESS DC bus','DC_bus_volt_ESS','V']]) item('dc',id,label,'INT_elec/'+ref,null,unit);
bank('air','pack','Pack selector','AIR_COND/pack_valves_rotary',3,'',pack);
bank('air','isol','Isolation selector','AIR_COND/pack_isolation_valves',2,'',closedOpen);
item('air','ductL','Duct left','INT_air/manifol_press',0,'raw');
item('air','ductR','Duct right','INT_air/manifol_press',1,'raw');
bank('air','bleed','Engine bleed selector','AIR_COND/bleed_air_valves',4,'',closedOpen);
for(const [id,label,ref,unit] of [['cabalt','Cabin altitude','cabin_alt_ft','ft'],['cabrate','Cabin rate','cabin_vvi_fpm','ft/min'],['cabdiff','Differential','cabin_diff_psi','psi']]) item('air',id,label,'INT_air/'+ref,null,unit);
bank('hyd','hydPress','System pressure','INT_hyd/sys_press_act',4,'raw');
bank('hyd','hydQty','Reservoir quantity','INT_hyd/tank_qty_act',4,'raw');
bank('hyd','hydAdp','Air pump selector','HYD/air_pump_sw',4,'',direction);
bank('hyd','edpLimit','Limiter','HYD/eng_pump_limiter',4,'',['0','1']);
bank('hyd','hydEdp','Engine pump selector','HYD/eng_pump_sw',4,'',direction);
bank('hyd','hydLow','Low quantity','FE_lamps/HYD_low_qty',4,'lamp');
bank('hyd','hydPressLamp','EDP pressure light','FE_lamps/HYD_eng_pump_press',4,'lamp');
item('hyd','hydGuard','Pump 4 guard','HYD/elec_pump_sys4_cap',null,'',closedOpen);
item('hyd','hyd4','Electric pump 4','HYD/elec_pump_sys4_sw',null,'',offOn);
for(const [i,tank] of ['1 FWD','1 AFT','2 FWD','2 AFT','CTR L','CTR R','3 FWD','3 AFT','4 FWD','4 AFT'].entries()) {
  item('fuel','pump'+i,'Pump '+tank,'FUEL/fuel_boost_pump_sw',i,'',offOn);
}
for(const [i,label] of ['Crossfeed 1','Crossfeed 2','Crossfeed 3','Crossfeed 4','Reserve 1','Reserve 4'].entries()) item('fuel','valve'+i,label,'FUEL/fuel_crossfeed_valve_rot',i,'',closedOpen);
for(const [i,tank] of ['1 FWD','1 AFT','2 FWD','2 AFT','CTR L','CTR R','3 FWD','3 AFT','4 FWD','4 AFT'].entries()) item('fuel','press'+i,'PRESS '+tank,'FE_lamps/fuel_pump_press_lit',i,'lamp');
item('fuel','scavenge','Scavenge pump','FUEL/scavenge_pump_sw',null,'',offOn);
for(const [i,label] of ['Center','Main 1','Main 2','Main 3','Main 4','Reserve 1','Reserve 4'].entries()) item('fuel','qty'+i,label+' quantity','sim/cockpit2/fuel/fuel_quantity',i,'kg');

for(let n=1;n<=2;n++)item('power','connected'+n,'AC connected '+n,'FE_lamps/AUX_AC_conn_'+n,null,'lamp');
item('dc','essOff','ESS bus off','FE_lamps/ess_bus_off',null,'lamp');
bank('air','packCtl','Pack control','AIR_COND/pack_control_sw',3,'',offOn);
bank('air','recirc','Recirc','AIR_COND/recilc_fan_zones_sw',4,'',offOn);
item('air','trimAir','Trim air','AIR_COND/trim_air_sw',null,'',offOn);
item('air','gasper','Gasper','AIR_COND/gasper_on_sw',null,'',offOn);
item('air','pressMode','Mode','AIR_COND/mode_sel_rotary',null,'',['0','1','2','3','4']);
function dial(section,id,label,ref,min,max,step){
  item(section,id,label,ref,null,'raw',{});
  rows.at(-1).range={min,max,step};
}
dial('air','pressRate','Rate','AIR_COND/rate_rotary',0,1,.05);
dial('air','pressAlt','Altitude','AIR_COND/altitude_rotary',0,26,.2);
dial('air','pressBaro','Barometer','AIR_COND/baro_set_rotary',0,24,.05);
dial('air','pressSet','Cabin set','AIR_COND/cabin_alt_press_set',-20,30,1);
for(const n of [2,3,4])item('dc','dcIso'+n,'DC isolation '+n,'FE/DC_bus_isolation_'+n+'_sw',null,'',['0','1']);
item('hyd','brakeCap','Brake guard','HYD/brake_source_select_cap',null,'',closedOpen);
item('hyd','brakeSource','Brake source','HYD/brake_source_select_sw',null,'',['0','1']);
rows.at(-1).guard='B742/HYD/brake_source_select_cap';
item('power','gpuService','GPU service','GHD/GPU',null,'raw');

// Each overhead field belongs to one plate. Keep the aircraft spelling and
// zero-based indices, including the Felis "precission" spelling.
function oh(section,id,label,ref,options=offOn,index=null,unit=''){
  item(section,id,label,ref,index,unit,options);
  return rows.at(-1);
}
function lamp(section,id,label,ref,index=null){
  oh(section,id,label,ref,null,index,'lamp');
}
const ov='OVHD/', lit='ovhd_lamps/';
for(let n=1;n<=3;n++){
  const path='INS'+n+'/';
  oh('ins','ins'+n,'INS '+n,path+'ovhd_mode',['Off','STBY','Align','Nav','ATT']).rotary=true;
}
for(const [id,title,ref] of [['ready','Ready','ovhd_ready_lit'],['insBat','Battery','ovhd_bat_lit']])
  for(let n=1;n<=3;n++)lamp('ins',id+n,title+' '+n,'INS'+n+'/'+ref);
for(let n=1;n<=3;n++)oh('ins','pi'+n,'PI '+n,'INT_INS/precission_index',null,n-1,'');
for(const [id,label,ref] of [
  ['navLight','Navigation','NAV'],['beacon','Beacon','beacon'],['strobe','Strobe','strobe'],
  ['wingLight','Wing','wing'],['logo','Logo','logo'],
  ['turnL','Turnoff L','runway_turnoff_L'],['turnR','Turnoff R','runway_turnoff_R'],
  ['landOL','Outbd L','landing_outbd_L'],['landIL','Inbd L','landing_inbd_L'],
  ['landIR','Inbd R','landing_inbd_R'],['landOR','Outbd R','landing_outbd_R']
])oh('outside',id,label,'ext_light/'+ref+'_sw');
for(const [name,label] of [['dome_on_off','Dome'],['storm_on_off','Storm'],['ind_lights_ovhd','Indicators'],['ind_lights_FE','FE indicators']])
  oh('inside',name,label,'cockpit_light/'+name);
for(const [name,label] of [['dome','Dome level'],['ovhd','Overhead'],['front_panel','Front'],['main_panel_bkgr','Background'],['front_left_panel','Captain'],['front_right_panel','F/O'],['center_fwd_panel','Center'],['control_stand_panel','Pedestal'],['FE_panel','Engineer'],['FE_panel_bkgrd','FE flood'],['map_left_panel','Map L'],['map_right_panel','Map R']])
  dial('inside',name,label,'cockpit_light/'+name,0,1,.05);
for(const [id,label,name] of [['essRadio','Radio ESS','radio_master_bus_ESS_on'],['no2Radio','Radio 2','radio_master_bus_NO2_on'],['compass','Compass','compass_dim_on_sw']])
  oh('avionics',id,label,ov+name);
for(let i=0;i<2;i++)oh('avionics','fd'+i,i?'FD F/O':'FD capt','AP_panel/flight_dir_on_sw',offOn,i);
oh('avionics','stbyIgn','Stby ignition',ov+'stby_ignition_sel',direction);
oh('cabin','belts','Seat belts',ov+'fasten_belts');
oh('cabin','smoking','No smoking',ov+'no_smoking_button');
lamp('cabin','beltLit','Belts',lit+'fasten_sbelts_but_lit');
lamp('cabin','smokeLit','No smoking',lit+'no_smoking_but_lit');
function guarded(section,id,label,sw,cap,options=offOn){
  oh(section,id+'Cap','Guard',ov+cap,closedOpen);
  oh(section,id,label,ov+sw,options).guard='B742/'+ov+cap;
}
guarded('cabin','emergency','Exit lights','emerg_lights_sw','emerg_lights_cap',direction);
lamp('cabin','unarmed','Unarmed',lit+'emerg_lights_unarm_lit');
oh('cabin','stall','Stall warn',ov+'stall_warn_sw',direction);
for(const side of ['L','R'])oh('probe','probe'+side,'Probe '+side,ov+'probe_heater_'+side);
for(const [ref,name] of [['main_pitot','Main'],['aux_pitot','Aux'],['TAT_probe','TAT']])
  for(const side of ['L','R'])lamp('probe',ref+side,name+' '+side,lit+ref+'_'+side);
for(const loc of ['2L','1L','1R','2R'])oh('glass','glass'+loc,'Window '+loc,ov+'window_heat_sw_'+loc);
for(const loc of ['L2','L1','R1','R2'])lamp('glass','heat'+loc,'Power '+loc,lit+'window_heat_pwr_'+loc+'_lit');
oh('glass','heatLights','Pwr lights',ov+'window_heat_power_lights_button');
oh('glass','heatTest','Pwr test',ov+'window_heat_bower_test_button');
for(let i=0;i<4;i++)oh('ice','nacelle'+i,'Nacelle '+(i+1),ov+'nacelle_antiice_sw',offOn,i);
oh('ice','wingIce','Wing',ov+'wing_antiice_sw');
for(const side of ['L','R'])lamp('ice','wingValve'+side,'Valve '+side,lit+'wing_heat_valve_'+side);
for(const [suffix,leg] of [['up','Upper'],['dn','Lower']])
  guarded('gear','yaw'+suffix,'Yaw '+leg,'YAW_damper_on_off_sw_'+suffix,'YAW_damper_on_off_cap_'+suffix);
guarded('gear','skid','Anti-skid','anti_skid_on_off_sw','anti_skid_on_off_cap');
guarded('gear','steer','Body steer','body_gear_steer_sw','body_gear_steer_cap');
for(let sys=1;sys<=2;sys++)for(let i=0;i<4;i++)
  oh('ignition','ign'+sys+i,'SYS '+sys+' · '+(i+1),ov+'engine_ignition_sys_'+sys,direction,i);
for(let i=0;i<4;i++)lamp('ignition','valveLit'+i,'Start '+(i+1),lit+'starter_valve_lit',i);
for(let i=1;i<=4;i++)oh('ignition','cut'+i,'Fuel '+i,'controls/fuel_cut_off_pos_'+i,null,null,'raw');

// Commands use the physical selector/lever as readback. Never write animation refs.
for(const f of rows){
  if(/^ign[12][0-3]$/.test(f.id))f.command='Starter_'+(f.index+1)+'_sys_'+f.id[3];
  if(/^cut[1-4]$/.test(f.id))f.command='Fuel_Cutoff_'+f.id[3];
}

// Physical directions follow OFD-switches.txt. Some cockpit levers count downwards.
const reverse={[-1]:'Up',0:'Center',1:'Down'};
for(const f of rows){
  if(['ind_lights_FE','ind_lights_ovhd','glass1L','glass1R','probeL','probeR'].includes(f.id)){
    f.options=reverse;f.reverse=true;
  }
  if(f.id==='compass')f.options={[-1]:'Left',0:'Center',1:'Right'};
  if(f.id==='emergency'){f.options=['Off','Arm','On'];f.reverse=true;}
  if(f.id==='stall'){f.options={[-1]:'Test',0:'Normal',1:'Up'};f.release={[-1]:0};}
  if(f.id==='wingIce'){f.options={[-1]:'Test',0:'Off',1:'On'};f.release={[-1]:0};f.reverse=true;}
  if(f.id==='heatTest'){f.options=['Rest','Test'];f.release={1:0};}
  if(f.section==='ignition'&&f.options){
    f.options={[-1]:'Flight',0:'Off',1:'Ground'};f.reverse=true;f.release={1:0};f.hold=1500;
  }
}
oh('glass','heatLimit','Limiter',ov+'window_heat_limiter',closedOpen);
guarded('extra','startOverride','Start valve','start_valve_sw','start_valve_cap');
for(const side of ['L','R'])oh('extra','wiper'+side,'Wiper '+side,ov+'WSHLD_wiper_sel_'+side,['0','1','2']).rotary=true;
for(const [part,title] of [['elev_rud','Elev/rud'],['spoil_ail','Spoil/ail']]){
  for(let i=0;i<4;i++){
    const name=ov+'HYD_control_'+part;
    oh('extra',part+i+'Cap','Guard '+(i+1),name+'_cap',closedOpen,i);
    const sw=oh('extra',part+i,title+' '+(i+1),name+'_sw',offOn,i);
    sw.guard='B742/'+name+'_cap';sw.guardIndex=i;
  }
}
for(const [name,title] of [['FE_panel_map','FE map'],['FE_crkt_brk_main','Main CB'],['FE_crkt_brk_ovhd','OH CB'],['obs_panel','Observer'],['front_left_big_panel','Capt flood'],['front_right_big_panel','F/O flood'],['ovhd_noname','OH aux']])
  dial('extra',name,title,'cockpit_light/'+name,0,1,.05);
for(const n of [1,2])oh('extra','obs'+n,'Spot '+n,'cockpit_light/OBS_spot_'+n);
for(let n=1;n<=3;n++){
  const path='INS'+n+'/',section='cdu'+n;
  for(const name of ['left','right','from_to'])oh(section,section+name,name.replace('_',' '),path+name+'_text_disp',null,null,'text');
  for(const name of ['N','S','E','W'])oh(section,section+name,name,path+'disp_'+name,null,null,'state');
  oh(section,section+'mode','Data selector',path+'main_mode',['0','1','2','3','4','5','6','7']).rotary=true;
  oh(section,section+'auto','Auto / Man',path+'auto_man_mode',['0','1']);
  dial(section,section+'dim','Brightness',path+'dim_knob',0,1,.05);
  for(const [key,caption] of [['INSERT','Insert'],['REMOTE','Remote'],['HOLD','Hold'],['CLEAR','Clear'],...Array.from({length:10},(_,i)=>[i,String(i)])]){
    const f=oh(section,section+'key'+key,caption,path+'but_'+(typeof key==='number'?'num':key),['Rest',caption],typeof key==='number'?key:null);
    f.release={1:0};f.key=true;
  }
  for(const name of ['insert','remote','hold','warn'])lamp(section,section+name,name,path+name+'_lit');
}
// Rest values come from the installed aircraft's ATTR_manip_push definitions.
for(const field of rows){
  if(field.id==='apuMaster')field.release={2:1};
  if(field.options===spring)field.release={[-1]:0,1:0};
  if(field.id==='battery')field.guard='B742/ELEC/battery_cap';
  if(field.id==='hyd4')field.guard='B742/HYD/elec_pump_sys4_cap';
  if(['ess','pressMode'].includes(field.id))field.rotary=true;
  if(field.options)field.type=(field.range||field.options===pack?'float':'int')+(field.index===null?'':'_array');
}
export const fields = rows;
export const sections = {start:'Engine start monitor',apu:'Auxiliary power unit',power:'AC power distribution',dc:'DC meters & battery',air:'Bleed air & packs',hyd:'Hydraulic systems',fuel:'Fuel panel'};
