"""Engineering UI fixtures for worksheet presentation; Vite on 5173.

Exercises named quantities, filtering, selection and constellation focus on
four chapter variants/four layouts. Asserts that views never modify evidence,
entered estimates, flight reserve or simulation time. No campaign progress.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json
root=Path('work/graphics-implementation/navigation');root.mkdir(parents=True,exist_ok=True)
errors=[];results=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':900});page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:5173/',wait_until='networkidle')
 for chapter in [1,7,8,9]:
  page.evaluate('''chapter=>{__game.getState().newGame(316,{difficulty:'navigator',sound:false,survival:false,formulas:true,freeRoam:true},chapter);__game.setState({phase:'play',screen:'sheet',storyPreference:'logs',storyQueue:[],echo:[],actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:0}});__clock.paused=true;__clock.emit();}''',chapter)
  for w,h in [(1440,900),(390,844),(844,390),(320,568)]:
   page.set_viewport_size({'width':w,'height':h})
   before=page.evaluate('JSON.stringify([__game.getState().sheet,__game.getState().readings,__game.getState().penaltyDv,__clock.t])')
   page.get_by_role('button',name='Quantities',exact=True).click()
   search=page.get_by_role('searchbox',name='Find a quantity',exact=True);search.fill('gravity')
   expect(page.get_by_role('region',name='Navigation quantities')).to_be_visible()
   row=page.locator('.worksheet-quantity').first;expect(row).to_contain_text('Your entry');row.click()
   expect(page.locator('[data-tut="sheet-panel"]')).to_contain_text('Your entered estimate')
   search.fill('no-such-quantity');expect(page.get_by_text('No quantity matches. Try its name or symbol.',exact=True)).to_be_visible();search.fill('')
   page.get_by_role('button',name='Constellation',exact=True).click();page.get_by_role('button',name='Focus selected inputs',exact=True).click()
   expect(page.locator('[data-tut="sheet-node-g"]')).to_have_attribute('aria-pressed','true')
   after=page.evaluate('JSON.stringify([__game.getState().sheet,__game.getState().readings,__game.getState().penaltyDv,__clock.t])');assert before==after,(chapter,w,'view changed scientific state')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(chapter,w)
   if chapter==8:page.screenshot(path=str(root/f'stellar-worksheet-{w}.png'))
   results.append({'chapter':chapter,'viewport':[w,h],'list_search_selection':True,'diagram_focus':True,'scientific_state_unchanged':True})
 assert not errors,errors;b.close()
(root/'results.json').write_text(json.dumps({'cases':results,'errors':errors},indent=2));print('PASS',len(results),'navigation-view cases; no changes to observations, model, reserve or time')
