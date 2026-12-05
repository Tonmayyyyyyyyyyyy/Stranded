"""Responsive camp/guidance audit using isolated Chromium profiles on Vite.

Camp profiles and exercise entry points are engineering fixtures. The final
measurement uses the real ruler, release, stopwatch and optional auto-counter.
This is automated UI evidence, not a human playtest or native-device claim.
"""
import json
from pathlib import Path
import re
import sys
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/mobile-review');out.mkdir(parents=True,exist_ok=True)
errors=[];warnings=[];rows=[]
setup='''async ({mode,journey})=>{const {ECHO}=await import('/src/game/echo.ts');__game.getState().newGame(316,{difficulty:mode,sound:false,survival:false,formulas:true},1);__clock.t=8000;__clock.paused=true;__game.setState({phase:'play',screen:'hub',savedT:8000,journeyDiscovery:journey,storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4},sheet:{g:{value:9.8765,sigma:.2}}})}'''

def settle(page):
    expect(page.locator('.game-screen')).to_have_count(1)
    resume=page.get_by_role('button',name='Resume expedition',exact=True)
    if resume.count():resume.click()

def boxes(page,selectors):
    return page.evaluate('''selectors=>selectors.flatMap(s=>[...document.querySelectorAll(s)].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden').map(el=>{const r=el.getBoundingClientRect();return {s,x:r.x,y:r.y,w:r.width,h:r.height}}))''',selectors)

def separate(rects):
    for i,a in enumerate(rects):
        for b in rects[i+1:]:
            assert min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x'])<=1 or min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])<=1,(a,b)

def contained(page,selector):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    for box in boxes(page,[selector]):
        assert box['x']>=-1 and box['x']+box['w']<=page.viewport_size['width']+1 and box['y']>=-1 and box['y']+box['h']<=page.viewport_size['height']+1,box

def click_visible(page,button):
    button.scroll_into_view_if_needed();box=button.bounding_box()
    assert box and box['width']>=40 and box['height']>=40,box
    button.click()

def school(page,module,step=None):
    page.evaluate("async id=>(await import('/src/ui/tutorial/schoolPractice.ts')).startSchoolExercise(id)",module)
    page.wait_for_function('(id)=>__game.getState().schoolSession?.id===id',arg=module,timeout=30000)
    settle(page)
    close=page.get_by_role('button',name='Close lesson',exact=True)
    if close.count():close.click()
    if step:
        page.evaluate("async id=>{const {STEPS}=await import('/src/ui/tutorial/steps.ts');__game.setState({screen:'pendulum',tutorial:{...__game.getState().tutorial,step:STEPS.findIndex(s=>s.id===id)}})}",step)
    expect(page.get_by_role('region',name='Flight School guide',exact=True)).to_be_visible()

