"""Instrument entry sweep, actual opening, and timed pendulum UI regression.

Uses disposable profiles, engineering exercise entry states and the optional
automatic swing counter. Does not certify skill or claim a manual landing.
"""
import json
from pathlib import Path
import re
import sys
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/mobile-review');out.mkdir(parents=True,exist_ok=True)
errors=[];rows=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    sweep=[] if '--timing-only' in sys.argv[2:] else [(320,568,False),(390,844,True),(844,390,False),(1024,768,False)]
    for w,h,large in sweep:
        context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base,wait_until='networkidle')
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
        for module in ['radius','sky','year','distance','size','moon','sheet','opposition','synodic','planning','shadows']:
            page.evaluate("async id=>(await import('/src/ui/tutorial/schoolPractice.ts')).startSchoolExercise(id)",module)
            page.wait_for_function('(id)=>__game.getState().schoolSession?.id===id',arg=module,timeout=30000)
            page.locator('.tut-card').wait_for()
            close=page.get_by_role('button',name='Close lesson',exact=True)
            if close.count():close.click()
            page.evaluate('''async()=>{const {STEPS}=await import('/src/ui/tutorial/steps.ts');const s=__game.getState(),a=s.schoolSession;const next=STEPS.slice(a.start,a.end+1).find(x=>x.screen&&x.target&&!x.lesson);if(next)__game.setState({screen:next.screen,tutorial:{...s.tutorial,step:STEPS.indexOf(next)}})}''')
            page.wait_for_timeout(350)
            guide=page.get_by_role('region',name='Flight School guide',exact=True);expect(guide).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            assert guide.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
            for button in guide.locator('.tut-actions button,.tut-card-header button').all():
                box=button.bounding_box();assert box['y']>=0 and box['y']+box['height']<=h+1,(module,box)
            workspace=page.locator('.game-workspace').bounding_box();guidance=page.locator('.game-guide-slot').bounding_box()
            assert min(workspace['x']+workspace['width'],guidance['x']+guidance['width'])<=max(workspace['x'],guidance['x'])+1 or workspace['y']+workspace['height']<=guidance['y']+1
            instructions=page.get_by_role('region',name='Flight School instructions',exact=True)
            assert instructions.evaluate('(el)=>el.clientHeight>=28'),(module,w,h)
            instructions.focus();page.keyboard.press('PageDown')
            page.screenshot(path=str(out/f'exercise-{w}-{module}.png'))
            page.get_by_role('button',name='Exit tutorial',exact=True).click();page.get_by_role('button',name='Return to library',exact=True).click()
            page.wait_for_function('!__game.getState().schoolSession')
            page.get_by_role('button',name='Close',exact=True).last.click()
            expect(page.locator('.title-screen')).to_have_count(1)
            assert page.locator('.game-screen').count()==0
        rows.append({'viewport':[w,h],'large_text':large,'instrument_entries':11});print('PASS exercise sweep',w,h,flush=True);context.close()
    # Operate the real rig in portrait and short landscape. No worksheet values are injected.
    for w,h in [(320,568),(568,320)]:
        context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base,wait_until='networkidle')
        page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3')
        page.get_by_role('switch',name='Pendulum swing counter',exact=False).click();page.keyboard.press('Escape')
        page.evaluate("async()=>(await import('/src/ui/tutorial/schoolPractice.ts')).startSchoolExercise('gravity')")
        page.wait_for_function('__game.getState().schoolSession?.id==="gravity"');page.locator('.tut-card').wait_for()
        close=page.get_by_role('button',name='Close lesson',exact=True)
        if close.count():close.click()
        page.evaluate("async()=>{const {STEPS}=await import('/src/ui/tutorial/steps.ts');__game.setState({screen:'pendulum',tutorial:{...__game.getState().tutorial,step:STEPS.findIndex(s=>s.id==='pend-watch')}})}")
        ticks=page.get_by_text('Read the visible ruler ticks',exact=True)
        if not ticks.locator('..').evaluate('(el)=>el.open'):ticks.click()
        text=page.get_by_text('The bob centre falls between',exact=False).inner_text();numbers=re.findall(r'\d+\.\d+',text)
        page.get_by_label('Length scale hairline in metres',exact=True).fill(str((float(numbers[0])+float(numbers[1]))/2))
        page.get_by_role('button',name='Focus rig',exact=True).click()
        expect(page.get_by_role('button',name='Exit focus',exact=True)).to_be_visible()
        watch=page.get_by_role('group',name='Pendulum stopwatch',exact=True)
        canvas=page.locator('.pendulum-tool .tool-stage canvas');c=canvas.bounding_box();v=watch.bounding_box()
        assert v['y']-c['y']>=60,(c,v)
        assert v['y']+v['height']<=h+1
        assert page.locator('.pendulum-tool').evaluate('(el)=>el.scrollTop===0')
        watch.get_by_role('button',name='Release bob',exact=True).click()
        watch.get_by_role('button',name='Start stopwatch',exact=True).click()
        expect(watch.get_by_role('button',name='Exit focus',exact=True)).to_be_disabled()
        started=page.evaluate('performance.now()')
        # Observe the on-screen automatic cycle count. Timing and release are actual UI actions.
        expect(watch.get_by_text('full swings counted: 3',exact=True)).to_be_visible(timeout=20000)
        watch.get_by_role('button',name='Stop stopwatch',exact=True).click()
        duration=(page.evaluate('performance.now()')-started)/1000
        assert duration>3
        count=page.get_by_role('dialog',name='How many full swings?',exact=True);expect(count).to_be_visible()
        assert int(count.get_by_role('textbox',name='Number of full swings',exact=True).input_value())>=3
        count.get_by_role('button',name='Calculate g',exact=True).click()
        page.get_by_role('button',name='Keep reading',exact=True).click()
        assert page.evaluate('__game.getState().readings.length')==1
        assert page.evaluate('__game.getState().readings[0].pendulum.technique.counter')=='automatic'
        page.get_by_role('button',name='Exit focus',exact=True).click()
        expect(page.get_by_role('region',name='Flight School guide',exact=True)).to_be_visible()
        page.screenshot(path=str(out/f'hands-on-{w}.png'))
        rows.append({'viewport':[w,h],'real_timing_seconds':duration,'ruler_release_time_calculate_keep':True,'counter':'automatic','large_text':True})
        print('PASS hands-on rig',w,h,flush=True);context.close()
    # Follow the actual new-player route through the existing assisted landing skip.
    context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce');page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base,wait_until='networkidle');page.get_by_role('button',name='Start journey',exact=True).click();page.get_by_role('button',name='Start chapter 1',exact=True).click()
    expect(page.get_by_role('region',name='Landing flight',exact=True)).to_be_visible(timeout=30000)
    page.get_by_role('button',name='Skip',exact=True).click();expect(page.locator('.crew-welcome')).to_be_visible()
    page.get_by_role('button',name='Meet them later',exact=True).click()
    for _ in range(10):
        later=page.get_by_role('button',name='Save for later',exact=True)
        if later.count():later.click()
        else:break
    begin=page.get_by_role('button',name='Begin first discovery',exact=True);expect(begin).to_be_visible();begin.click()
    expect(page.get_by_role('heading',name='Make one measurement',exact=True)).to_be_visible()
    assert page.evaluate('__game.getState().journeyDiscovery') and not page.evaluate('__game.getState().firstDiscovery')
    context.close();browser.close()
assert not errors,errors
(out/'hands-on-results.json').write_text(json.dumps({'checks':rows,'actual_opening_route':True,'landing_used_existing_assisted_skip':True,'errors':errors},indent=2))
print('PASS instrument entry sweeps, real timed readings and landing/camp/discovery route')
