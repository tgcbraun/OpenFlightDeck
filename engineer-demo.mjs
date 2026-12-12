import {modeSelectors} from './public/ap-modes.mjs';
import {fields} from './public/engineer-layout.mjs';
import {EngineerSession,references} from './engineer.mjs';
// Local echo fixture. It models control transport only, not aircraft systems.
export function makeDemo(){
  const initial = {apuSpeed:100,apuEgt:386,mainV:27.5,apuV:28.1,mainA:3,apuA:2,essV:28,guard:0,battery:1,cabalt:4500,cabrate:120,cabdiff:5.7};
  const data = {};
  const rows=references.map((name,i)=>{
    const sample=fields.find(f=>f.ref===name);
    return {name,id:i+1,value_type:sample.type??(sample.index===null?'float':'float_array'),is_writable:Boolean(sample.options)};
  });
  const commands = [];
  for (const selector of modeSelectors) {
    const id = rows.length + 1;
    rows.push({name:selector.ref,id,value_type:'int'});
    data[id] = selector.id === 'pitchMode' ? 1 : 0;
    for (const [value,,name] of selector.detents)
      commands.push({name:'B742/command/'+name,id:commands.length+1,refId:id,value});
  }
  const ids=new Map(rows.map(r=>[r.name,r.id]));
  for(const field of fields){
    let v=initial[field.id]??0;
    if(field.unit==='text')v=Buffer.from('------').toString('base64');
    if(field.section==='inside'&&field.range)v=.55;
    if(/^ins[123]$/.test(field.id))v=2;
    if(['navLight','smoking','smokeLit','essRadio','no2Radio','connected1','ext1','gpu1'].includes(field.id))v=1;
    if(/^qty/.test(field.id))v=[8000,9000,13000,13000,9000,3000,3000][field.index];
    if(/^n2/.test(field.id))v=94.2;
    if(/^egt/.test(field.id))v=705;
    if(/^oil/.test(field.id))v=52;
    if(/^ac[1-4]/.test(field.id))v=115;
    if(/^gen[1-4]|^tie[1-4]/.test(field.id))v=1;
    const id=ids.get(field.ref);
    if(field.index===null)data[id]=v;else (data[id]??=[])[field.index]=v;
  }
  for(const field of fields)if(field.command){
    commands.push({name:'B742/command/'+field.command,id:commands.length+1,refId:ids.get(field.ref),field});
  }
  const session=new EngineerSession(rows,{send(raw){
    const packet=JSON.parse(raw);
    if (packet.type === 'command_set_is_active') {
      const command = commands.find(row => row.id === packet.params.commands[0].id);
      if(command.field){
        if(command.field.index===null)data[command.refId]=1-data[command.refId];
        else{
          data[command.refId][command.field.index]=1;
          setTimeout(()=>{data[command.refId][command.field.index]=0;session.update(data);},1500).unref();
        }
      }else data[command.refId] = command.value;
      session.update(data);
      queueMicrotask(() => session.complete(packet.req_id));
      return;
    }
    if(packet.type!=='dataref_set_values')return;
    const target=packet.params.datarefs[0];
    if(target.index===undefined)data[target.id]=target.value;else data[target.id][target.index]=target.value;
    session.update(data);
    queueMicrotask(()=>session.complete(packet.req_id));
  }});
  session.subscribe(new Set(ids.values()));session.update(data);
  session.loadModeCommands(commands);
  return {setMode:input=>session.setMode(input),modeSnapshot:()=>session.modeSnapshot(),set:input=>session.set(input),snapshot(){session.update(data);return session.snapshot();}};
}
