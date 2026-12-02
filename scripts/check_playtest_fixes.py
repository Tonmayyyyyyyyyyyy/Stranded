"""Regressions for the source-blind Antigravity findings; isolated Chromium profiles.
Actual UI entry is used for lessons, practice, camp, photographs and mode selection.
Short timed input checks establish operation; check_pendulum.py covers full timings.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('work/playtest-fixes');out.mkdir(parents=True,exist_ok=True)
errors=[];results=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 def fresh(w=1440,h=900,touch=False):
  context=b.new_context(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch,accept_downloads=True);page=context.new_page();page.set_default_timeout(15000)
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
  page.goto('http://localhost:5173');page.get_by_role('button',name='Start journey',exact=True).wait_for();return context,page
 def hit(locator):
  locator.scroll_into_view_if_needed()
  return locator.evaluate('e=>{const r=e.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===e||e.contains(p)}')
 c,page=fresh();page.get_by_role('button',name='🎓 Flight School · guided practice',exact=True).click();opener=page.get_by_role('button',name='Open · A pendulum is a gravity meter',exact=True);opener.click()
 lesson=page.get_by_role('dialog',name='A pendulum is a gravity meter',exact=True);lesson.wait_for();assert hit(lesson.get_by_role('button',name='Got it',exact=True))
 for _ in range(20):page.keyboard.press('Tab');assert page.evaluate('!!document.activeElement.closest(".lesson-modal")')
 lesson.get_by_role('button',name='Access',exact=True).click();page.keyboard.press('Escape');assert lesson.is_visible()
 lesson.get_by_role('button',name='Got it',exact=True).click();assert page.locator('.school-library').is_visible();assert page.evaluate('document.activeElement.textContent').strip()=='Repeat · A pendulum is a gravity meter'
 page.get_by_role('button',name='Open · Read an ice core',exact=True).click();lesson=page.get_by_role('dialog',name='Read an ice core',exact=True);assert lesson.get_by_role('button',name='Got it',exact=True).is_disabled();assert 'Try the activity below' in lesson.inner_text();page.keyboard.press('Escape');assert page.locator('.school-library').is_visible();c.close();results.append('nested lessons: completion, gating, focus, Access and Escape')
 c,page=fresh();page.get_by_role('button',name='Try an instrument · unscored practice',exact=True).click();page.get_by_role('button',name='Release',exact=True).wait_for(timeout=60000);page.get_by_role('button',name='Release',exact=True).click();assert page.evaluate('document.activeElement.getAttribute("aria-label")')=='Pendulum stopwatch'
 page.keyboard.press('Space');page.wait_for_timeout(400);page.keyboard.press('c');page.keyboard.press('c');assert 'tapped: 2' in page.locator('[data-tut=pend-watch]').inner_text();assert page.locator('[data-tut=pend-watch] .readout').inner_text()!='00:00.00'
 page.keyboard.press('Space');page.get_by_label('Number of full swings',exact=True).wait_for();page.keyboard.press('Escape')
 ruler=page.get_by_label('Length scale; align the hairline with the bob centre',exact=True);ruler.click(position={'x':ruler.bounding_box()['width']*.371,'y':40});value=float(page.get_by_label('Length scale hairline in metres',exact=True).input_value());assert abs(value*2000-round(value*2000))<1e-7
 page.reload();page.get_by_role('button',name='Resume expedition',exact=True).wait_for();assert page.get_by_role('heading',name='Your instrument practice',exact=True).is_visible();page.get_by_role('button',name='Resume expedition',exact=True).click();c.close();results.append('stopwatch Space/C focus, ruler resolution and practice recap')
 for w,h in [(320,568),(390,844),(844,390),(800,1280),(820,1180),(1180,820),(1366,768),(1440,900)]:
  c,page=fresh(w,h,w<=1180)
  assert page.locator('.title-wrap').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  page.get_by_role('button',name='Start journey',exact=True).click();modal=page.get_by_role('dialog').last;assert modal.evaluate('e=>e.scrollWidth<=e.clientWidth+1');assert hit(page.get_by_role('button',name='Start chapter 1',exact=True));page.keyboard.press('Escape')
  page.get_by_role('button',name='🔭 Free Roam',exact=True).click();page.get_by_role('button',name='Start exploring',exact=True).click();page.get_by_role('button',name='Menu',exact=True).wait_for(timeout=60000);page.wait_for_timeout(250)
  if w<=1180:
   for name in ['Slower','Faster','Menu']:
    box=page.get_by_role('button',name=name,exact=True).bounding_box();assert box['width']>=43.9 and box['height']>=43.9,(w,name,box)
  boxes=page.locator('.hotspot').evaluate_all('es=>es.filter(e=>getComputedStyle(e).visibility!=="hidden").map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}})')
  end=page.locator('.game-workspace').bounding_box();
  for i,a in enumerate(boxes):
   assert a['bottom']<=end['y']+end['height']+1,(w,a,end)
   assert a['x']>=0 and a['right']<=w+1,(w,a)
   for z in boxes[i+1:]:assert a['right']<=z['x']+1 or z['right']<=a['x']+1 or a['bottom']<=z['y']+1 or z['bottom']<=a['y']+1,(w,a,z)
  page.get_by_role('button',name='Camp stations',exact=False).click();stations=page.get_by_role('dialog',name='Camp stations',exact=True);assert stations.get_by_role('button',name='📐 Shadow stick',exact=True).is_visible();stations.get_by_role('button',name='📐 Shadow stick',exact=True).click();page.get_by_role('heading',name='Noon shadows',exact=True).wait_for();page.get_by_role('button',name='← Camp',exact=True).click()
  page.locator('[data-tut=nav-sky]').click();year=page.get_by_role('button',name='Year',exact=True);assert hit(year),(w,h);year.click();page.locator('[data-tut=nav-camp]').click()
  page.wait_for_timeout(300);page.screenshot(path=str(out/f'camp-{w}-{h}.png'))
  if w in [820,1180]:
   page.get_by_role('button',name='Menu',exact=True).click();page.get_by_role('button',name='Photo mode',exact=True).click();photo=page.get_by_role('dialog',name='A moment to keep',exact=True);photo.get_by_label('Journal caption',exact=True).fill('A field memory')
   with page.expect_download() as download:photo.get_by_role('button',name='Save photograph',exact=True).click()
   download.value.save_as(out/'field-memory.png');photo.get_by_text('Photograph downloaded and kept in your Navigator’s Journal.',exact=True).wait_for();photo.get_by_role('button',name='Open Navigator’s Journal',exact=True).click()
   book=page.locator('.notebook-modal');book.get_by_text('A field memory',exact=False).wait_for();book.locator('img').first.wait_for(state='visible');page.keyboard.press('Escape');assert photo.is_visible();page.keyboard.press('Escape');page.keyboard.press('Escape');page.locator('[data-tut=nav-codex]').click();page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click();page.locator('.notebook-modal').get_by_text('A field memory',exact=False).wait_for()
   page.wait_for_timeout(300);page.screenshot(path=str(out/'free-roam-journal.png'))
   if w==820:
    with page.expect_popup() as popup_info:page.locator('.notebook-modal').get_by_role('button',name='Print / PDF journal',exact=True).click()
    printed=popup_info.value;printed.get_by_role('button',name='Print / Save as PDF',exact=True).wait_for();printed.locator('img').first.wait_for(state='visible');printed.pdf(path=str(out/'field-journal.pdf'));printed.close()
    page.reload();page.get_by_role('button',name='Resume expedition',exact=True).click();page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click();page.locator('.notebook-modal img').first.wait_for(state='visible');page.locator('.notebook-modal').get_by_text('A field memory',exact=False).wait_for()
  c.close();results.append(f'layout and navigation {w}x{h}')
 assert not errors,errors
 (out/'results.json').write_text(json.dumps({'checks':results,'errors':errors},indent=2));print(json.dumps({'checks':results,'errors':errors}));b.close()
