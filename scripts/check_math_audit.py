"""UI checks for sphere-size teaching and an engineered outward-escape ascent.
Uses isolated Chromium profiles, not native-device or human campaign evidence.
"""
from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/math-audit');out.mkdir(parents=True,exist_ok=True)
rows=[];errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for w,h in [(1440,900),(390,844),(844,390)]:
        context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base,wait_until='networkidle')
        page.evaluate("async()=>(await import('/src/ui/tutorial/schoolPractice.ts')).startSchoolExercise('size')")
        lab=page.get_by_role('region',name='Angular size and uncertainty mini expedition',exact=True)
        expect(lab).to_be_visible(timeout=30000)
        before=float(page.locator('[data-size-radius]').get_attribute('data-size-radius'))
        lab.get_by_role('button',name='Double the distance, keep the angle',exact=True).click()
        after=float(page.locator('[data-size-radius]').get_attribute('data-size-radius'));assert abs(after/before-2)<1e-10
        expect(lab.locator('.katex-error')).to_have_count(0)
        # The green radius and blue sightline meet at a geometric tangent (right angle).
        assert lab.locator('svg').evaluate('''svg=>{const paths=svg.querySelectorAll('path'),num=s=>s.match(/-?[0-9.]+/g).map(Number),a=num(paths[0].getAttribute('d')),r=num(paths[1].getAttribute('d'));return Math.abs((a[2]-a[0])*(r[2]-r[0])+(a[3]-a[1])*(r[3]-r[1]))<1e-6}''')
        lab.screenshot(path=str(out/f'sphere-lab-{w}.png'))
        # Start a fresh direct-flight fixture. Inject only a physically unbound ascent state.
        page.evaluate('''async()=>{const {ECHO}=await import('/src/game/echo.ts');const {currentWorld}=await import('/src/game/sim.ts');const {truthValues}=await import('/src/engine/chain.ts');const {modelFromPrimaries,bestDirectTransfer}=await import('/src/engine/planner.ts');const {G}=await import('/src/engine/constants.ts');
__game.getState().newGame(316,{difficulty:'cadet',survival:false,sound:false,formulas:true},1);const sys=currentWorld().system,sheet=Object.fromEntries(Object.entries(truthValues(sys)).map(([k,value])=>[k,{value,sigma:0}]));const plan=bestDirectTransfer(modelFromPrimaries(sheet),sys.windows[0]).plan;
__clock.t=plan.departTime;__clock.paused=true;__game.setState({sheet,phase:'ascent',savedT:plan.departTime,pendingLaunch:{plan,ascentModel:{R:sys.home.radius,mu:G*sys.home.mass}},storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}});}''')
        resume=page.get_by_role('button',name='Resume expedition',exact=True)
        if resume.count():resume.click()
        page.wait_for_function('window.__ascent?.runId===__game.getState().runId')
        page.evaluate('''()=>{const x=__ascent,p=x.params;x.state.current={...x.state.current,r:p.R+300000,vr:1000,vt:Math.sqrt(3*p.mu/(p.R+300000)),t:1000,dv:x.baseline+2000};x.controls.pause(false);}''')
        expect(page.get_by_role('heading',name='Escape energy reached',exact=True)).to_be_visible(timeout=10000)
        expect(page.get_by_text('Parking orbit confirmed',exact=True)).to_have_count(0)
        assert 'Orbit achieved.' not in page.locator('body').inner_text()
        expect(page.get_by_role('button',name='Use standard departure',exact=True)).to_have_count(0)
        page.screenshot(path=str(out/f'ascent-escape-{w}.png'))
        page.get_by_role('button',name='Review flown escape →',exact=True).click()
        page.wait_for_function('__game.getState().phase==="departure"')
        assert page.evaluate('__game.getState().pendingLaunch.departure.cue===null')
        assert page.evaluate('__game.getState().pendingLaunch.departure.ascentDv>0')
        page.get_by_role('button',name='Burn & flight data',exact=True).click()
        page.get_by_role('button',name='Begin cruise',exact=True).click()
        page.wait_for_function('__game.getState().phase==="flight"')
        assert page.evaluate('__game.getState().outcome.departure.flownDv')==0
        assert page.evaluate('__game.getState().outcome.result.departCost===__game.getState().outcome.departure.ascentDv')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        rows.append({'viewport':[w,h],'sphere_teaching_and_uncertainty':True,'tangent_geometry':True,'unbound_ascent_handoff':True,'actual_fuel_retained':True})
        print('PASS math audit UI',w,h,flush=True);context.close()
    browser.close()
assert not errors,errors
(out/'browser-results.json').write_text(json.dumps({'cases':rows,'errors':errors},indent=2))
