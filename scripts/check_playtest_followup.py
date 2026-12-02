"""Engineering regression for explicit descent pacing and reserved recognition.

Dev server on localhost:5173. Fixtures place a real flight near descent and
trigger a profile award; this does not claim an earned patch/manual landing.
Run without other heavy browser jobs to measure wall-clock playback reliably.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright,expect
out=Path('work/internal-playtest-followup')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://localhost:5173/',wait_until='networkidle')
 page.get_by_role('button',name='Flight School',exact=False).click();page.get_by_role('button',name='Practice entry and landing',exact=True).click();page.get_by_role('button',name='Ready to fly',exact=True).click()
 page.evaluate('''()=>{const x=__prologue,s=x.sim.current;s.alt=11001;Object.assign(s.d,{x:0,y:x.terrain.height(0)+1500,vx:0,vy:-15,th:0,om:0})}''');page.wait_for_function("__prologue.sim.current.stage==='descent'")
 page.evaluate("Object.assign(__prologue.sim.current.d,{chute:'open',vx:0,vy:-15,th:0,om:0})")
 coast=page.get_by_role('button',name='Quiet descent · 4×',exact=True);expect(coast).to_be_enabled()
 def sample():
  return page.evaluate('''()=>new Promise(resolve=>{const start=performance.now(),before={...__prologue.sim.current.d};setTimeout(()=>resolve({wall:(performance.now()-start)/1000,dt:__prologue.sim.current.d.t-before.t,fuel:__prologue.sim.current.d.fuel-before.fuel}),1200)})''')
 normal=sample();coast.click();fast=sample();assert 3.4<fast['dt']/fast['wall']<4.6,fast;assert .7<normal['dt']/normal['wall']<1.3,normal;assert fast['fuel']==0
 page.screenshot(path=str(out/'quiet-descent-desktop.png'))
 page.get_by_role('region',name='Landing flight').focus();page.keyboard.down('d');page.wait_for_timeout(120);page.keyboard.up('d');expect(coast).to_have_attribute('aria-pressed','false')
 page.evaluate("Object.assign(__prologue.sim.current.d,{y:__prologue.terrain.height(0)+600,vx:0,vy:-15,th:0,om:0,chute:'open'})");expect(coast).to_be_enabled();coast.click();page.evaluate("__prologue.sim.current.d.y=__prologue.terrain.height(0)+349");expect(coast).to_have_attribute('aria-pressed','false')
 page.get_by_role('button',name='Pause flight',exact=True).click();before=page.evaluate('__prologue.sim.current.d.t');page.wait_for_timeout(300);assert page.evaluate('__prologue.sim.current.d.t')==before
 page.get_by_role('button',name='Exit practice',exact=True).click()
 # Engineering fixture: trigger a new real reward while the next lesson is open.
 page.get_by_role('button',name='Open · A pendulum is a gravity meter',exact=True).click()
 page.evaluate("()=>{const r=__game.getState().schoolRewards;__game.setState({schoolRewards:{...r,lastAward:{id:'patch:exercise:gravity:qa',module:'exercise:gravity',earnedAt:Date.now()}}})}")
 msg=page.get_by_role('status',name='Flight School recognition',exact=True);expect(msg).to_be_visible()
 heading=page.get_by_role('dialog',name='A pendulum is a gravity meter',exact=True).get_by_role('heading',name='A pendulum is a gravity meter',exact=True);assert msg.bounding_box()['y']>=heading.bounding_box()['y']+heading.bounding_box()['height']
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(out/'recognition-inline-phone.png'))
 assert page.locator('body').evaluate('e=>e.scrollWidth<=innerWidth')
 assert not errors,errors
 (out/'pacing-feedback.json').write_text(json.dumps({'normal':normal,'fast':fast,'manual_cancel':True,'approach_cancel':True,'pause_freezes':True,'recognition_inline':True,'errors':errors},indent=2));print((out/'pacing-feedback.json').read_text());b.close()
