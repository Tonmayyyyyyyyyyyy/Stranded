"""Flight deck controls, independent practice and required-flight accounting.

Uses real controls and generated systems. Clearly marked state fixtures put
flights near transitions without pretending to be human piloting playtests.
"""
from pathlib import Path
import shutil
import sys
from playwright.sync_api import expect, sync_playwright

out = Path('/tmp/stranded-flight')
out.mkdir(exist_ok=True)
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173/'

def primary_value(page, label):
    return page.get_by_role('region', name='Primary flight instruments').get_by_text(label, exact=True).locator('xpath=following-sibling::dd[1]')

def check_hold(page, value):
    """Compact layouts expose the same selector in the paused full-data view."""
    hold = page.get_by_role('combobox', name='Attitude hold', exact=True)
    if hold.count() and hold.is_visible():
        expect(hold).to_have_value(value)
        unobstructed(hold)
        return
    flying = page.get_by_role('button', name='Pause flight', exact=True).count() > 0
    page.get_by_role('button', name='Flight data', exact=True).click()
    hold = page.get_by_role('combobox', name='Paused attitude hold', exact=True)
    expect(hold).to_have_value(value)
    unobstructed(hold)
    page.get_by_role('button', name='Back to paused flight', exact=True).click()
    if flying: page.get_by_role('button', name='Resume flight', exact=True).click()

def unobstructed(locator):
    assert locator.is_visible()
    locator.scroll_into_view_if_needed()
    assert locator.evaluate('''el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}''')

