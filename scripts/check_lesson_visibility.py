"""Keep actual Earth/Mars lesson physics running while its field is offscreen.

Uses normal modal scrolling and real completion/pause controls. The expedition
remains paused; no lesson outcome is injected. Vite URL may be passed as argv1.
"""
from pathlib import Path
import re,time,sys
from playwright.sync_api import sync_playwright,expect
out=Path('/tmp/stranded-lesson-visibility');out.mkdir(exist_ok=True)
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
def number(s):return float(re.search(r'[-\d,.]+',s).group().replace(',',''))
def value(scope,label):return scope.get_by_text(label,exact=True).locator('xpath=following-sibling::dd[1]').inner_text()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width,height in [(844,390)]:
  page=b.new_page(viewport={'width':width,'height':height});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(URL,wait_until='networkidle')
  page.evaluate("()=>{__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true});__game.setState({phase:'title'});__clock.paused=true;__clock.t=123;__clock.emit();}")
  page.get_by_role('button',name='Flight School',exact=False).click()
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
   # A short viewport lets the player scroll fully past the active canvas.
   page.set_viewport_size({'width':844,'height':240});lesson.evaluate('e=>e.scrollTop=e.scrollHeight')
   canvas=lesson.locator('canvas').first
   frame=canvas.evaluate('e=>{let r=e.getBoundingClientRect(),p=e.closest(".lesson-modal").getBoundingClientRect();return {canvas:r.toJSON(),clip:p.toJSON(),offscreen:r.bottom<=p.top||r.top>=p.bottom}}')
   assert frame['offscreen'],frame
   moving=value(lesson,'Altitude and speed');page.wait_for_timeout(600);assert value(lesson,'Altitude and speed')!=moving,'Offscreen active lesson stopped advancing'
   page.evaluate("async()=>{const x=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/game/presentationPause.ts')).name);window.__offscreenHold=x.holdPresentation()}")
   page.wait_for_timeout(150);frozen=value(lesson,'Altitude and speed');page.wait_for_timeout(500);assert value(lesson,'Altitude and speed')==frozen,'Offscreen independent pause failed'
   page.evaluate('window.__offscreenHold()');page.wait_for_timeout(600);assert value(lesson,'Altitude and speed')!=frozen,'Offscreen lesson did not resume'
   print('PASS offscreen entry advances, freezes under independent hold and resumes',frame,flush=True)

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
