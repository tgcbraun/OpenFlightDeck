import http from 'node:http';
import {controlRequest} from './engineer-http.mjs';
import {makeDemo} from './engineer-demo.mjs';
import {readFile} from 'node:fs/promises';
import {XPlaneConnector} from './connector.mjs';
const args=process.argv.slice(2), demo=args.includes('--demo');
const opt=(n,d)=>args.find(x=>x.startsWith(n+'='))?.slice(n.length+1)||d;
const xp=opt('--xp','http://127.0.0.1:8086'), port=Number(opt('--port','8090'));
if(!/^http:\/\/[\w.\-]+(?::\d+)?$/.test(xp)) throw Error('Use --xp=http://HOST:PORT');
let latest={status:'connecting',detail:'Starting',values:{}}, clients=new Set();
const publish=s=>{latest=s;const frame=`data: ${JSON.stringify(s)}\n\n`;for(const r of clients){if(r.writableLength>65536){r.destroy();clients.delete(r)}else r.write(frame)}};
const files={'/':['index.html','text/html; charset=utf-8'],'/panel.js':['panel.js','text/javascript; charset=utf-8'],'/systems.js':['systems.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
for(const asset of ['engineer.js','engineer-layout.mjs','engineer.css','ap-modes.mjs','ap-knobs.js']){
 files['/'+asset]=[asset,asset.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'];
}
const engineerDemo=demo?makeDemo():null;
const server=http.createServer(async(req,res)=>{
 if(req.method==='POST' && (req.url==='/engineer/set' || req.url==='/ap/set')) {
   return controlRequest(req,res,port,input=>{
     const method = req.url === '/ap/set' ? 'setMode' : 'set';
     if(demo)return engineerDemo[method](input);
     if(latest.status!=='live' || !connector?.engineer?.active)throw Error('Felis engineer unavailable');
     return connector.engineer[method](input);
   });
 }
 if(req.method!=='GET'){res.writeHead(405).end();return}
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/events') {res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','Connection':'keep-alive'});res.write(`data: ${JSON.stringify(latest)}\n\n`);clients.add(res);res.on('close',()=>clients.delete(res));return;}
 if(!Object.hasOwn(files,path)){res.writeHead(404).end();return;}
 try{const [f,m]=files[path];res.writeHead(200,{'Content-Type':m,'Cache-Control':'no-cache'});res.end(await readFile(new URL('./public/'+f,import.meta.url)));}catch{res.end()}
});
server.listen(port,'127.0.0.1',()=>console.log(`OpenFlightDeck: http://127.0.0.1:${port} (${demo?'DEMO':'LIVE'})`));
let connector,timer;
if(demo){let start=Date.now();timer=setInterval(()=>{const t=(Date.now()-start)/1000;publish({modes:engineerDemo.modeSnapshot(),engineer:engineerDemo.snapshot(),status:'demo',detail:'Synthetic data — not connected to simulator',values:{fuelOnBoard:58000,engineCount:4,engineN1:[83.934784,83.93556,83.93752,83.934586].map((v,i)=>v+2*Math.sin(t/6+i)),engineN2:[94.17148,94.17167,94.17214,94.17143],engineEGT:[706.68463,708.95276,715.191,706.02856],engineITT:[733.76385,736.11914,742.597,733.0826],engineEPR:[1.4154029,1.4142364,1.4143138,1.4142497],engineFF:[0.7992996,0.7998011,0.807283,0.79638743].map(v=>v*3600),flapSelected:[0,.25,.75][Math.floor(t/12)%3],flapActual:[0,.25,.75][Math.floor(t/12)%3],flapAngle1:[[0,0],[10,10],[30,30]][Math.floor(t/12)%3],flapAngle2:[0,0],flapDisagree:0,ias:260+30*Math.sin(t/8),mach:.557,pitch:4+6*Math.sin(t/4),roll:22*Math.sin(t/6),heading:(145+t*2)%360,altitude:20800+600*Math.sin(t/8),standbyAltitude:21000+600*Math.sin(t/8),radioAltitude:850+500*Math.sin(t/7),vsi:1400*Math.cos(t/8),groundSpeed:379,baro:29.73,standbyBaro:29.92,dh:200,maxIas:350,headingBug:160,mcpSpeed:Math.floor(t/12)%2===0?250:.820,mcpMachMode:Math.floor(t/12)%2,mcpAltitude:31000,mcpCourse1:148,mcpVerticalSpeed:[1500,0,-800][Math.floor(t/8)%3],course:150,source:0,hdef:Math.sin(t/5),vdef:Math.sin(t/7),hValid:1,vValid:1,fromTo:1,fdOn:1,fdPitch:5,fdRoll:0,dme1:34.2,dme2:0,dme1Valid:1,dme2Valid:0,hsiDistance:34.2,hsiDmeValid:1,nav1Bearing:190,nav2Bearing:90,nav1Id:'DEMO',nav2Id:'DEMO',nav1Type:4,nav2Type:4,adf1Bearing:70,adf2Bearing:210,adf1Id:'NDB',adf2Id:'NDB'}})},100)}else{connector=new XPlaneConnector(xp,publish);connector.run()}
const stop=()=>{clearInterval(timer);connector?.stop();for(const r of clients)r.end();server.close(()=>process.exit(0));};process.on('SIGINT',stop);process.on('SIGTERM',stop);