fixture = '''async difficulty=>{
 __game.getState().newGame(316,{difficulty,survival:difficulty==='legend',formulas:false,sound:false,campaignRun:true});
 const {currentWorld}=await import('/src/game/sim.ts'); const {botPlay,PERFECT}=await import('/src/engine/solver.ts');
 const {bestTransfer}=await import('/src/engine/planner.ts'); const r=botPlay(currentWorld().system,PERFECT,7);
 if(r.result?.outcome!=='success')throw Error('No successful transfer fixture'); const p=bestTransfer(r.model,r.departTime);
 window.__flightFixture={plan:p.plan,result:r.result,sheet:r.primaries};
 __clock.t=r.departTime;__clock.paused=true;
 __game.setState({phase:'play',screen:'launch',storyPreference:'logs',savedT:r.departTime,sheet:r.primaries,identified:true,names:{target:'QA world'},actsSeen:[1,2,3,4,5],seenEcho:['welcomeQuiet','nameIt','relayHint','lowLife'],storyQueue:[],campaign:{}});
}'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox'])
    for width, height in [(390, 844), (1440, 900), (844, 390)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL, wait_until='networkidle')
        page.evaluate('''()=>{__game.getState().newGame(91,{difficulty:'navigator',survival:false,formulas:true,sound:false});__game.getState().setSheet('g',{value:9.81,sigma:.2});__clock.t=123;__clock.paused=true;__game.setState({phase:'title',savedT:123})}''')
        page.get_by_role('button', name='Flight School', exact=False).click()
        page.get_by_role('combobox', name='Practice handling', exact=True).select_option('astronomer')
        page.get_by_role('button', name='Practice ascent', exact=True).click()
        page.wait_for_function("__game.getState().phase==='ascent'", timeout=60000)
        expect(primary_value(page, 'High / low point')).to_be_visible()
        assert page.evaluate('__game.getState().settings.flightPractice') == 'ascent'
        # Exercise the controls in flight with room for an extended coast.
        page.evaluate('__ascent.state.current.r = __ascent.params.R + 2e6')
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        throttle = page.get_by_role('slider', name='Throttle', exact=True)
        expect(throttle).to_have_value('0')
        throttle.fill('40')
        throttle.focus()
        page.keyboard.press('w')
        expect(throttle).to_have_value('45')
        page.keyboard.press('s')
        expect(throttle).to_have_value('40')
        page.get_by_role('region', name='Ascent flight').focus()
        page.keyboard.down('ArrowUp'); page.keyboard.down('d')
        assert page.evaluate('__ascent.controls.throttle === 1 && __ascent.input.current.right')
        page.keyboard.up('ArrowUp')
        assert page.evaluate('__ascent.controls.throttle === .4 && __ascent.input.current.right')
        page.keyboard.up('d')
        before = page.evaluate('({ ...__ascent.state.current })')
        page.wait_for_function('__ascent.state.current.t > ' + str(before['t'] + 1))
        spent_fraction = page.evaluate('''before => {
            const {params, state: {current}} = __ascent;
            return (current.dv - before.dv) / (params.thrust * (current.t - before.t));
        }''', before)
        assert abs(spent_fraction - .4) < .001
        page.get_by_role('button', name='Full', exact=True).click()
        expect(throttle).to_have_value('100')
        page.keyboard.down('ArrowUp')
        page.get_by_role('button', name='Cut', exact=True).click()
        page.keyboard.down('ArrowUp') # auto-repeat while the original key is still held
        assert page.evaluate('__ascent.controls.throttle === 0')
        page.keyboard.up('ArrowUp')
        page.get_by_role('button', name='Pitch up', exact=True).focus()
        page.keyboard.down(' ')
        assert page.evaluate('__ascent.input.current.left && !__ascent.input.current.thrust')
        page.keyboard.up(' ')
        page.get_by_role('button', name='Full', exact=True).click()
        page.get_by_role('button', name='Pause flight', exact=True).click()
        expect(throttle).to_have_value('0')
        t = page.evaluate('__ascent.state.current.t')
        page.wait_for_timeout(200)
        assert page.evaluate('__ascent.state.current.t') == t
        page.get_by_role('button', name='Controls', exact=True).click()
        slider = page.get_by_role('slider', name='Steering sensitivity', exact=False)
        slider.focus(); slider.press('Home'); slider.press('ArrowRight'); slider.press('ArrowRight')
        page.get_by_role('switch', name='Reduced flight motion', exact=False).click()
        assert abs(page.evaluate('__game.getState().settings.flightSensitivity') - .7) < .01
        assert page.evaluate('__game.getState().settings.flightReducedMotion')
        page.get_by_role('button', name='Close', exact=True).click()
        page.reload(wait_until='networkidle')
        if page.get_by_role('button', name='Resume expedition', exact=True).count(): page.get_by_role('button', name='Resume expedition', exact=True).click()
        page.wait_for_function("__game.getState().phase==='ascent'")
        assert page.evaluate('__game.getState().practiceReturn.state.sheet.g.value') == 9.81
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        page.keyboard.down('ArrowUp')
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        assert page.evaluate('__ascent.controls.throttle === 0')
        page.keyboard.up('ArrowUp')
        page.get_by_role('button', name='Ready to fly', exact=True).wait_for()
        unobstructed(page.get_by_role('button', name='Exit practice', exact=True))
        hud = page.get_by_role('region', name='Primary flight instruments').bounding_box()
        engine = page.get_by_role('group', name='Engine throttle').bounding_box()
        assert hud['y'] + hud['height'] <= engine['y']
        page.screenshot(path=str(out / f'ascent-{width}.png'))
        page.get_by_role('button', name='Exit practice', exact=True).click()
        assert page.evaluate('__game.getState().seed') == 91
        assert page.evaluate('__game.getState().sheet.g.value') == 9.81
        assert page.evaluate('__clock.t') == 123
        assert page.evaluate('__game.getState().atlas.length') == 0
        page.get_by_role('combobox', name='Practice handling', exact=True).select_option('astronomer')
        page.get_by_role('button', name='Practice entry and landing', exact=True).click()
        page.wait_for_function("__game.getState().phase==='landing'", timeout=60000)
        expect(primary_value(page, 'Lift aid')).to_have_text('Off')
        page.screenshot(path=str(out / f'entry-{width}.png'))
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        page.keyboard.down('a'); page.wait_for_timeout(100); page.keyboard.up('a')
        # Transition fixture: let the real entry update enter descent at a safe height.
        page.keyboard.down('ArrowUp')
        page.evaluate('''()=>{const x=__prologue;const s=x.sim.current;s.alt=11001;s.d.x=0;s.d.y=x.terrain.height(0)+1000;s.d.vx=0;s.d.vy=-20;s.d.th=0}''')
        page.wait_for_function("__prologue.sim.current.stage==='descent'")
        hold = page.get_by_role('combobox', name='Attitude hold')
        expect(throttle).to_have_value('0')
        assert page.evaluate('__prologue.controls.throttle === 0')
        page.keyboard.up('ArrowUp')
        # Check transition release before a compact full-data dialog could pause/cut thrust.
        check_hold(page, 'off')
        left = page.get_by_role('button', name='Rotate left', exact=True).bounding_box()
        thrust = throttle.bounding_box()
        cdp = page.context.new_cdp_session(page)
        steer_touch = {'x': left['x'] + left['width']/2, 'y': left['y'] + left['height']/2, 'id': 1}
        slider_touch = {'x': thrust['x'] + 9, 'y': thrust['y'] + thrust['height']/2, 'id': 2}
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [steer_touch, slider_touch]})
        slider_touch['x'] = thrust['x'] + thrust['width']*.48
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [steer_touch, slider_touch]})
        page.wait_for_function('__prologue.input.current.left && __prologue.controls.throttle > .3 && __prologue.controls.throttle < .6')
        cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
        assert page.evaluate('!__prologue.input.current.left && __prologue.controls.throttle > .3')
        page.wait_for_function('__prologue.sim.current.thr > .3 && __prologue.sim.current.thr < .6')
        unobstructed(page.get_by_role('button', name='Parachute', exact=False))
        unobstructed(page.get_by_role('button', name='Cut', exact=True))
        if width == 390:
            page.get_by_role('button', name='Cut', exact=True).click()
            page.evaluate('''() => {
                const {sim, terrain} = __prologue;
                Object.assign(sim.current.d, {y:terrain.height(0)+8000, th:.6, om:0, vx:20, vy:-30});
            }''')
            hold.select_option('level')
            page.wait_for_function('__prologue.sim.current.appliedTurn < -.15')
            page.get_by_role('region', name='Landing flight').focus()
            page.keyboard.down('d')
            expect(page.get_by_text('Manual steering · hold resumes on release')).to_be_visible()
            page.wait_for_function('__prologue.sim.current.appliedTurn > .5')
            page.keyboard.up('d')
            page.wait_for_function('__prologue.sim.current.appliedTurn < -.15')
            assert page.evaluate('__prologue.controls.throttle === 0 && __prologue.sim.current.thr === 0')
            for vy, reason in [(1, 'speed below 5 m/s'), (30, 'target beyond steering range')]:
                page.evaluate('Object.assign(__prologue.sim.current.d, {vx:10, vy:-40})')
                expect(hold.get_by_role('option', name='Retrograde')).to_be_enabled()
                hold.select_option('retrograde')
                page.evaluate('vy => Object.assign(__prologue.sim.current.d, {vx:0, vy})', vy)
                expect(hold).to_have_value('kill-rotation')
                expect(page.get_by_text('Retrograde ended · ' + reason, exact=True)).to_be_visible()
            page.evaluate('Object.assign(__prologue.sim.current.d, {vx:10, vy:-40})')
            expect(hold.get_by_role('option', name='Retrograde')).to_be_enabled()
            expect(hold).to_have_value('kill-rotation')
        page.get_by_role('button', name='Pause flight', exact=True).click()
        page.screenshot(path=str(out / f'descent-{width}.png'))
        unobstructed(page.get_by_role('button', name='Exit practice', exact=True))
        page.get_by_role('button', name='Exit practice', exact=True).click()
        assert page.evaluate('__game.getState().sheet.g.value') == 9.81
        assert not errors, errors
        print(f'{width}×{height}: practice restoration, throttle, pause, touch and hold controls checked', flush=True)
        page.close()

    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.goto(URL, wait_until='networkidle')
    page.evaluate('''() => {
        __game.getState().newGame(91, {difficulty:'cadet', survival:false, formulas:true, sound:false}, 2);
    }''')
    hold = page.get_by_role('combobox', name='Attitude hold')
    expect(hold).to_have_value('kill-rotation')
    expect(hold.get_by_role('option', name='Level', exact=True)).to_have_count(0)
    unobstructed(hold)
    hold.select_option('retrograde')
    page.wait_for_function('Math.abs(__prologue.sim.current.ang + Math.PI / 2) < .12')
    assert page.evaluate('__prologue.sim.current.burn === 0')
    page.get_by_role('region', name='Landing flight').focus()
    page.keyboard.down('w')
    page.wait_for_function("__prologue.sim.current.stage==='entry'")
    page.keyboard.up('w')
    expect(primary_value(page, 'Lift aid')).to_have_text('On')
    page.evaluate('__prologue.sim.current.alt = 11001')
    expect(hold).to_have_value('level')

    page.evaluate('''() => {
        __game.getState().newGame(91, {difficulty:'navigator', survival:false, formulas:true, sound:false});
        __game.setState({phase:'hop', hop:{fromX:0, toX:750, cost:700, budget:2500}, storyQueue:[]});
    }''')
    throttle = page.get_by_role('slider', name='Throttle', exact=True)
    expect(hold).to_have_value('kill-rotation')
    expect(throttle).to_have_value('0')
    throttle.fill('65')
    page.wait_for_function('__prologue.sim.current.thr > .64 && __prologue.sim.current.d.fuel < 2500')
    page.get_by_role('button', name='Let ECHO fly').click()
    expect(throttle).to_have_count(0)
    page.keyboard.press('w')
    page.get_by_role('button', name='ECHO is flying').click()
    expect(throttle).to_have_value('0')
    page.wait_for_function('__prologue.sim.current.thr === 0')
    print('Cadet alignment, entry defaults and hop handover checked', flush=True)
    page.close()

    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.goto(URL, wait_until='networkidle')
    apply_telemetry = '''() => {
        const { params, state } = __ascent;
        const apo = params.R + params.orbitAlt, peri = params.R + 130e3;
        Object.assign(state.current, { r: apo, vr: 0, vt: Math.sqrt(params.mu * (2 / apo - 2 / (apo + peri))) });
    }'''
    low_point = primary_value(page, 'High / low point')
    altitude = primary_value(page, 'Altitude')
    for gravity_scale in [1, .995]:
        page.evaluate(fixture, 'astronomer')
        page.evaluate('''async (factor) => {
            const { currentWorld } = await import('/src/game/sim.ts');
            const { G } = await import('/src/engine/constants.ts');
            const { home } = currentWorld().system;
            __game.getState().setSheet('g', { value: factor * G * home.mass / home.radius ** 2, sigma: .1 });
            __game.getState().setSheet('R1', { value: home.radius, sigma: 100 });
        }''', gravity_scale)
        page.get_by_role('button', name='Now', exact=True).click()
        page.get_by_role('button', name='Launch now', exact=True).click()
        page.get_by_role('button', name='🕹 Begin manual ascent', exact=True).click()
        expect(low_point).to_be_visible()
        page.wait_for_function('__ascent.runId === __game.getState().runId')
        page.evaluate(apply_telemetry)
        expect(altitude).to_have_text('200.0 km')
        if gravity_scale == 1:
            expect(low_point).to_contain_text('/ 130 km')
            physical_params = page.evaluate('__ascent.params')
        else:
            page.wait_for_function('''() => {
                const label = [...document.querySelectorAll('.flight-primary-readouts dt')].find(el=>el.textContent==='High / low point');
                return parseFloat(label?.nextElementSibling?.textContent.split('/')[1]) > 140;
            }''')
            assert page.evaluate('__ascent.params') == physical_params
            committed = page.evaluate('__game.getState().pendingLaunch.ascentModel')
            projected_low = low_point.inner_text()
            # Simulate a later worksheet revision and verify the launch model survives a reload.
            page.evaluate("__game.getState().setSheet('g', { value: 20, sigma: .1 })")
            page.reload(wait_until='networkidle')
            if page.get_by_role('button', name='Resume expedition', exact=True).count(): page.get_by_role('button', name='Resume expedition', exact=True).click()
            page.wait_for_function('Boolean(window.__ascent)')
            assert page.evaluate('__game.getState().pendingLaunch.ascentModel') == committed
            page.evaluate(apply_telemetry)
            expect(low_point).to_have_text(projected_low)
            page.get_by_role('button', name='Ready to fly', exact=True).click()
            page.wait_for_function('__ascent.state.current.t > 1')
            expect(page.get_by_role('button', name='Departure burn →')).to_have_count(0)
    page.close()
    print('Worksheet coast forecast, committed model reload and unchanged physical parameters checked', flush=True)

    for difficulty in ['astronomer', 'legend']:
        page = browser.new_page(viewport={'width':390,'height':844})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL, wait_until='networkidle')
        page.evaluate(fixture, difficulty)
        page.get_by_role('button', name='Now', exact=True).click()
        page.get_by_role('button', name='Launch now', exact=True).click()
        assert page.get_by_role('button', name='🚀 Confirm launch', exact=True).count() == 0
        page.get_by_role('button', name='🕹 Begin manual ascent', exact=True).click()
        page.wait_for_function("__game.getState().phase==='ascent'")
        page.get_by_role('button', name='Request ECHO rescue', exact=True).click()
        page.get_by_role('button', name='Keep manual control', exact=True).click()
        assert page.evaluate('__game.getState().piloting.assisted.length') == 0
        # Trigger the real automatic-rescue branch with a falling ascent fixture.
        page.evaluate('''()=>{const a=__ascent;Object.assign(a.state.current,{t:100,r:a.params.R+1000,vr:-200,vt:0});a.controls.pause(false)}''')
        page.get_by_role('heading',name='Continue with ECHO assistance?',exact=True).wait_for()
        assert not page.evaluate("__game.getState().piloting.assisted.includes('ascent')")
        page.get_by_role('button',name='Continue assisted',exact=True).click()
        page.wait_for_function("__game.getState().piloting.assisted.includes('ascent')")
        page.evaluate('''()=>{const a=__ascent;Object.assign(a.state.current,{r:a.params.R+a.params.orbitAlt,vr:0,vt:Math.sqrt(a.params.mu/(a.params.R+a.params.orbitAlt)),dv:a.baseline})}''')
        page.get_by_role('button', name='Use standard departure', exact=True).click()
        page.wait_for_function("__game.getState().phase==='flight'")
        # Bypass the coast animation only; keep the actual destination landing UI.
        page.evaluate("__game.setState({phase:'landing'})")
        page.get_by_role('button', name='ECHO landing', exact=True).click()
        page.get_by_role('button', name='Continue assisted', exact=True).click()
        page.wait_for_function("__game.getState().phase==='results' && __game.getState().atlas.length===1")
        assert page.evaluate('__game.getState().atlas[0].assisted')
        assert page.evaluate('__game.getState().atlas[0].score') == 0
        assert page.evaluate('Object.keys(__game.getState().campaign[1].best).length') == 0
        assert page.evaluate('__game.getState().campaign[1].done')
        assert page.evaluate('__game.getState().achievements.length') == 0
        assert page.get_by_role('columnheader', name='Points', exact=True).count() == 0
        assert page.evaluate('Object.keys(__game.getState().sheet).length') > 5
        assert page.evaluate('__game.getState().logs.length') > 0
        # Story rewards intentionally remain available on an assisted journey.
        # Close the queued story presentation to inspect the underlying debrief.
        page.evaluate('()=>{const s=__game.getState();__game.setState({storyQueue:[],narrative:{...s.narrative,active:null}})}')
        page.evaluate("navigator.clipboard.writeText=t=>{window.__share=t;return Promise.resolve()}")
        page.get_by_role('button', name='Share assisted journey', exact=True).click()
        shared = page.evaluate('window.__share')
        assert 'assisted journey · unscored' in shared and 'pts' not in shared and 'grade' not in shared
        page.screenshot(path=str(out / f'assisted-{difficulty}.png'))
        # A successful manual branch must still earn a normal grade.
        page.evaluate(fixture, difficulty)
        page.evaluate("__game.setState({phase:'ascent',pendingLaunch:{plan:__flightFixture.plan}})")
        page.wait_for_function('__ascent.runId===__game.getState().runId')
        page.evaluate('''()=>{const a=__ascent;Object.assign(a.state.current,{r:a.params.R+a.params.orbitAlt,vr:0,vt:Math.sqrt(a.params.mu/(a.params.R+a.params.orbitAlt)),dv:a.baseline});a.controls.pause(false)}''')
        page.get_by_role('button', name='Use standard departure', exact=True).wait_for()
        assert page.evaluate('__game.getState().piloting.ascent') == 'manual'
        page.get_by_role('button', name='Use standard departure', exact=True).click()
        page.evaluate("__game.setState({phase:'landing'})")
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        page.evaluate('''difficulty=>{const x=__prologue;const s=x.sim.current;s.alt=11001;const f=x.terrain.features.find(f=>f.kind==='flat');s.d.x=(f.x0+f.x1)/2;s.d.y=x.terrain.height(s.d.x)+.01;s.d.vy=difficulty==='legend'?-6:-1;s.d.vx=0;s.d.th=0;s.d.om=0}''', difficulty)
        page.get_by_role('button', name='Continue', exact=True).wait_for()
        page.get_by_role('button', name='Continue', exact=True).click()
        page.wait_for_function("__game.getState().phase==='results' && __game.getState().atlas.length===2")
        assert page.evaluate('__game.getState().piloting.landing') == 'manual'
        assert page.evaluate('__game.getState().arrival.landing') == ('rough' if difficulty == 'legend' else 'clean')
        assert not page.evaluate('__game.getState().atlas.at(-1).assisted || false')
        assert page.evaluate('Object.keys(__game.getState().campaign[1].best).length') == 1
        assert page.get_by_role('columnheader', name='Points', exact=True).is_visible()
        # Destination-only emergency rescue must also remove hard-mode scoring.
        page.evaluate(fixture, difficulty)
        page.evaluate("__game.setState({phase:'landing',outcome:__flightFixture,piloting:{ascent:'manual',assisted:[]}})")
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        page.evaluate('''()=>{const x=__prologue;const s=x.sim.current;s.alt=11001;s.d.x=0;s.d.y=x.terrain.height(0)+1200;s.d.vy=-20;s.d.vx=0;s.d.th=0}''')
        expect(page.get_by_text('Attitude hold · Off', exact=True)).to_be_visible()
        expect(page.get_by_role('combobox', name='Attitude hold')).to_have_count(0)
        page.evaluate('''()=>{const x=__prologue;Object.assign(x.sim.current.d, {y:x.terrain.height(0)+100, vy:-120})}''')
        page.wait_for_function("__game.getState().piloting.assisted.includes('landing')")
        page.get_by_role('button', name='ECHO landing', exact=True).click()
        page.get_by_role('button', name='Continue assisted', exact=True).click()
        page.wait_for_function("__game.getState().phase==='results' && __game.getState().atlas.length===3")
        assert page.evaluate('__game.getState().atlas.at(-1).assisted')
        assert not errors, errors
        print(f'{difficulty}: explicit ascent/landing assistance, unscored rescue and manual scoring checked', flush=True)
        page.close()
    browser.close()
print('PASS attitude targets, mode defaults, manual override and Retrograde fallback; variable throttle, worksheet forecast, flight practice and hard-mode rescue; phone, desktop and landscape layouts')
