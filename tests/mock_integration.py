import asyncio,json,subprocess,urllib.request,os,base64
from websockets.asyncio.server import serve
from pathlib import Path
root=Path(__file__).resolve().parents[1];mapping=json.loads((root/'datarefs.json').read_text());count=0
felis=os.environ.get('TEST_FELIS')=='1'
if felis: mapping.update({'aircraftPathId':'sim/aircraft/view/acf_relative_path','aircraftAuthorId':'sim/aircraft/view/acf_author','aircraftNameId':'sim/aircraft/view/acf_ui_name','felisVsWheel':'B742/AP_panel/VS_rotary','felisFdOn':'B742/INT_AP/FD_on','felisFdPitchRatio':'B742/ADI/pitch_dir_ratio','felisFdRollRatio':'B742/ADI/roll_dir_ratio'})
async def process(conn,req):
 if req.path=='/api/capabilities': return conn.respond(200,json.dumps({'api':{'versions':['v3']}}))
 if req.path=='/api/v3/datarefs': return conn.respond(200,json.dumps({'data':[{'id':i+1,'name':n} for i,n in enumerate(mapping.values())]}))
async def handler(ws):
 global count
 count+=1
 msg=json.loads(await ws.recv());assert msg['type']=='dataref_subscribe_values';assert len(msg['params']['datarefs'])==(67 if felis else 60)
 first={'1':250,'2':.7,'3':4,'4':2,'15':180,'43':250,'44':0,'45':12000,'46':270,'47':1500}
 first.update({'23':1,'24':5,'25':-7,'48':4,'49':[83.9,84,83.8,84.1,0,0],'54':[.8,.8,.8,.8,0,0],'55':.25,'56':.25,'57':[0,10,10,0],'58':[0,0],'59':0,'60':58000})
 second={'1':260,'43':.82,'44':1,'47':-800}
 if felis:
  first.update({'47':0,'61':base64.b64encode(b'Aircraft/Felis 747-200/B742.acf').decode(),'62':base64.b64encode(b'Felis').decode(),'63':base64.b64encode(b'Boeing 747-200').decode(),'64':2.013912,'65':[1,1],'66':[.01982031,.5],'67':[.00028897717,-.5]})
  second.update({'47':0,'64':-1.0078552,'66':[-.5,.9],'67':[.75,-.9]})
 await ws.send(json.dumps({'type':'result','req_id':1,'success':True}));await ws.send(json.dumps({'type':'dataref_update_values','data':first}));await asyncio.sleep(.2);await ws.send(json.dumps({'type':'dataref_update_values','data':second}));await asyncio.sleep(.3);await ws.close()
async def main():
 async with serve(handler,'127.0.0.1',18765,process_request=process):
  p=await asyncio.create_subprocess_exec('node','server.mjs','--port=18090','--xp=http://127.0.0.1:18765',cwd=root,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.PIPE)
  try:
   await asyncio.sleep(.25)
   def read():
    with urllib.request.urlopen('http://127.0.0.1:18090/events',timeout=8) as r:
     out=[]
     for line in r:
      if line.startswith(b'data: '):
       m=json.loads(line[6:]);out.append(m)
       if len([x for x in out if x['status']=='live' and x['values'].get('ias')==260])>=2: return out
    return out
   out=await asyncio.wait_for(asyncio.to_thread(read),10)
   print([(x['status'],x['values'].get('ias'),x['values'].get('mach')) for x in out]);assert count>=2;assert all((x['values']['fdOn']==1 and (x['values'].get('fdMode')=='ratio' and x['values']['fdPitchRatio']==-.5 and x['values']['fdRollRatio']==.75 and x['values']['fdPitch'] is None if felis else x['values']['fdPitch']==5 and x['values']['fdRoll']==-7)) for x in out if x['status']=='live' and x['values']['ias']==260);assert all(x['values']['fuelOnBoard']==58000 and x['values']['engineFF']==[2880]*4 and x['values']['engineCount']==4 and x['values']['flapAngle1']==[0,10,10,0] for x in out if x['status']=='live' and x['values']['ias']==260);assert any(x['status']=='offline' and not x['values'] for x in out);assert all(x['values']['mach']==.7 for x in out if x['status']=='live' and x['values']['ias']==260);assert all(x['values']['mcpSpeed']==.82 and x['values']['mcpMachMode']==1 and x['values']['headingBug']==180 and x['values']['mcpAltitude']==12000 and x['values']['mcpCourse1']==270 and x['values']['mcpVerticalSpeed']==(-1000 if felis else -800) for x in out if x['status']=='live' and x['values']['ias']==260);assert all(('Felis 742' if felis else 'Standard') in x['detail'] for x in out if x['status']=='live');print('Mock REST/WebSocket -> SSE, partial update, disconnect and reconnect: PASS', 'Felis' if felis else 'Standard')
  finally:
   p.terminate();await p.wait()
asyncio.run(main())
