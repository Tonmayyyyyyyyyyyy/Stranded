"""Landing telemetry reflow and steering explanations, using explicit near-descent fixtures."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('work/landing-readability');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);errors=[];runs=[]
 for width,height,scale in [(1440,900,1),(1366,768,1),(1024,768,1),(900,600,1.3),(1280,500,1),(900,500,1.3),(844,390,1),(844,390,1.3),(390,844,1.3)]:
  page=b.new_page(viewport={'width':width,'height':height});page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173');page.get_by_role('button',name='Start journey',exact=True).wait_for()
  page.evaluate('''scale=>{const g=__game.getState();g.newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true},2);__game.setState({accessibility:{...g.accessibility,textSize:scale},storyQueue:[],echo:[]})}''',scale)
  page.get_by_role('combobox',name='Attitude hold',exact=True).wait_for()
  page.evaluate('''()=>{const s=__prologue.sim.current;s.stage='entry';s.alt=11001;Object.assign(s.d,{x:0,y:__prologue.terrain.height(0)+8000,vx:20,vy:-30,th:.4})}''')
  page.wait_for_function("__prologue.sim.current.stage==='descent'")
  page.get_by_role('button',name='Pause flight',exact=True).click()
  hud=page.get_by_role('region',name='Flight telemetry · scroll for all readings',exact=True)
  # Keep the wrapped toolbar, instructions and side panels in separate areas.
  assert page.locator('.flight-toolbar').bounding_box()['y']+page.locator('.flight-toolbar').bounding_box()['height']<=page.locator('.prologue-echo').bounding_box()['y']+1
  a=page.locator('.flight-attitude').bounding_box();z=hud.bounding_box();assert a['x']+a['width']<=z['x']+1 or z['x']+z['width']<=a['x']+1,(a,z)
  for item in ['.flight-attitude','.prologue-hud']:
   a=page.locator(item).bounding_box();z=page.locator('.prologue-echo').bounding_box();assert a['x']+a['width']<=z['x']+1 or z['x']+z['width']<=a['x']+1 or z['y']+z['height']<=a['y']+1,(item,a,z)
  # Every label/value pair stays inside its own column, including long chute and braking labels.
  assert hud.evaluate('''e=>[...e.querySelectorAll('dt')].every(dt=>{let a=dt.getBoundingClientRect(),d=dt.nextElementSibling,b=d.getBoundingClientRect(),box=e.getBoundingClientRect();return (a.right<=b.left+1||a.bottom<=b.top+1)&&a.left>=box.left&&b.right<=box.right+1})''')
  assert hud.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
  engine=page.get_by_role('group',name='Engine throttle').bounding_box();box=hud.bounding_box();assert box['y']+box['height']<=engine['y']+1,(width,height,box,engine)
  page.screenshot(path=str(out/f'landing-{width}-{scale}.png'))
  holds=page.get_by_role('combobox',name='Attitude hold',exact=True)
  for hold,words in [('off','You steer the nose'),('kill-rotation','Stops the spin'),('level','Turns the nose upright'),('retrograde','Points against your motion')]:
   holds.select_option(hold);assert words in page.locator('#selected-hold-explanation').inner_text()
  page.get_by_role('button',name='Explain holds',exact=True).click();dialog=page.get_by_role('dialog',name='Understand the steering menu',exact=True)
  assert 'does not choose your throttle' in dialog.inner_text()
  stage_t=page.evaluate('__prologue.sim.current.stageT');page.wait_for_timeout(250);assert page.evaluate('__prologue.sim.current.stageT')==stage_t
  dialog.get_by_role('button',name='Back to paused flight',exact=True).click();assert page.get_by_role('button',name='Ready to fly',exact=True).is_visible()
  page.get_by_role('button',name='Landing view',exact=True).click();dialog=page.get_by_role('dialog',name='Landing view · camera and markers',exact=True)
  assert 'They do not steer, brake or choose a landing site' in dialog.inner_text();dialog.get_by_role('slider',name='Camera zoom',exact=True).fill('1.2')
  dialog.get_by_role('button',name='Back to paused flight',exact=True).click();assert page.evaluate('__prologue.controls.paused')
  runs.append({'width':width,'height':height,'text_scale':scale,'bounded_metrics':True,'paused_explanations':True});page.close()
 assert not errors,errors
 print(json.dumps({'runs':runs,'errors':errors}));b.close()
