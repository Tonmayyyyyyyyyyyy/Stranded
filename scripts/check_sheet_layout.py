"""Engineering fixtures: every chapter's worksheet nodes via normal pointer input.
Requires Vite on5173. Does not create or certify campaign progress.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path('/tmp/stranded-sheet');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:5173/',wait_until='networkidle')
 total=0
 for chapter in range(1,10):
  page.evaluate('''chapter=>{__game.getState().newGame(316,{difficulty:'navigator',sound:false,survival:false,formulas:false,freeRoam:true},chapter);__game.setState({phase:'play',screen:'sheet',storyPreference:'logs',storyQueue:[],echo:[],actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:0}});__clock.paused=true;__clock.emit();}''',chapter)
  for width,height in [(1440,900),(390,844),(844,390),(320,568)]:
   page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(100)
   region=page.get_by_role('region',name='Navigation quantity diagram',exact=True);expect(region).to_be_visible()
   assert region.bounding_box()['height']>=45,(chapter,width,region.bounding_box())
   nodes=page.locator('[data-tut="sheet-map"] [role="button"]')
   for i in range(nodes.count()):
    node=nodes.nth(i);node.scroll_into_view_if_needed();node.click();expect(node).to_have_attribute('aria-pressed','true')
    assert node.evaluate("e=>getComputedStyle(e).outlineStyle")=='none'
    # The transparent target itself remains large enough for touch.
    target=node.locator('circle').first.bounding_box();assert target['width']>=44 and target['height']>=44,(chapter,width,target)
    total+=1
   if chapter in [7,8]:
    page.locator('[data-tut="sheet-node-P1"]').click()
    page.screenshot(path=str(out/f'chapter{chapter}-sheet-{width}.png'))
   # Root document must not gain horizontal scrolling; diagram pans internally.
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 # Ordinary keyboard navigation retains a visible ring with a pixel-sized stroke.
 page.locator('[data-tut="sheet-node-P1"]').click();page.keyboard.press('Tab')
 focus=page.locator('.sheet-node:focus-visible');expect(focus).to_have_count(1)
 ring=focus.locator('.sheet-node-focus')
 assert ring.evaluate("e=>getComputedStyle(e).stroke")!='rgba(0, 0, 0, 0)'
 expect(ring).to_have_attribute('vector-effect','non-scaling-stroke')
 page.keyboard.press('Enter');expect(focus).to_have_attribute('aria-pressed','true')
 assert not errors,errors
 browser.close()
 print(f'PASS {total} ordinary worksheet-node clicks across all9chapters and desktop/phone/tablet-landscape/small-phone; touch targets, internal scrolling, live resize; no browser errors')
