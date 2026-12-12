# Optional Chromium/Playwright UI regression test, no runtime dependency.
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os, subprocess
root=Path(__file__).resolve().parents[1]
values=dict(fuelOnBoard=58000,ias=280,mach=.82,pitch=2,roll=3,heading=183,altitude=31017,standbyAltitude=31200,radioAltitude=30000,vsi=1700,groundSpeed=515,baro=29.73,standbyBaro=29.92,dh=200,maxIas=350,headingBug=183,mcpSpeed=.82,mcpMachMode=1,mcpAltitude=31000,mcpCourse1=270,mcpVerticalSpeed=1700,course=270,source=0,hValid=1,vValid=1,hdef=0,vdef=0,fromTo=1,fdOn=1,fdPitch=3,fdRoll=4,dme1=12.5,dme1Valid=1,engineCount=4,engineN1=[83.934784,83.93556,83.93752,83.934586],engineN2=[94.17148,94.17167,94.17214,94.17143],engineEGT=[706.68463,708.95276,715.191,706.02856],engineITT=[733.76385,736.11914,742.597,733.0826],engineEPR=[1.4154029,1.4142364,1.4143138,1.4142497],engineFF=[v*3600 for v in [.7992996,.7998011,.807283,.79638743]],flapSelected=0,flapActual=0,flapAngle1=[0]*56,flapAngle2=[0]*56,flapDisagree=0)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);page=browser.new_page(viewport={'width':1600,'height':900});errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
 # Browser navigation is blocked in this sandbox; inline the identical module source.
 html=(root/'public/index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'public/style.css').read_text()+'</style>').replace('<script type="module" src="panel.js"></script>','')
 def inline_module(file,exports):
  source=(root/'public'/file).read_text()
  source='\n'.join(line for line in source.splitlines() if not line.startswith('import ')).replace('export ','')
  names=','.join(exports)
  return 'const {'+names+'}=(()=>{'+source+';return {'+names+'};})();'
 html=html.replace('<link rel="stylesheet" href="engineer.css">','<style>'+(root/'public/engineer.css').read_text()+'</style>')
 system=inline_module('systems.js',['initSystems','fdDisplacement'])+inline_module('engineer-layout.mjs',['fields','sections'])+inline_module('engineer.js',['updateEngineer'])+inline_module('ap-modes.mjs',['modeSelectors'])+inline_module('ap-knobs.js',['initModeKnobs'])
 panel='\n'.join(line for line in (root/'public/panel.js').read_text().splitlines() if not line.startswith('import '))
 page.evaluate("""()=>{const store={};Object.defineProperty(window,'localStorage',{value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v)}});window.EventSource=class {constructor(){window.testStream=this;}};}""")
 def load():
  page.set_content(html);page.evaluate('(code)=>{const script=document.createElement("script");script.textContent="(()=>{ "+code+"\\n})();";document.body.append(script);}',system+'\n'+panel);page.wait_for_function('!!window.testStream')
 load()
 def send(v,status='live'):
  page.evaluate('(m)=>window.testStream.onmessage({data:JSON.stringify(m)})',dict(status=status,detail='Injected test snapshot · Felis 742',values=v));page.wait_for_timeout(100)
 send(values);assert page.locator('#panel').get_attribute('viewBox')=='0 0 1770 824';assert page.locator('svg text').filter(has_text='ENG 4').count()==1;assert page.locator('svg text').filter(has_text='11.53').count()==1;assert page.locator('svg text').filter(has_text='58.00').count()==1;assert page.locator('svg text').filter(has_text='05:01').count()==1;assert page.locator('#fd-bars').get_attribute('visibility')=='visible';send(dict(values,fdOn=0));assert page.locator('#fd-bars').get_attribute('visibility')=='hidden';send(dict(values,fdPitch=None));assert page.locator('#fd-bars').get_attribute('visibility')=='hidden';send(values);assert page.locator('svg text').filter(has_text='1.42').count()==1;assert page.locator('svg text').filter(has_text='1.415').count()==0
 send(dict(values,fdMode='ratio',fdPitchRatio=.5,fdRollRatio=-.75,fdPitch=None,fdRoll=None));page.wait_for_timeout(600);assert page.locator('#fd-bars').get_attribute('visibility')=='visible';assert page.locator('#fd-bars path').nth(0).get_attribute('transform')=='translate(0 -20)';assert page.locator('#fd-bars path').nth(1).get_attribute('transform')=='translate(-30 0)';page.click('#customize');page.uncheck('#opt-fd');page.click('#settings-close');assert page.locator('#fd-bars').get_attribute('visibility')=='hidden';load();send(values);assert page.locator('#fd-bars').get_attribute('visibility')=='hidden';page.click('#customize');assert not page.is_checked('#opt-fd');page.check('#opt-fd');page.click('#settings-close');send(dict(values,fdMode='ratio',fdPitchRatio=.5,fdRollRatio=-.75,fdPitch=None,fdRoll=None));assert page.locator('#fd-bars').get_attribute('visibility')=='visible';
 if os.environ.get('PREVIEW'):page.screenshot(path=os.environ['PREVIEW'])
 page.click('#engines');assert page.locator('#panel').get_attribute('viewBox')=='0 0 1200 824';page.click('#engines');page.click('#customize');page.uncheck('#opt-EPR');page.check('#opt-ITT');page.select_option('#opt-fuel','kg');page.select_option('#opt-flapMode','percent');page.click('#settings-close');send(dict(values,engineCount=2,flapSelected=.5,flapActual=.25));assert page.locator('svg text').filter(has_text='ENG 4').count()==0;assert page.locator('svg text').filter(has_text='5757').count()==1;assert page.locator('svg text').filter(has_text='SEL 50% · DIFF').count()==1;page.click('#theme');load();send(values);assert page.locator('body').get_attribute('class')=='day';page.click('#customize');assert page.is_checked('#opt-ITT');assert not page.is_checked('#opt-EPR');page.click('#settings-reset');page.click('#settings-close');page.set_viewport_size({'width':800,'height':600});send(dict(values,engineCount=1));assert page.locator('svg text').filter(has_text='ENG 2').count()==0;send({},'offline');assert page.locator('#overlay').is_visible();assert not errors,errors
 engineer=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {makeDemo} from './engineer-demo.mjs';console.log(JSON.stringify(makeDemo().snapshot()))"],cwd=root))
 widths=[]
 for w,h in [(1920,950),(3840,2030)]:
  page.set_viewport_size(dict(width=w,height=h))
  page.evaluate("(m)=>window.testStream.onmessage({data:JSON.stringify(m)})",dict(status='demo',detail='Synthetic',engineer=engineer,values=values))
  page.click('#engineer-tab')
  layout=page.locator('#engineer-panel').evaluate("""p=>({
    overflow:p.scrollWidth-p.clientWidth,
    fuelBottom:p.querySelector('.fe-fuel').getBoundingClientRect().bottom,
    width:p.querySelector('#fe-board').getBoundingClientRect().width
  })""")
  assert layout['overflow']==0 and layout['width']>.95*w,layout
  assert layout['fuelBottom']<=h,layout
  widths.append(layout['width'])
  assert page.locator('#fe-engine-view').is_hidden()
  page.click('#fe-engine')
  assert page.locator('#fe-engine-view').is_visible() and page.locator('#fe-board').is_hidden()
  page.click('#fe-back')
  assert page.locator('#fe-engine').is_hidden() and page.locator('#fe-engine').is_disabled()
 assert widths[1]>1.95*widths[0]
 modes=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {makeDemo} from './engineer-demo.mjs';console.log(JSON.stringify(makeDemo().modeSnapshot()))"],cwd=root))
 def send_modes():
  page.evaluate("(m)=>window.testStream.onmessage({data:JSON.stringify(m)})",dict(status='live',detail='Felis 742',modes=modes,values=values))
 for w,h in [(1920,1080),(3840,2160)]:
  page.set_viewport_size(dict(width=w,height=h));send_modes()
  assert page.locator('#ap-modes').is_visible()
  assert page.get_by_role('button',name='Pitch mode V/S',exact=True).get_attribute('aria-pressed')=='true'
  assert page.get_by_role('button',name='Roll mode INS',exact=True).get_attribute('aria-pressed')=='true'
  assert page.locator('#ap-modes .ap-detents button').count()==10
  assert page.locator('#ap-modes button').evaluate_all("(buttons)=>buttons.every(b=>{const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b})")
  baro=page.get_by_text('BAROMETRIC ALTITUDE',exact=True).bounding_box()
  knobs=page.locator('#ap-modes').bounding_box();assert knobs['y']+knobs['height'] < baro['y']
 send({},'offline');assert page.locator('#ap-modes').is_hidden()

 assert not errors,errors
 browser.close()
 print('Flight instruments and Engineer layout, navigation and scaling PASS')
