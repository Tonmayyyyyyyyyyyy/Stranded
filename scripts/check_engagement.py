"""Fresh entry, hands-on prediction loop, expedition preservation and optional local feedback."""
from pathlib import Path
import json,re
from playwright.sync_api import sync_playwright
out=Path('work/engagement-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);context=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True);page=context.new_page();errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173');page.get_by_role('button',name='Make your first discovery',exact=True).wait_for()
 assert not page.get_by_role('button',name='Crew adventures · nine short journeys',exact=True).is_visible()
 page.screenshot(path=str(out/'entry-desktop.png'))
 page.evaluate("()=>{const g=__game.getState();g.newGame(42,{...g.settings,difficulty:'navigator',sound:false},2);__clock.t=12345;__game.setState({phase:'title',savedT:12345,navigatorName:'Original Navigator',readings:[{id:'original',key:'g',value:9,at:12,kept:true,note:'Original field record'}]})}")
 page.get_by_role('button',name='Make your first discovery',exact=True).click();page.get_by_role('heading',name='Make one measurement',exact=True).wait_for()
 assert page.get_by_text('Discovery recorded in your Codex',exact=True).count()==0
 assert page.evaluate('__game.getState().readings.length')==0;assert page.evaluate('Object.keys(__game.getState().sheet).length')==0
 page.keyboard.press('F2');page.get_by_role('switch',name='Pendulum swing counter',exact=False).click();page.keyboard.press('Escape')
 def measure(wait_ms):
  ticks=page.get_by_text('Read the visible ruler ticks',exact=True)
  if not ticks.locator('..').evaluate('(e)=>e.open'):ticks.click()
  text=page.get_by_text('The bob centre falls between',exact=False).inner_text();numbers=re.findall(r'\d+\.\d+',text)
  page.get_by_label('Length scale hairline in metres').fill(str((float(numbers[0])+float(numbers[1]))/2))
  page.get_by_role('button',name='Release',exact=True).click();page.get_by_role('button',name='Start',exact=True).click();page.wait_for_timeout(wait_ms);page.get_by_role('button',name='Stop',exact=True).click()
  page.get_by_role('button',name='Calculate g',exact=True).click();page.get_by_role('button',name='Keep reading',exact=True).click()
 measure(8000)
 page.get_by_role('heading',name='Ask a question you can test',exact=True).wait_for()
 page.reload();page.get_by_role('button',name='Resume expedition',exact=True).click();page.get_by_role('heading',name='Ask a question you can test',exact=True).wait_for()
 assert page.evaluate('__game.getState().practiceReturn.state.readings[0].id')=='original'
 trial=page.get_by_role('region',name='Pendulum field trial') if page.get_by_role('region',name='Pendulum field trial').count() else page.locator('[aria-label="Pendulum field trial"]')
 trial.get_by_label('Forecast (s)',exact=True).fill('3')
 trial.get_by_role('button',name='Log forecast',exact=False).click()
 page.get_by_role('heading',name='Try your prediction with the real rig',exact=True).wait_for()
 measure(10000)
 page.get_by_role('heading',name='You have evidence to think about',exact=True).wait_for()
 assert page.evaluate('__game.getState().predictions.at(-1).result.points')==0
 page.screenshot(path=str(out/'discovery-reflection.png'))
 page.get_by_role('button',name='Return to my previous screen',exact=True).click()
 assert page.evaluate('__game.getState().chapter')==2 and page.evaluate('__game.getState().readings[0].id')=='original' and page.evaluate('__clock.t')==12345
 page.get_by_text('Other ways to play',exact=True).click();page.get_by_role('button',name='Experience notes · optional',exact=True).click()
 page.get_by_label('What interested you today?',exact=True).select_option(label='A short return visit')
 page.get_by_role('button',name='Preview my notes',exact=True).click()
 with page.expect_download() as download:page.get_by_role('button',name='Download these notes',exact=True).click()
 download.value.save_as(out/'experience.json');feedback=json.loads((out/'experience.json').read_text());assert feedback['interest']=='A short return visit' and 'navigatorName' not in feedback
 page.keyboard.press('Escape')
 page.evaluate("()=>{const g=__game.getState();g.set({phase:'play',screen:'hub',settings:{...g.settings,difficulty:'cadet'},actsSeen:[1,2,3,4,5],storyPreference:'logs',narrative:{...g.narrative,active:null},storyQueue:[],echo:[]})}")
 page.get_by_text('Your question, your route home',exact=True).click()
 page.get_by_role('button',name='Refine a gravity reading',exact=True).click();assert page.evaluate('__game.getState().screen')=='pendulum'
 page.get_by_role('button',name='Menu',exact=True).click();page.get_by_text('Your question, your route home',exact=True).click();page.get_by_role('button',name='Refine a gravity reading',exact=True).click();assert page.get_by_role('heading',name='Expedition',exact=True).count()==0
 # Route explanations cannot bypass expert/challenge formula restrictions.
 page.evaluate("()=>{const g=__game.getState();g.set({readings:[...Array.from({length:3},(_,i)=>({id:'g'+i,key:'g',value:9,at:i,kept:true,note:''})),...Array.from({length:3},(_,i)=>({id:'r'+i,key:'R1',value:6e6,at:i,kept:true,note:''}))],sheet:{},settings:{...g.settings,difficulty:'cadet',formulas:true,freeRoam:false}})}")
 page.get_by_role('button',name='Menu',exact=True).click();route=page.locator('.modal .journey-options');route.locator('summary').first.click();assert 'M = gR' in route.inner_text()
 page.evaluate("()=>{const g=__game.getState();g.set({settings:{...g.settings,difficulty:'legend',formulas:true}})}");assert 'M = gR' not in route.inner_text()
 page.evaluate("()=>{const g=__game.getState();g.set({settings:{...g.settings,difficulty:'navigator',formulas:true,challenges:['noFormula']}})}");assert 'M = gR' not in route.inner_text()
 context.close()
 # A short phone viewport should initially present only the recommended entry and access.
 context=b.new_context(viewport={'width':390,'height':744},device_scale_factor=2,is_mobile=True,has_touch=True);page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173');page.get_by_role('button',name='Make your first discovery',exact=True).wait_for()
 assert page.locator('.title-wrap').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
 page.screenshot(path=str(out/'entry-mobile.png'));page.get_by_text('Other ways to play',exact=True).tap();page.get_by_role('button',name='🔭 Free Roam',exact=True).tap()
 assert page.get_by_role('heading',name='Free Roam',exact=True).is_visible()
 page.keyboard.press('Escape');page.get_by_role('button',name='Make your first discovery',exact=True).tap();page.get_by_role('heading',name='Make one measurement',exact=True).wait_for()
 page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
 card=page.locator('.first-discovery');card.scroll_into_view_if_needed();bounds=card.bounding_box();assert bounds['x']>=0 and bounds['x']+bounds['width']<=391,bounds
 page.screenshot(path=str(out/'first-discovery-mobile-large.png'))
 page.get_by_role('button',name='Find the ruler',exact=True).tap();assert page.get_by_label('Length scale hairline in metres').is_visible()
 page.get_by_role('button',name='Explore this practice camp freely',exact=True).tap();assert page.locator('.missions').count()==0
 page.get_by_role('button',name='Menu',exact=True).tap();page.get_by_role('button',name='Return to my preserved expedition',exact=True).tap();page.get_by_role('button',name='Make your first discovery',exact=True).wait_for()
 assert not errors,errors
 print(json.dumps({'hands_on_measure_predict_test_reflect':True,'previous_expedition_restored':True,'local_feedback_export':True,'mobile_entry_and_free_roam':True,'errors':errors}));b.close()
