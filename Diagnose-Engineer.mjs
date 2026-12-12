// One read per distinct mapped resource, in sequence. No switch writes or subscriptions.
import {XPlaneConnector} from './connector.mjs';
import {fields} from './public/engineer-layout.mjs';
const arg=process.argv.find(arg=>arg.startsWith('--xp='));
const xp=arg?.slice(5)??'http://127.0.0.1:8086';
const client=new XPlaneConnector(xp,()=>{});
const versions=(await client.json('/api/capabilities')).api.versions;
const version=['v3','v2','v1'].find(v=>versions.includes(v));
if(!version)throw Error('Unsupported X-Plane API');
const prefix='/api/'+version;
const registry=new Map((await client.json(prefix+'/datarefs')).data.map(row=>[row.name,row]));
const evidence={utc:new Date().toISOString(),version,aircraft:{},refs:{}};
for(const name of ['acf_relative_path','acf_author','acf_ui_name']){
  const meta=registry.get('sim/aircraft/view/'+name);
  if(meta){const {data}=await client.json(prefix+'/datarefs/'+meta.id+'/value');evidence.aircraft[name]=Buffer.from(data,'base64').toString('utf8').replace(/\0/g,'');}
}
for(const name of new Set(fields.map(f=>f.ref))){
  const meta=registry.get(name);
  if(!meta){evidence.refs[name]={available:false};continue;}
  try{
    const {data}=await client.json(prefix+'/datarefs/'+meta.id+'/value');
    evidence.refs[name]={type:meta.value_type,writable:meta.is_writable,value:data};
  }catch(error){evidence.refs[name]={error:error.message};}
}
console.log(JSON.stringify(evidence,null,2));
