"""Open every Flight School interactive lesson through its real library on desktop/tablet.
Verifies reachability and focus without claiming to complete the scientific activities.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('work/lesson-library');out.mkdir(parents=True,exist_ok=True)
results=[];errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for width,height in [(1440,900),(820,1180)]:
  c=b.new_context(viewport={'width':width,'height':height},has_touch=width==820,is_mobile=width==820);page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173');page.get_by_role('button',name='🎓 Flight School · guided practice',exact=True).click()
  cards=page.locator('.school-card').filter(has=page.get_by_text('Interactive lesson',exact=True));titles=cards.locator('h3').all_text_contents();assert len(titles)==33,len(titles)
  gated=[]
  for title in titles:
   card=cards.filter(has=page.get_by_role('heading',name=title,exact=True));card.get_by_role('button',name='Open · '+title,exact=True).click();dialog=page.get_by_role('dialog',name=title,exact=True);dialog.wait_for()
   close=dialog.get_by_role('button',name='Close lesson',exact=True);close.scroll_into_view_if_needed();assert close.evaluate('e=>{let r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===e||e.contains(h)}')
   if dialog.get_by_role('button',name='Got it',exact=True).is_disabled():gated.append(title);assert 'Try the activity below' in dialog.inner_text()
   page.keyboard.press('Tab');assert page.evaluate('!!document.activeElement.closest(".lesson-modal")')
   page.keyboard.press('Escape');assert page.locator('.school-library').is_visible();assert not page.locator('.lesson-back').count()
  results.append({'viewport':[width,height],'lessons_opened':len(titles),'gated_activities':gated});c.close()
 assert not errors,errors
 (out/'results.json').write_text(json.dumps({'results':results,'errors':errors},indent=2));print(json.dumps({'results':results,'errors':errors}));b.close()
