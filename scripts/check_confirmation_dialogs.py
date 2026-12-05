"""In-game confirmations, real sketch capture, and engineered departure states.

Run against Vite. Uses isolated profiles and a synthetic circular parking orbit;
does not claim a campaign completion or manual ascent. Native dialogs throw.
"""
import json
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/confirm-dialogs');out.mkdir(parents=True,exist_ok=True)
errors=[];rows=[]
common="""const {ECHO}=await import('/src/game/echo.ts');
__game.getState().newGame(316,{difficulty:'navigator',sound:false,survival:false,formulas:true},1);
__game.setState({storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}});"""
sketch_setup='''async()=>{'''+common+'''
const {currentWorld}=await import('/src/game/sim.ts');
const {starAltitude}=await import('/src/engine/sky.ts');
const {visibleSkyLights}=await import('/src/game/skyObservation.ts');
const {makeLandscape}=await import('/src/render/terrain.ts');
const {opticalWeather}=await import('/src/game/observing.ts');
const {system,catalog,solarDay}=currentWorld(),land=makeLandscape(system.seed,system.hillHeight);
let night=null;
for(let t=0;t<3*solarDay;t+=900){const weather=opticalWeather(system,__game.getState(),t);if(!weather.cloudy&&!weather.flare&&starAltitude(system,t,system.site)<-.6&&visibleSkyLights(system,catalog,t,{az:Math.PI,alt:43*Math.PI/180,fov:95*Math.PI/180,w:320,h:200},land).filter(s=>s.ref.kind==='catalog').length>=3){night=t;break;}}
if(night===null)throw Error('No clear night fixture');
__clock.t=night;__clock.paused=true;__game.setState({phase:'play',screen:'hub',savedT:night});__clock.emit();}'''
departure_setup='''async()=>{'''+common+'''
const {currentWorld}=await import('/src/game/sim.ts');
const {botPlay,PERFECT}=await import('/src/engine/solver.ts');
const {bestDirectTransfer}=await import('/src/engine/planner.ts');
const {beginDeparture}=await import('/src/game/departureFlight.ts');
const {G}=await import('/src/engine/constants.ts');
const sys=currentWorld().system,bot=botPlay(sys,PERFECT,7);
const plan=bestDirectTransfer(bot.model,bot.departTime).plan;
const model={mu:G*sys.home.mass,R:sys.home.radius},r=model.R+200000;
const reference=Math.sqrt(2*model.mu/model.R);
__clock.t=plan.departTime;__clock.paused=true;
__game.setState({phase:'ascent',pendingLaunch:{plan,ascentModel:model},savedT:plan.departTime,sheet:bot.primaries});
beginDeparture({r,th:0,vr:0,vt:Math.sqrt(model.mu/r),pitch:0,dv:reference,t:360},model,sys,reference);
}'''

def prepare(page,fixture):
    page.goto(base,wait_until='networkidle');page.evaluate(fixture)
    page.locator('.game-screen,.departure-screen').wait_for(state='visible')
    resume=page.get_by_role('button',name='Resume expedition',exact=True)
    if resume.count():resume.click()

