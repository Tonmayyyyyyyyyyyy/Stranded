"""Omission-audit UI regression on localhost:5173.

Explicit save/flight fixtures verify dated and legacy bearings, responsive
readout access and the open canopy. This is not a source-blind playthrough.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright,expect
out=Path('work/playtest-omission-audit');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://localhost:5173/',wait_until='networkidle')
 # Explicit engineering fixture: one legacy bearing and one new dated record.
 page.evaluate('''async()=>{const {newAdventure,keepAdventure}=await import('/src/game/adventures.ts');const g=__game.getState(),s={...newAdventure('ghost-signal'),stage:2,bearings:[{x:155,y:130,angle:-45},{x:300,y:300,angle:44.25,at:54.125}]};g.set({adventures:keepAdventure(g.adventures,s)});}''')
 page.get_by_role('button',name='Crew adventures · nine short journeys',exact=True).click();page.locator('.adventure-card').filter(has=page.get_by_role('heading',name='The Ghost Signal',exact=True)).click()
 log=page.locator('.adventure-bearing-log');log.locator('summary').click();expect(log.get_by_text('Not recorded',exact=True)).to_be_visible();expect(log.get_by_role('cell',name='315.0',exact=True)).to_be_visible();expect(log.get_by_role('cell',name='54.1',exact=True)).to_be_visible()
 for w,h in [(1440,900),(390,844),(320,568)]:
  page.set_viewport_size({'width':w,'height':h});log.scroll_into_view_if_needed();assert page.locator('body').evaluate('e=>e.scrollWidth<=innerWidth');page.screenshot(path=str(out/f'bearings-{w}.png'))
 page.get_by_role('button',name='Save & return',exact=True).click();page.keyboard.press('Escape');page.reload(wait_until='networkidle');assert page.evaluate("__game.getState().adventures.saves['ghost-signal'].bearings[1].at")==54.125
 page.set_viewport_size({'width':1440,'height':900});page.get_by_role('button',name='Flight School',exact=False).click();page.get_by_role('button',name='Practice entry and landing',exact=True).click();page.get_by_role('button',name='Ready to fly',exact=True).click()
 page.evaluate('''()=>{const x=__prologue,s=x.sim.current;s.alt=11001;Object.assign(s.d,{x:0,y:x.terrain.height(0)+1000,vx:0,vy:-15,th:0,om:0})}''');page.wait_for_function("__prologue.sim.current.stage==='descent'");page.evaluate("Object.assign(__prologue.sim.current.d,{chute:'open',vx:0,vy:-15,th:0,om:0})");page.get_by_role('button',name='Pause flight',exact=True).click();page.wait_for_timeout(300)
 for w,h in [(1440,900),(390,844)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(400);page.screenshot(path=str(out/f'canopy-{w}.png'));assert page.locator('body').evaluate('e=>e.scrollWidth<=innerWidth')
 assert page.evaluate("__prologue.sim.current.d.chute==='open' && __prologue.controls.throttle===0")
 assert not errors,errors
 (out/'browser.json').write_text(json.dumps({'bearing_numeric_and_missing_date':True,'date_reload':True,'viewports':[1440,390,320],'canopy_open_state':True,'errors':errors},indent=2));print((out/'browser.json').read_text());b.close()
