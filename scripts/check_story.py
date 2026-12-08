"""Exercise crew agency, quiet watches, scene resume and the shared homecoming."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright, expect

OUT = Path('/workspace/Stranded/work/story-browser')
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('STRANDED_URL', 'http://127.0.0.1:5173/')
START = """async (chapter) => {
 const {freshNarrative}=await import('/src/game/narrativeState.ts');
 __game.getState().newGame(316,{difficulty:'navigator',survival:false,sound:false,formulas:true,campaignRun:true},chapter);
 __clock.paused=true;
 __game.setState({phase:'play',screen:'crew',storyPreference:'logs',storyQueue:[],echo:[],actsSeen:[1,2,3,4,5],
   logs:[],narrativeArchive:{findings:[],read:[]},narrative:freshNarrative(chapter)});
 __clock.emit();
}"""
def slider(page, label, value):
    page.get_by_label(label, exact=True).evaluate("""(el,value)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
      el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    }""",str(value))

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE,wait_until='networkidle')
    page.wait_for_function('window.__game !== undefined')
    page.evaluate(START,4)
    expect(page.get_by_role('heading',name='The cabin',exact=True)).to_be_visible()
    expect(page.get_by_role('img',name='Akeem Salifu portrait',exact=True).first).to_be_visible()
    page.screenshot(path=str(OUT/'cabin-desktop.png'),full_page=True)
    before=page.evaluate('__game.getState().survival.parts')
    slider(page,'Pod thermal coupling',.68)
    page.get_by_role('button',name='Secure the coupling').click()
    expect(page.get_by_text('A steady lamp and a replaced seal.',exact=False)).to_be_visible()
    assert page.evaluate('__game.getState().survival.parts')==before-2
    page.get_by_label('Your call sign (optional)',exact=True).fill('Ari')
    page.reload(wait_until='networkidle')
    # The worker may still be restoring the world after network idle.
    page.wait_for_function("!!document.querySelector('#root .screen')")
    recap=page.get_by_role('button',name='Resume expedition',exact=True)
    if recap.count(): recap.click()
    expect(page.get_by_label('Your call sign (optional)',exact=True)).to_have_value('Ari')
    assert page.evaluate('__game.getState().narrative.pod')=='sealed'
    # A queued scene cannot interrupt the stopwatch workspace.
    page.evaluate("""async()=>{
      __game.setState({screen:'pendulum',storyPreference:'scenes',storyQueue:[],narrative:{...__game.getState().narrative,played:[],active:null}});
      const {unlockLog}=await import('/src/game/story.ts');unlockLog('vale4');
    }""")
    expect(page.get_by_role('dialog',name='Time honestly spent')).to_have_count(0)
    page.evaluate("__game.getState().go('hub')")
    expect(page.get_by_role('dialog',name='Time honestly spent')).to_be_visible()
    page.get_by_role('button',name='Show line',exact=True).click()
    page.get_by_role('button',name='Next',exact=True).click()
    page.get_by_role('button',name='Show line',exact=True).click()
    cursor=page.evaluate('__game.getState().narrative.cursor.vale4')
    assert cursor==1
    page.reload(wait_until='networkidle')
    # The worker may still be restoring the world after network idle.
    page.wait_for_function("!!document.querySelector('#root .screen')")
    recap=page.get_by_role('button',name='Resume expedition',exact=True)
    if recap.count(): recap.click()
    expect(page.get_by_role('dialog',name='Time honestly spent')).to_be_visible()
    assert page.evaluate('__game.getState().narrative.cursor.vale4')==cursor
    page.get_by_role('button',name='Save for later',exact=True).click()
    page.evaluate("async()=>{const {unlockLog}=await import('/src/game/story.ts');unlockLog('vale4')}")
    expect(page.get_by_role('dialog')).to_have_count(0)
    # Register the plate using actual controls, then preserve the finding.
    page.evaluate("""()=>{__game.setState({screen:'crew',storyPreference:'logs',track:[0,1,2,3].map(i=>({at:i*86400,v:i*.1}))})}""")
    page.get_by_role('tab',name='Evidence bench').click()
    slider(page,'Horizontal registration',1.1)
    slider(page,'Vertical registration',-.9)
    slider(page,'Elapsed epoch',40.8)
    page.get_by_role('button',name='Retain the registered plate and age fit').click()
    expect(page.get_by_text('Filed with the observations, interpretation and open question.',exact=False)).to_be_visible()
    assert page.evaluate("__game.getState().narrative.findings.some(f=>f.id==='case-4')")
    page.screenshot(path=str(OUT/'plate-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.get_by_role('tab',name='Crew & watches').click()
    page.screenshot(path=str(OUT/'cabin-mobile.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # The final chapter opens a human ending before exposing truth or grades.
    page.evaluate(START,9)
    page.evaluate("""async()=>{
      const {currentWorld}=await import('/src/game/sim.ts');
      const {truthValues}=await import('/src/engine/chain.ts');
      const {modelFromPrimaries,bestDirectTransfer}=await import('/src/engine/planner.ts');
      const {simulateLaunch}=await import('/src/engine/launch.ts');
      const sys=currentWorld().system;
      const sheet=Object.fromEntries(Object.entries(truthValues(sys)).filter(([,v])=>Number.isFinite(v)).map(([k,v])=>[k,{value:v,sigma:Math.abs(v)*.01}]));
      const model=modelFromPrimaries(sheet,'inner');const p=bestDirectTransfer(model,sys.windows[0]);
      __game.setState({sheet,outcome:{plan:p.plan,result:{...simulateLaunch(sys,p.plan),outcome:'success'},sheet},phase:'results',
      narrative:{...__game.getState().narrative,choices:{home:'quiet'},pod:'braced'},storyPreference:'logs'});
    }""")
    expect(page.get_by_role('heading',name='A sky with names')).to_be_visible()
    expect(page.get_by_role('heading',name='Halcyon journal · delivered')).to_be_visible()
    assert page.evaluate('__game.getState().debriefSeen')==False
    expect(page.get_by_text('Tabakova takes the next watch.',exact=False)).to_be_visible()
    page.screenshot(path=str(OUT/'homecoming-mobile.png'),full_page=True)
    page.get_by_role('button',name='Open the mission debrief').click()
    page.wait_for_function('__game.getState().debriefSeen')
    assert not errors,errors
    print('Story browser checks passed: desktop/mobile cabin, finite repair, call sign and scene resume, safe queue, artifact alignment, homecoming before truth.')
    browser.close()
