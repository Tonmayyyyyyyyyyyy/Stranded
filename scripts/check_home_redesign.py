"""Compact title and full-viewport camp regression, in isolated Chromium profiles."""
from pathlib import Path
import json,re
from playwright.sync_api import sync_playwright,expect
out=Path('work/home-redesign');out.mkdir(parents=True,exist_ok=True)
errors=[];rows=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h,large in [(1440,900,False),(390,844,False),(320,568,True),(844,390,False),(768,1024,False)]:
  c=b.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce');page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://127.0.0.1:5173/',wait_until='networkidle')
  if large:
   page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
  expect(page.get_by_role('button',name='Start journey',exact=True)).to_be_visible()
  assert page.locator('.title-primary-actions button').count()==2
  assert not page.get_by_role('button',name='Campaign',exact=True).count()
  page.screenshot(path=str(out/f'title-{w}.png'))
  more=page.get_by_role('button',name='More',exact=True);more.click()
  dialog=page.get_by_role('dialog',name='More ways to explore',exact=True);expect(dialog).to_be_visible()
  for name in ['Campaign','Flight School · guided practice','Single expedition','Free Roam','How to play','Try an instrument · unscored practice','Crew adventures · nine short journeys']:
   expect(dialog.get_by_role('button',name=name,exact=True)).to_have_count(1)
  for name,title in [('How to play','How to play'),('Single expedition','Single expedition'),('Campaign','Campaign')]:
   dialog.get_by_role('button',name=name,exact=True).click()
   expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
   page.keyboard.press('Escape');expect(dialog).to_be_visible()
  dialog.screenshot(path=str(out/f'more-{w}.png'))
  page.keyboard.press('Escape');expect(more).to_be_focused()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  # Known camp setup: geometry remains actual, labels stay in their usable pane.
  page.evaluate('''async()=>{const {ECHO}=await import('/src/game/echo.ts');__game.getState().newGame(316,{difficulty:'navigator',sound:false,survival:false,formulas:true},1);__clock.t=8000;__clock.paused=true;__game.setState({phase:'play',screen:'hub',savedT:8000,storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}})}''')
  page.wait_for_timeout(200)
  resume=page.get_by_role('button',name='Resume expedition',exact=True)
  if resume.count():resume.click()
  canvas=page.get_by_role('img',name=re.compile('^Camp panorama'));expect(canvas).to_be_visible()
  box=canvas.bounding_box();assert abs(box['x'])<1 and abs(box['y'])<1 and abs(box['width']-w)<1 and abs(box['height']-h)<1,box
  page.wait_for_timeout(200)
  assert page.evaluate('''()=>{const a=[...document.querySelectorAll('.hotspot')].filter(e=>getComputedStyle(e).visibility==='visible').map(e=>e.getBoundingClientRect()),b=document.querySelector('.camp-controls').getBoundingClientRect();return a.every(r=>Math.min(r.right,b.right)-Math.max(r.left,b.left)<=1||Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)<=1)}''')
  page.screenshot(path=str(out/f'camp-{w}.png'))
  canvas.press('ArrowRight')
  page.get_by_role('button',name=re.compile('^Camp stations ·')).click()
  page.get_by_role('dialog',name='Camp stations',exact=True).get_by_role('button',name='Pendulum rig',exact=True).click()
  expect(page.get_by_role('slider',name='String length setting',exact=True)).to_be_attached()
  page.wait_for_timeout(150)
  workspace=page.locator('.game-workspace').bounding_box()
  assert workspace['y']+workspace['height']>=h-1,workspace
  watch=page.locator('.pendulum-watch').bounding_box();dock=page.locator('.nav').bounding_box()
  assert watch['y']+watch['height']<=dock['y']+1 or watch['y']>=dock['y']+dock['height'],(watch,dock)
  page.screenshot(path=str(out/f'instrument-{w}.png'))
  page.get_by_role('button',name='Camp',exact=True).click();expect(canvas).to_be_visible()
  rows.append({'viewport':[w,h],'large_text':large,'all_options_retained':True,'nested_dialogs':True,'camp_canvas_covers_viewport':True,'stations_usable':True});print('PASS title and full scene',w,h,flush=True);c.close()
 b.close()
assert not errors,errors
(out/'results.json').write_text(json.dumps({'cases':rows,'errors':errors},indent=2))
