"""Actual title/landing/camp route and recorded crew profiles; Vite on port 5173."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('work/opening-crew-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);errors=[];results=[]
 for label,width,height,touch in [('desktop',1440,1000,False),('phone',390,744,True),('tablet',1024,768,True)]:
  c=b.new_context(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch);page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173')
  page.get_by_role('button',name='Start journey',exact=True).wait_for()
  for name in ['🎓 Flight School · guided practice','📖 Campaign','Single expedition','🔭 Free Roam','Crew adventures · nine short journeys']:
   button=page.get_by_role('button',name=name,exact=True);assert button.is_visible();assert button.locator('xpath=ancestor::details').count()==0
  assert page.locator('.title-wrap').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
  page.screenshot(path=str(out/f'{label}-title.png'))
  page.get_by_role('button',name='Start journey',exact=True).click();page.get_by_role('radio',name='Cadet',exact=True).click();page.get_by_role('button',name='Start chapter 1',exact=True).click()
  page.get_by_role('region',name='Landing flight',exact=True).wait_for();assert page.evaluate('__game.getState().phase')=='prologue'
  assert not page.locator('.crew-welcome').count();assert not page.locator('.first-discovery').count()
  page.screenshot(path=str(out/f'{label}-landing.png'))
  # Exercise the existing assisted skip, not an injected touchdown or a manual-flight claim.
  page.get_by_role('button',name='Skip',exact=True).click()
  page.locator('.crew-welcome').wait_for();page.wait_for_function("document.querySelector('[data-photo-source=\"Camp landscape\"]').width>300");assert page.evaluate('__game.getState().camp.landing')=='skipped'
  assert page.evaluate('__game.getState().narrative.awakened')==[]
  base=page.evaluate('({runId:__game.getState().runId,seed:__game.getState().seed,survival:__game.getState().survival})')
  held=page.evaluate('__clock.t');page.wait_for_timeout(300);assert page.evaluate('__clock.t')==held
  assert page.locator('.crew-welcome').get_by_role('heading',name='Toma Tabakova',exact=True).is_visible()
  page.get_by_role('button',name='Next crewmate',exact=True).click();assert page.get_by_role('heading',name='Akeem Salifu',exact=True).is_visible()
  page.reload();page.get_by_role('button',name='Resume expedition',exact=True).click();assert page.get_by_role('heading',name='Akeem Salifu',exact=True).is_visible()
  if label=='phone':
   page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
  for person in ['Tomas Rhee','Freyr Hammer','ECHO']:
   page.get_by_role('button',name='Next crewmate',exact=True).click();assert page.get_by_role('heading',name=person,exact=True).is_visible()
  card=page.locator('.crew-welcome');assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1');page.screenshot(path=str(out/f'{label}-crew-intro.png'))
  card.get_by_role('button',name='Back to camp',exact=True).click()
  for _ in range(10):
   page.wait_for_timeout(80)
   if page.get_by_role('button',name='Save for later',exact=True).count():page.get_by_role('button',name='Save for later',exact=True).click()
   else:break
  page.get_by_role('button',name='Begin first discovery',exact=True).click();page.get_by_role('heading',name='Make one measurement',exact=True).wait_for()
  assert page.evaluate('__game.getState().firstDiscovery')==False and page.evaluate('__game.getState().journeyDiscovery')==True
  assert page.evaluate('__game.getState().settings.freeRoam')==False
  assert base['runId']==page.evaluate('__game.getState().runId') and base['seed']==page.evaluate('__game.getState().seed')
  assert base['survival']==page.evaluate('__game.getState().survival')
  assert 'unscored practice' not in page.locator('.first-discovery').inner_text();assert 'clock, supplies and difficulty rules still apply' in page.locator('.first-discovery').inner_text()
  page.locator('.first-discovery').get_by_role('button',name='Back to camp',exact=True).click();page.get_by_role('button',name='Open the crew cabin',exact=True).click()
  for name in ['Ira','Akeem','Tomas','Freyr','ECHO']:
   summary=page.get_by_text('Get to know '+name,exact=True);summary.click();assert summary.locator('..').get_by_role('heading',name='Working together',exact=True).is_visible()
  assert page.get_by_role('button',name='Assign repeat plant watch',exact=True).is_disabled()
  assert page.get_by_text('a recorded introduction does not make a specialist available',exact=False).count()>0
  assert page.locator('.crew-content').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
  page.screenshot(path=str(out/f'{label}-profiles.png'))
  page.get_by_role('button',name='Meet the crew · recorded introductions',exact=True).click();assert page.locator('.crew-welcome').get_by_role('heading',name='Toma Tabakova',exact=True).is_visible()
  page.get_by_role('button',name='Meet them later',exact=True).click();assert not page.locator('.crew-welcome').count()
  assert page.evaluate('__game.getState().narrative.awakened')==[]
  results.append({'layout':label,'landing_assisted_skip':True,'crew_reload_profiles_replay':True,'same_campaign_discovery':True});c.close()
 assert not errors,errors
 print(json.dumps({'results':results,'errors':errors}));b.close()