def check_dialog(page,dialog,keep):
    expect(dialog).to_be_visible();expect(dialog.get_by_role('button',name=keep,exact=True)).to_be_focused()
    description=dialog.get_attribute('aria-describedby')
    assert description and page.locator('#'+description).inner_text()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
    for action in dialog.locator('.row>.btn').all():
        box=action.bounding_box()
        assert box['y']>=0 and box['y']+box['height']<=page.viewport_size['height'],box
    # Focus stays within the topmost dialog, including reverse Tab.
    page.keyboard.press('Shift+Tab');assert dialog.evaluate('(el)=>el.contains(document.activeElement)')
    page.keyboard.press('Tab');assert dialog.evaluate('(el)=>el.contains(document.activeElement)')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width,height,large in [(1440,900,False),(390,844,False),(320,568,True),(844,390,False)]:
        label=f'{width}x{height}'+('-large' if large else '')
        context=browser.new_context(viewport={'width':width,'height':height},has_touch=True,reduced_motion='reduce')
        context.add_init_script("window.__nativeDialogs=0;window.confirm=window.alert=window.prompt=()=>{window.__nativeDialogs++;throw Error('Native dialog used')}")
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        prepare(page,sketch_setup)
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
        page.locator('.hud-time-button').click();menu=page.get_by_role('region',name='Scheduled events',exact=True)
        summary=menu.get_by_text('While you wait',exact=True)
        if not summary.locator('..').evaluate('(el)=>el.open'):summary.click()
        menu.get_by_role('button',name='Open constellation sketchpad',exact=True).click()
        pad=page.get_by_role('region',name='Constellation sketchpad',exact=True)
        pad.get_by_role('button',name='Capture star field',exact=True).click()
        stars=pad.get_by_role('group',name='Stars in your captured field',exact=True).get_by_role('button')
        stars.nth(0).press('Enter');stars.nth(1).press('Enter')
        name='The Lantern <>& "west"'
        pad.get_by_label('Sketch name',exact=True).fill(name);pad.get_by_role('button',name='Save sketch',exact=True).click()
        pad.get_by_label('Sketch name',exact=True).fill('Second pattern');pad.get_by_role('button',name='Save sketch',exact=True).click()
        page.evaluate("async()=>{(await import('/src/game/expeditionRecords.ts')).preserveExpedition(true)}")
        pad.get_by_text('Saved sketches (2)',exact=True).click()
        saved=pad.locator('details.panel-inset').filter(has=page.locator('summary',has_text=name));saved.locator('summary').click()
        remove=saved.get_by_role('button',name='Remove',exact=True)
        snapshot=page.evaluate('JSON.stringify([__game.getState().constellationSketches,__game.getState().atlas,__clock.t])')
        dialog=page.get_by_role('dialog',name='Remove this sketch?',exact=True)
        for cancel in ['keep','escape','close','backdrop']:
            remove.click();check_dialog(page,dialog,'Keep sketch')
            expect(dialog.get_by_text('Remove “'+name+'”',exact=False)).to_be_visible()
            if cancel=='keep':dialog.get_by_role('button',name='Keep sketch',exact=True).click()
            elif cancel=='escape':page.keyboard.press('Escape')
            elif cancel=='close':dialog.get_by_role('button',name='Close',exact=True).click()
            else:dialog.locator('..').click(position={'x':2,'y':2})
            expect(dialog).to_have_count(0)
            expect(remove).to_be_focused()
            assert page.evaluate('JSON.stringify([__game.getState().constellationSketches,__game.getState().atlas,__clock.t])')==snapshot
        # Two rapid clicks must open only one confirmation; acceptance removes only its target.
        remove.evaluate('(el)=>{el.click();el.click()}');expect(dialog).to_have_count(1)
        page.screenshot(path=str(out/f'sketch-{label}.png'))
        atlas=page.evaluate('JSON.stringify(__game.getState().atlas)')
        dialog.get_by_role('button',name='Remove sketch',exact=True).evaluate('(el)=>{el.click();el.click()}')
        page.wait_for_function('__game.getState().constellationSketches.length===1')
        assert page.evaluate('__game.getState().constellationSketches[0].name')=='Second pattern'
        assert page.evaluate('JSON.stringify(__game.getState().atlas)')==atlas
        # Caller unmount cancels the pending operation and releases the presentation hold.
        pad.get_by_text('Saved sketches (1)',exact=True).locator('..').evaluate('(el)=>el.open=true')
        second=pad.locator('details.panel-inset');second.locator('summary').click();second.get_by_role('button',name='Remove',exact=True).click()
        page.evaluate("__game.setState({phase:'title'})")
        expect(dialog).to_have_count(0)
        assert page.evaluate('__game.getState().constellationSketches.length')==1
        assert not page.evaluate("async()=>(await import('/src/game/presentationPause.ts')).isPresentationPaused()")
        assert page.evaluate('window.__nativeDialogs')==0
        rows.append({'layout':label,'sketch_cancel_paths':4,'single_target_and_atlas_preserved':True,'unmount_cancels':True})
        # Use a separate profile for a live flight and its destructive confirmation.
        context.close();context=browser.new_context(viewport={'width':width,'height':height},has_touch=True,reduced_motion='reduce')
        context.add_init_script("window.__nativeDialogs=0;window.confirm=window.alert=window.prompt=()=>{window.__nativeDialogs++;throw Error('Native dialog used')}")
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));prepare(page,departure_setup)
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
        # Access pauses the flight; use the always-labelled resume control.
        page.get_by_role('button',name='Resume flight',exact=True).click()
        page.get_by_role('slider',name='Throttle',exact=True).fill('18')
        page.wait_for_function('__departure.current.craft.spent>1')
        page.keyboard.down('a');page.get_by_role('button',name='Burn & flight data',exact=True).click()
        before=page.evaluate('JSON.stringify(__departure.current.craft)')
        end=page.get_by_role('button',name='End attempt',exact=True);end.click()
        dialog=page.get_by_role('dialog',name='End this departure attempt?',exact=True)
        check_dialog(page,dialog,'Keep flying')
        page.keyboard.press('ArrowUp');page.wait_for_timeout(200)
        assert page.evaluate('JSON.stringify(__departure.current.craft)')==before
        page.screenshot(path=str(out/f'departure-{label}.png'))
        dialog.get_by_role('button',name='Keep flying',exact=True).click();expect(end).to_be_focused()
        page.keyboard.up('a');page.get_by_role('button',name='Back to paused flight',exact=True).click()
        expect(page.get_by_role('slider',name='Throttle',exact=True)).to_be_disabled()
        expect(page.get_by_role('slider',name='Throttle',exact=True)).to_have_value('0')
        page.wait_for_timeout(200);assert page.evaluate('JSON.stringify(__departure.current.craft)')==before
        spent=page.evaluate('__departure.current.craft.spent');elapsed=page.evaluate('__departure.current.craft.elapsed')
        page.get_by_role('button',name='Resume flight',exact=True).click()
        page.wait_for_function('(at)=>__departure.current.craft.elapsed>at',arg=elapsed)
        assert page.evaluate('__departure.current.craft.spent')==spent
        page.get_by_role('button',name='Burn & flight data',exact=True).click();end.click()
        page.keyboard.press('Escape');expect(end).to_be_focused()
        end.evaluate('(el)=>{el.click();el.click()}');expect(dialog).to_have_count(1)
        dialog.get_by_role('button',name='End attempt & open debrief',exact=True).evaluate('(el)=>{el.click();el.click()}')
        page.wait_for_function('__game.getState().phase==="results"')
        assert page.evaluate('__game.getState().pendingLaunch') is None
        assert page.evaluate('__game.getState().outcome.result.outcome')=='no-escape'
        assert page.evaluate('__game.getState().outcome.departure.flownDv')==spent
        assert page.evaluate('window.__nativeDialogs')==0
        rows.append({'layout':label,'departure_pause_cancel_and_explicit_resume':True,'idle_after_resume':True,'single_debrief_transition':True})
        context.close()
    browser.close()
assert not errors,errors
(out/'browser-results.json').write_text(json.dumps({'cases':rows,'native_dialog_calls':0,'errors':errors},indent=2))
print('PASS',len(rows),'confirmation cases: nested focus, labels, cancellation, duplicate clicks, archive preservation, lifecycle cancellation, paused flight, idle resume and explicit debrief')
