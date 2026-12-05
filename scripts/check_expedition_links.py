"""Check both link formats, saved-run protection and actual Journal export.

Run against Vite. Uses isolated engineering saves; no player profile is touched.
"""
import json
from pathlib import Path
import sys
from urllib.parse import urlencode, urlparse
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/short-links');out.mkdir(parents=True,exist_ok=True)
setup={'seed':777,'chapter':1,'mode':'cadet','rules':12,'scoring':3,'survival':False,'challenges':[],'assisted':False,'methods':['pendulum-auto-count']}
short='?seed=777&ch=1&mode=cadet&rules=12&score=3&methods=pendulum-auto-count'
legacy='?'+urlencode({'expedition':json.dumps({'v':1,**setup})})
errors=[];rows=[]
snapshot='JSON.stringify([__game.getState().seed,__game.getState().runId,__game.getState().sheet,__game.getState().readings,__clock.t])'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in [(1440,900),(390,844)]:
  for kind,query,phase in [(k,q,ph) for k,q in [('short',short),('legacy',legacy)] for ph in ['title','play','prologue']]:
   c=b.new_context(viewport={'width':w,'height':h});page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base,wait_until='networkidle')
   page.evaluate('''async phase=>{const {ECHO}=await import('/src/game/echo.ts');__game.getState().newGame(123,{difficulty:'cadet',sound:false,survival:false,formulas:true},1);__clock.t=4567;__clock.paused=true;__game.setState({phase,resumePhase:'play',savedT:4567,sheet:{g:{value:9.8765,sigma:.2}},readings:[{id:'private-record',key:'g',at:123,value:9.8765,kept:true}],storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),crewWelcome:{offered:true,completed:true,cursor:4}})}''',phase)
   before=page.evaluate(snapshot)
   page.goto(base+query,wait_until='networkidle');dialog=page.get_by_role('dialog',name='A shared expedition',exact=True);expect(dialog).to_be_visible()
   assert page.evaluate(snapshot)==before
   assert not page.evaluate('__game.getState().accessUsed.includes("pendulum-auto-count")')
   page.screenshot(path=str(out/f'{kind}-{phase}-preview-{w}.png'))
   dialog.get_by_role('button',name='Launch this setup',exact=True).click()
   confirm=page.get_by_role('dialog',name='Start a new expedition?',exact=True);expect(confirm).to_be_visible()
   confirm.get_by_role('button',name='Keep current expedition',exact=True).click();expect(confirm).not_to_be_visible()
   assert page.evaluate(snapshot)==before
   dialog.get_by_role('button',name='Launch this setup',exact=True).click();confirm.get_by_role('button',name='Keep a recovery copy & start',exact=True).click()
   page.wait_for_function('__game.getState().seed===777')
   expect(page.get_by_role('button',name='Resume expedition',exact=True)).to_have_count(0)
   assert page.evaluate('__game.getState().settings.difficulty')=='cadet'
   assert not page.evaluate('__game.getState().accessUsed.includes("pendulum-auto-count")')
   rows.append({'format':kind,'restored_phase':phase,'viewport':[w,h],'open_and_cancel_preserve_run':True,'explicit_launch':True,'sender_method_not_applied':True,'no_stale_recap':True});c.close()
  # Export through the real Journal rather than only calling the URL helper.
  c=b.new_context(viewport={'width':w,'height':h});page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__journalLink=text}}})")
  page.goto(base,wait_until='networkidle')
  page.evaluate('''async()=>{const {ECHO}=await import('/src/game/echo.ts');__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true},1);__clock.t=8000;__clock.paused=true;__game.setState({phase:'play',screen:'codex',storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}})}''')
  page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click();page.get_by_role('button',name='Share and export',exact=True).click()
  page.get_by_role('button',name='Copy expedition link',exact=True).click();page.wait_for_function('!!window.__journalLink')
  link=page.evaluate('window.__journalLink');assert '?seed=316&ch=1&mode=cadet&rules=12&score=3' in link and 'expedition=' not in link
  parsed=page.evaluate('async search=>(await import("/src/game/shareExpedition.ts")).readExpeditionLink(search)','?'+urlparse(link).query)
  expected=page.evaluate('async()=>(await import("/src/game/expeditionRecord.ts")).identityOf(__game.getState())')
  assert parsed=={'identity':expected,'compatible':True}
  rows.append({'viewport':[w,h],'journal_copies_short_link':True});c.close()
 # An unsupported version remains explicit and cannot start a run.
 c=b.new_context();page=c.new_page();page.goto(base+short.replace('score=3','score=99'),wait_until='networkidle')
 expect(page.get_by_role('button',name='Launch this setup',exact=True)).to_be_disabled()
 expect(page.get_by_text('This setup uses a different engine/scoring version. It cannot be reproduced by this build.',exact=True)).to_be_visible()
 c.close();b.close()
assert not errors,errors
(out/'browser-results.json').write_text(json.dumps({'cases':rows,'future_version_blocked':True,'errors':errors},indent=2))
print('PASS legacy/short previews, open/cancel save protection, explicit replacement, independent recipient methods, real Journal copying and future-version guard')