def exit_school(page):
    page.get_by_role('button',name='Exit tutorial',exact=True).click()
    page.get_by_role('button',name='Return to library',exact=True).click()
    page.wait_for_function('!__game.getState().schoolSession')
    library=page.get_by_role('button',name='Close',exact=True)
    if library.count():library.last.click()
    settle(page)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    cases=[(320,568,False),(375,667,False),(390,844,False),(430,932,False),(768,1024,False),(1024,768,False),(1440,900,False),(844,390,False),(568,320,False),(320,568,True),(390,844,True),(568,320,True)]
    selected=next((arg.split('=',1)[1] for arg in sys.argv[2:] if arg.startswith('--layout=')),None)
    if selected:cases=[c for c in cases if f'{c[0]}x{c[1]}'==selected]
    for w,h,large in cases:
        label=f'{w}x{h}'+('-large' if large else '')
        context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:warnings.append(m.text) if m.type=='error' and 'same key' in m.text else None)
        page.goto(base,wait_until='networkidle')
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
        for mode,journey in [('cadet',True),('navigator',False)]:
            page.evaluate(setup,{'mode':mode,'journey':journey});settle(page)
            if mode=='navigator':page.locator('.mission-disclosure').click()
            # Let label placement respond to measured sizes, rather than inspecting initial hidden tags.
            page.wait_for_timeout(120)
            contained(page,'.hud,.camp-controls,.camp-guide-slot,.nav')
            separate(boxes(page,['.hud','.camp-controls','.camp-guide-slot','.hotspot','.nav']))
            assert page.locator('.game-workspace').evaluate('(el)=>el.clientHeight>60')
            if journey:
                primary=page.get_by_role('button',name='Begin first discovery',exact=True)
                box=primary.bounding_box();guide=page.locator('.camp-guide-slot').bounding_box()
                assert box['y']>=guide['y'] and box['y']+box['height']<=guide['y']+guide['height']+1,(box,guide)
            # Pan the physical scene. Labels must remain clear of all controls.
            panorama=page.get_by_role('img',name=re.compile('^Camp panorama'))
            panorama.press('ArrowRight');panorama.press('ArrowRight');page.wait_for_timeout(80)
            separate(boxes(page,['.camp-controls','.hotspot']))
            page.get_by_label('Camp labels',exact=True).select_option('off')
            expect(page.locator('.hotspot:visible')).to_have_count(0)
            click_visible(page,page.get_by_role('button',name=re.compile('^Camp stations ·')))
            stations=page.get_by_role('dialog',name='Camp stations',exact=True)
            expect(stations).to_be_visible();click_visible(page,stations.get_by_role('button',name='Pendulum rig',exact=True))
            expect(page.get_by_role('slider',name='String length setting',exact=True)).to_be_attached()
            page.get_by_role('button',name='Camp',exact=True).click();settle(page)
            # A long caption gets its own bounded scroll area; it cannot cover camp controls.
            page.evaluate("async()=>(await import('/src/game/feedback.ts')).feedback('Field note: compare repeated readings and their conditions. '.repeat(12),'milestone',0)")
            page.wait_for_timeout(80)
            assert page.locator('.game-feedback-slot').evaluate('(el)=>el.clientHeight<=innerHeight*.18+1')
            separate(boxes(page,['.camp-controls','.camp-guide-slot','.game-feedback-slot','.nav']))
            page.screenshot(path=str(out/f'camp-{label}-{mode}.png'))
            # Even a short, scrolling control dock must retain real crew access.
            click_visible(page,page.get_by_role('button',name='Open the crew cabin',exact=True))
            page.wait_for_function('__game.getState().screen==="crew"')
            page.get_by_role('button',name='Camp',exact=True).click();settle(page)
        preserved=page.evaluate('JSON.stringify([__game.getState().runId,__game.getState().seed,__game.getState().sheet,__clock.t])')
        school(page,'gravity','pend-length')
        for step in ['pend-length','pend-scale','pend-watch']:
            page.evaluate("async id=>{const {STEPS}=await import('/src/ui/tutorial/steps.ts');__game.setState({tutorial:{...__game.getState().tutorial,step:STEPS.findIndex(s=>s.id===id)}})}",step)
            page.wait_for_timeout(300)
            contained(page,'.hud,.game-guide-slot,.tut-card,.nav')
            separate(boxes(page,['.game-hud-slot','.game-workspace','.game-guide-slot','.nav']))
            guide=page.get_by_role('region',name='Flight School guide',exact=True)
            for action in ['Exit tutorial','Minimise']:
                button=guide.get_by_role('button',name=action,exact=True);expect(button).to_be_visible()
                box=button.bounding_box();assert box['y']>=0 and box['y']+box['height']<=h+1,box
            advance=guide.locator('.tut-actions button').last
            box=advance.bounding_box();assert box['y']>=0 and box['y']+box['height']<=h+1,box
            instructions=page.get_by_role('region',name='Flight School instructions',exact=True)
            assert instructions.evaluate('(el)=>el.clientHeight>=28'),(label,step,instructions.bounding_box())
            instructions.focus();page.keyboard.press('PageDown')
            assert instructions.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
            warning=instructions.get_by_role('button',name=re.compile('Watch out'))
            if warning.count():warning.click()
            box=advance.bounding_box();assert box['y']+box['height']<=h+1,box
            if label=='390x844' and step=='pend-length':
                panel=page.locator('.pendulum-tool');panel.evaluate('(el)=>el.scrollTop=el.scrollHeight')
                at=panel.evaluate('(el)=>el.scrollTop');page.wait_for_timeout(1000)
                assert abs(panel.evaluate('(el)=>el.scrollTop')-at)<1
            page.screenshot(path=str(out/f'school-{label}-{step}.png'))
        guide.get_by_role('button',name='Minimise',exact=True).click()
        expect(guide.get_by_role('button',name='Expand',exact=True)).to_be_visible()
        guide.get_by_role('button',name='Expand',exact=True).click()
        # Focus mode is an explicit choice and keeps both the actual canvas and watch available.
        focus=page.get_by_role('button',name='Focus rig',exact=True)
        if focus.is_visible():
            click_visible(page,focus);expect(page.get_by_role('button',name='Exit focus',exact=True)).to_be_visible()
            expect(page.get_by_role('region',name='Flight School guide',exact=True)).not_to_be_visible()
            contained(page,'.pendulum-watch')
            page.wait_for_timeout(1000)
            assert page.locator('.pendulum-tool').evaluate('(el)=>el.scrollTop===0')
            expect(page.get_by_role('button',name='Exit focus',exact=True)).to_be_focused()
            page.screenshot(path=str(out/f'focus-{label}.png'))
            page.get_by_role('button',name='Exit focus',exact=True).click()
        exit_school(page)
        assert page.evaluate('JSON.stringify([__game.getState().runId,__game.getState().seed,__game.getState().sheet,__clock.t])')==preserved
        expect(page.locator('.game-screen')).to_have_count(1)
        # Returning from the saved run must also mount only one live screen.
        page.reload(wait_until='networkidle');settle(page)
        rows.append({'layout':label,'camp_modes':2,'school_steps':3,'controls_and_guidance_separated':True,'captions_bounded':True,'station_access_with_labels_off':True,'preserved_expedition':True})
        print('PASS layout',label,flush=True);context.close()
    browser.close()
assert not errors,errors
assert not warnings,warnings
(out/'layout-results.json').write_text(json.dumps({'layouts':rows,'errors':errors,'duplicate_key_warnings':warnings},indent=2))
print('PASS mobile camp and school layout matrix')
