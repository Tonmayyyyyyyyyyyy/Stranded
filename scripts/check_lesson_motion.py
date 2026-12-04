"""Run the actual timed Flight School activities through normal visible controls.
Initial title state is an engineering fixture; no lesson results are injected.
Accepts a Vite URL argument (default 5173). Does not establish human piloting or campaign completion.
"""
from pathlib import Path
import re,time,sys
from playwright.sync_api import sync_playwright,expect
out=Path('/tmp/stranded-lesson-motion');out.mkdir(exist_ok=True)
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
def number(s):return float(re.search(r'[-\d,.]+',s).group().replace(',',''))
def value(scope,label):return scope.get_by_text(label,exact=True).locator('xpath=following-sibling::dd[1]').inner_text()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width,height in [(1363,900),(390,844),(844,390)]:
  page=b.new_page(viewport={'width':width,'height':height});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(URL,wait_until='networkidle')
  page.evaluate("()=>{__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true});__game.setState({phase:'title'});__clock.paused=true;__clock.t=123;__clock.emit();}")
  page.get_by_role('button',name='Flight School',exact=False).click()
  page.locator('[data-training="lesson:course-correction"]').get_by_role('button',name='Open · Fly a course correction',exact=True).click()
  c=page.locator('.correction-console')
  expect(c.get_by_text('Flight paused · Burn marker 10.0° to your right',exact=True)).to_be_visible()
  c.get_by_role('button',name='Aim 1° left',exact=True).click()
  expect(c.get_by_text('Flight paused · Burn marker 11.0° to your right',exact=True)).to_be_visible()
  for _ in range(11):c.get_by_role('button',name='Aim 1° right',exact=True).click()
  expect(c.get_by_text('Flight paused · Aligned with burn marker',exact=True)).to_be_visible()
  plan=number(value(c,'Plan'));reserve=number(value(c,'Fuel remaining'));c.get_by_role('button',name='Ready to fly',exact=True).click()
  c.get_by_role('slider',name='Throttle',exact=True).fill(str(max(1,min(20,plan/6))))
  page.wait_for_timeout(400);assert number(value(c,'Fuel remaining'))<reserve
  # The background instrument clock and expedition remain paused throughout.
  # Reuse the loaded module URL so Vite HMR shares the app's actual pause state.
  global_time=page.evaluate("async()=>{const x=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/presentationPause.ts')).name);return {paused:x.isPresentationPaused(),now:x.presentationNow()}}")
  assert global_time['paused']
  c.get_by_role('button',name='Access',exact=True).click();expect(page.locator('.access-modal')).to_be_visible();page.wait_for_timeout(150)
  fuel=value(c,'Fuel remaining');page.wait_for_timeout(600);assert value(c,'Fuel remaining')==fuel
  page.keyboard.press('Escape');expect(c.get_by_role('button',name='Ready to fly',exact=True)).to_be_visible()
  assert page.evaluate("async()=>{const x=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/presentationPause.ts')).name);return x.presentationNow()}")==global_time['now']
  c.get_by_role('button',name='Ready to fly',exact=True).click()
  c.get_by_role('slider',name='Throttle',exact=True).fill('10');page.wait_for_timeout(150)
  # A save/conflict-style hold without another dialog must also stop the activity.
  page.evaluate("async()=>{const x=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/presentationPause.ts')).name);window.__otherLessonHold=x.holdPresentation()}")
  page.wait_for_timeout(150);frozen=value(c,'Fuel remaining');page.wait_for_timeout(500);assert value(c,'Fuel remaining')==frozen
  expect(c.get_by_role('button',name='Ready to fly',exact=True)).to_be_visible()
  page.evaluate('window.__otherLessonHold()')
  c.get_by_role('button',name='Ready to fly',exact=True).click();c.get_by_role('button',name='Full',exact=True).click()
  limit=time.monotonic()+30
  while reserve-number(value(c,'Fuel remaining'))<plan*.98:
   assert time.monotonic()<limit,'Correction fuel did not advance';page.wait_for_timeout(50)
  c.get_by_role('button',name='Cut',exact=True).click();c.get_by_role('button',name='Pause flight',exact=True).click()
  c.get_by_role('button',name='Commit flown correction',exact=True).click()
  lesson=page.locator('.lesson-modal');expect(lesson.get_by_role('heading',name='Your practice burn',exact=True)).to_be_visible()
  lesson.get_by_role('button',name='Compare the burns',exact=True).click()
  assert number(value(lesson,'Wrong target orbit, accurate burn'))>number(value(lesson,'Accurate plan, accurate burn'))
  lesson.get_by_role('button',name='Got it',exact=True).click()
  assert page.evaluate('__game.getState().training["lesson:course-correction"].status')=='completed'
  print(f'PASS correction {width}: visible turn cues, live delivered thrust, nested/save holds, comparison and real completion',flush=True)
  page.locator('[data-training="lesson:atmospheric-entry"]').get_by_role('button',name='Open · From entry to descent',exact=True).click()
  lesson=page.locator('.lesson-modal');outcomes=[]
  for world in ['Earth','Mars']:
   lesson.get_by_role('button',name=world,exact=True).click();before=value(lesson,'Altitude and speed')
   lesson.get_by_role('button',name='Fly entry',exact=True).click();page.wait_for_timeout(500)
   assert value(lesson,'Altitude and speed')!=before,'Entry telemetry is frozen'
   if world=='Earth':
    lesson.get_by_role('button',name='Access',exact=True).first.click();expect(page.locator('.access-modal')).to_be_visible();page.wait_for_timeout(150)
    frozen=value(lesson,'Altitude and speed');page.wait_for_timeout(600);assert value(lesson,'Altitude and speed')==frozen
    page.keyboard.press('Escape')
   expect(lesson.get_by_role('button',name='Fly entry',exact=True)).to_be_disabled(timeout=90000)
   outcomes.append(value(lesson,'Outcome'))
  expect(lesson.get_by_role('button',name='Got it',exact=True)).to_be_enabled()
  lesson.screenshot(path=str(out/f'entry-completed-{width}.png'))
  lesson.get_by_role('button',name='Got it',exact=True).click()
  assert page.evaluate('__game.getState().training["lesson:atmospheric-entry"].status')=='completed'
  assert page.evaluate('__clock.t')==123
  assert not errors,errors
  print(f'PASS entry {width}: both actual atmosphere trials {outcomes}, nested pause, real completion; expedition123s unchanged; no browser errors',flush=True)
  page.close()
 b.close()
