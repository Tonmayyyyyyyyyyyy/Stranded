# Desktop/mobile reward flows; run against npm run dev on port 5173.
from playwright.sync_api import sync_playwright
import json,pathlib
root=pathlib.Path('work/rewards-browser');root.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 c=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True)
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://localhost:5173/');page.get_by_role('button',name='Crew adventures · nine short journeys').click()
 assert page.locator('.adventure-card').count()==9
 page.screenshot(animations="disabled",path=str(root/'field-book-desktop.png'))
 page.locator('.adventure-card').filter(has=page.get_by_role('heading',name='Last Light',exact=True)).click()
 page.get_by_role('button',name='Start / resume',exact=True).click();page.keyboard.press('d');page.keyboard.down('d');page.wait_for_timeout(1800);page.keyboard.up('d');page.keyboard.press('p')
 assert page.get_by_text('PAUSED · plan your next move',exact=True).is_visible()
 page.get_by_role('button',name='Save & return',exact=True).click()
 stored=page.evaluate("__game.getState().adventures.saves['last-light']")
 assert stored['x']>60,stored
 page.get_by_role('button',name='Close',exact=True).last.click();page.reload();page.get_by_role('button',name='Crew adventures · nine short journeys').click();page.locator('.adventure-card').filter(has=page.get_by_role('heading',name='Last Light',exact=True)).click()
 assert page.evaluate("__game.getState().adventures.saves['last-light'].x")==stored['x']
 page.get_by_role('button',name='Save & return',exact=True).click()
 names=['The Ghost Signal','A Dawn for Tabakova','The Glass Garden','The Lantern Landing','The Quiet Grid','Under the Moving Shadow','The Drifting Recorder','The Blue Crossing']
 for name in names:
  page.locator('.adventure-card').filter(has=page.get_by_role('heading',name=name,exact=True)).click()
  assert page.locator('.adventure-field').is_visible()
  if name in ['A Dawn for Tabakova','The Lantern Landing']:page.screenshot(animations="disabled",path=str(root/(name.replace(' ','-')+'.png')))
  page.get_by_role('button',name='Save & return',exact=True).click()
 page.set_viewport_size({'width':390,'height':844});page.screenshot(animations="disabled",path=str(root/'field-book-mobile.png'))
 page.locator('.adventure-card').filter(has=page.get_by_role('heading',name='The Ghost Signal',exact=True)).click()
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.locator('.adventure-controls').scroll_into_view_if_needed();page.screenshot(animations="disabled",path=str(root/'controls-mobile.png'))
 page.get_by_role('button',name='Close',exact=True).last.click()
 page.evaluate("""()=>{const g=__game.getState();g.newGame(316,{...g.settings,sound:false,campaignRun:false});__clock.t=1000;__clock.paused=true;__game.setState({phase:'play',screen:'crew',savedT:1000,storyQueue:[],echo:[],sheet:{g:{value:9,sigma:.4}},navigatorName:'Rin'});} """)
 page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click()
 assert page.get_by_role('heading',name='Selected field notes',exact=True).is_visible()
 assert page.evaluate("__game.getState().atlas.at(-1).rows.length")==0
 page.locator('.journal-leaf textarea').first.fill('We checked the timing twice.')
 with page.expect_download() as d:page.get_by_role('button',name='Save share image',exact=True).click()
 d.value.save_as(root/'share-card.png')
 with page.expect_popup() as pop:page.get_by_role('button',name='Print / PDF journal',exact=True).click()
 printed=pop.value;printed.wait_for_selector('article');assert 'We checked the timing twice.' in printed.inner_text('body');printed.pdf(path=str(root/'journal.pdf'),print_background=True);printed.close()
 page.screenshot(animations="disabled",path=str(root/'journal-mobile.png'))
 page.get_by_role('button',name='Close',exact=True).last.click()
 page.get_by_text('Your ship, your colours',exact=True).click();page.get_by_role('button',name='sage',exact=True).click()
 assert page.evaluate('__game.getState().appearance.color')=='sage'
 assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--personal-accent').trim()")=='#a9c6a4'
 page.locator('input[placeholder="Kestrel"]').fill('Wayfarer')
 page.screenshot(animations="disabled",path=str(root/'crew-mobile.png'))
 print(json.dumps({'cards':9,'movement_save_resume':True,'mobile_width':390,'share_image':True,'print_pdf':True,'journal_annotations':True,'appearance':True,'page_errors':errors}))
 assert not errors,errors
 b.close()

