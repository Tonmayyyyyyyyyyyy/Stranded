"""Responsive starting menu checks in isolated Chromium profiles (Vite).

Run: python scripts/check_title_mobile.py [Vite URL]
Returning profiles are disposable engineering saves, not campaign completions.
"""
import json
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/title-mobile');out.mkdir(parents=True,exist_ok=True)
errors=[];rows=[]
choices=['Start journey','Campaign','Flight School · guided practice','Single expedition','Free Roam','Crew adventures · nine short journeys','Try an instrument · unscored practice','How to play','Open Transit Archive','Experience notes · optional']
cases=[(320,568,False,False),(360,640,False,False),(375,667,False,False),(390,844,False,False),(430,932,False,False),(768,1024,False,False),(1024,768,False,False),(1440,900,False,False),(844,390,False,False),(568,320,False,False),(320,568,True,False),(390,844,True,True),(390,844,False,True)]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for w,h,large,returning in cases:
        label=f'{w}x{h}'+('-large' if large else '')+('-returning' if returning else '')
        context=browser.new_context(viewport={'width':w,'height':h},is_mobile=w<600 or h<500,has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base,wait_until='networkidle');page.evaluate('document.fonts.ready')
        if returning:
            page.evaluate('''async()=>{const {preserveExpedition}=await import('/src/game/expeditionRecords.ts');__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true,pacingStudy:true},1);__clock.t=4567;__clock.paused=true;__game.setState({phase:'title',resumePhase:'play',savedT:4567,sheet:{g:{value:9.8765,sigma:.2}}});preserveExpedition(true)}''')
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3')
            page.get_by_role('switch',name='Stronger panel contrast',exact=False).click()
            page.keyboard.press('Escape')
        nav=page.get_by_role('navigation',name='Choose how to play',exact=True)
        expect(nav).to_be_visible()
        for name in choices:
            button=nav.get_by_role('button',name=name,exact=True);expect(button).to_have_count(1)
            assert button.locator('xpath=ancestor::details').count()==0
        assert nav.get_by_role('button',name='More',exact=True).count()==0
        assert page.locator('.title-wrap').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.locator('.logo').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        if returning:
            expect(nav.get_by_role('button',name='Continue',exact=True)).to_have_class('btn primary big')
            expect(nav.get_by_role('button',name='Atlas',exact=True)).to_be_visible()
            expect(nav.get_by_role('button',name='Open local pacing report',exact=True)).to_be_visible()
        else:
            assert nav.get_by_role('button',name='Continue',exact=True).count()==0
            expect(nav.get_by_role('button',name='Start journey',exact=True)).to_have_class('btn big menu-primary-route primary')
        # Normal portrait phones expose the main action before any scrolling.
        if not large and not returning and w<=430 and h>=568:
            box=nav.get_by_role('button',name='Start journey',exact=True).bounding_box()
            assert box['y']>=0 and box['y']+box['height']<=h
        page.screenshot(path=str(out/f'{label}-top.png'))
        rects=nav.locator('button').evaluate_all('(els)=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,text:el.textContent}})')
        for rect in rects:
            assert rect['w']>=44 and rect['h']>=44,rect
        for i,a in enumerate(rects):
            for b in rects[i+1:]:
                assert min(a['x']+a['w'],b['x']+b['w'])-max(a['x'],b['x'])<=1 or min(a['y']+a['h'],b['y']+b['h'])-max(a['y'],b['y'])<=1,(a,b)
        # Every control and the credit line can actually be reached by scrolling.
        for button in page.locator('.title-access button,.title-menu button').all():
            button.scroll_into_view_if_needed();box=button.bounding_box()
            assert box['x']>=0 and box['x']+box['width']<=w+1 and box['y']>=0 and box['y']+box['height']<=h+1,box
        credits=page.locator('.title-credits');credits.scroll_into_view_if_needed()
        expect(credits).to_have_text('Made by Ibteeker Mahir Ishum and Tasdik Ahmed Tonmay')
        page.screenshot(path=str(out/f'{label}-bottom.png'))
        # Opening and dismissing setup is reversible and restores keyboard focus.
        snapshot=page.evaluate('JSON.stringify([__game.getState().runId,__game.getState().seed,__game.getState().sheet,__clock.t])')
        single=nav.get_by_role('button',name='Single expedition',exact=True);single.click()
        expect(page.get_by_role('dialog',name='Single expedition',exact=True)).to_be_visible()
        page.keyboard.press('Escape');expect(single).to_be_focused()
        assert page.evaluate('JSON.stringify([__game.getState().runId,__game.getState().seed,__game.getState().sheet,__clock.t])')==snapshot
        rows.append({'layout':label,'all_choices_directly_available':True,'touch_targets_and_reachability':True,'no_overlap':True,'setup_dismiss_preserves_state':True})
        context.close()
    # Exercise the actual opening route from the new phone menu.
    context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
    page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base,wait_until='networkidle');page.get_by_role('button',name='Start journey',exact=True).click()
    expect(page.get_by_text('Current mode:',exact=False)).to_contain_text('Cadet')
    page.get_by_role('button',name='Start chapter 1',exact=True).click()
    expect(page.get_by_role('region',name='Landing flight',exact=True)).to_be_visible(timeout=30000)
    assert page.evaluate('__game.getState().phase')=='prologue'
    assert page.evaluate('__game.getState().settings.difficulty')=='cadet'
    # The existing assisted skip verifies camp/crew, without claiming a manual landing.
    page.get_by_role('button',name='Skip',exact=True).click()
    expect(page.locator('.crew-welcome')).to_be_visible()
    assert page.evaluate('__game.getState().camp.landing')=='skipped'
    page.get_by_role('button',name='Meet them later',exact=True).click()
    for _ in range(10):
        later=page.get_by_role('button',name='Save for later',exact=True)
        if later.count():later.click()
        else:break
    page.get_by_role('button',name='Begin first discovery',exact=True).click()
    expect(page.get_by_role('heading',name='Make one measurement',exact=True)).to_be_visible()
    assert page.evaluate('__game.getState().journeyDiscovery')
    context.close();browser.close()
assert not errors,errors
(out/'browser-results.json').write_text(json.dumps({'layouts':rows,'opening_landing_camp_first_discovery':True,'landing_used_existing_assisted_skip':True,'errors':errors},indent=2))
print('PASS',len(rows),'title layouts: direct choices, phone/tablet/landscape, largest text, returning saves, targets, reachability, focus and actual opening route')