# Local photograph persistence and share-link validation.
from playwright.sync_api import sync_playwright
import pathlib,json
root=pathlib.Path('work/rewards-browser')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 c=b.new_context(viewport={'width':1280,'height':900},accept_downloads=True)
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://localhost:5173/')
 setup={'v':1,'seed':316,'chapter':1,'mode':'cadet','rules':12,'scoring':2,'survival':False,'challenges':[],'assisted':False}
 from urllib.parse import quote
 page.goto('http://localhost:5173/?expedition='+quote(json.dumps(setup)))
 assert page.get_by_role('heading',name='A shared expedition',exact=True).is_visible();assert page.get_by_role('button',name='Launch this setup',exact=True).is_enabled()
 page.get_by_role('button',name='Close',exact=True).click()
 setup['rules']=11;page.goto('http://localhost:5173/?expedition='+quote(json.dumps(setup)))
 assert page.get_by_role('button',name='Launch this setup',exact=True).is_disabled()
 page.goto('http://localhost:5173/')
 page.evaluate("""()=>{const g=__game.getState();g.newGame(316,{...g.settings,sound:false,campaignRun:false});__clock.t=1000;__clock.paused=true;__game.setState({phase:'play',screen:'crew',savedT:1000,storyQueue:[],echo:[],sheet:{g:{value:9,sigma:.4}},navigatorName:'Rin'});} """)
 page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click();page.get_by_role('button',name='Close',exact=True).last.click()
 page.evaluate("""async()=>{
 const [{ArrivalFirstLook},React,ReactDOM,{currentWorld},{siteLocation}]=await Promise.all([import('/src/ui/launch/ArrivalFirstLook.tsx'),import('/node_modules/.vite/deps/react.js'),import('/node_modules/.vite/deps/react-dom_client.js'),import('/src/game/sim.ts'),import('/src/engine/flightSites.ts')]);
 const w=currentWorld(),site=siteLocation(w.system,'target',{lat:0,lon:0,height:0},'arrival');
 const host=document.createElement('div');document.body.append(host);const root=(ReactDOM.createRoot??ReactDOM.default.createRoot)(host);window.closePhoto=()=>{root.unmount();host.remove();};
 root.render((React.createElement??React.default.createElement)(ArrivalFirstLook,{sys:w.system,catalog:w.catalog,site,at:1000,logs:[],names:{target:'Test horizon'},onClose:window.closePhoto}));
 }""")
 page.locator('.first-look-canvas').wait_for();page.wait_for_timeout(250)
 with page.expect_download() as d:page.get_by_role('button',name='Save arrival photo',exact=True).click()
 d.value.save_as(root/'actual-arrival.png')
 page.get_by_text('Photograph downloaded and kept in your Navigator’s Journal on this device.',exact=True).wait_for()
 assert page.evaluate('__game.getState().memories.photos.length')==1
 page.get_by_role('button',name='Close',exact=True).last.click()
 page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click()
 page.locator('.memory-photo').wait_for();page.screenshot(animations='disabled',path=str(root/'journal-with-photo.png'))
 assert page.evaluate("__game.getState().atlas.at(-1).record.photos.length")==1
 page.get_by_role('button',name='Close',exact=True).last.click()
 # A new expedition preserves the unfinished card and its photo reference.
 page.evaluate("""()=>{const g=__game.getState();g.newGame(317,{...g.settings});__clock.paused=true;__game.setState({phase:'title'});}""")
 assert page.evaluate('__game.getState().atlas.some(c=>c.status==="unfinished"&&c.record.photos.length===1&&c.rows.length===0)')
 page.get_by_role('button',name='🗺 Atlas',exact=True).click();page.locator('.memory-card').click();page.locator('.memory-photo').wait_for()
 page.reload();assert page.evaluate('__game.getState().atlas.some(c=>c.record?.photos.length===1)')
 # The score explanation is available without opting into pacing telemetry.
 page.evaluate("""()=>{const g=__game.getState();g.newGame(318,{...g.settings,sound:false,campaignRun:false});__clock.paused=true;window.__botFill();__game.setState({phase:'results',pacingRecord:null,storyQueue:[],echo:[]});}""")
 page.get_by_text('How this score was calculated · version 2',exact=True).wait_for()
 page.get_by_text('How this score was calculated · version 2',exact=True).click()
 assert page.get_by_text('Effective challenge multiplier',exact=True).is_visible()
 assert page.get_by_text('Derived · unscored',exact=True).count()>0
 print(json.dumps({'share_link_validation':True,'arrival_png_and_indexeddb':True,'photo_in_journal':True,'new_run_preserves_unfinished':True,'reload_preserves_archive':True,'page_errors':errors}))
 assert not errors,errors;b.close()
