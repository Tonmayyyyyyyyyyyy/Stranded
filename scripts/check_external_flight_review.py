"""Engineering UI regressions for six reported external findings.

Uses isolated profiles, a known worksheet, synthetic observation logs and an
interrupted-descent fixture. Does not reproduce the unavailable c37 recording
or claim a player campaign completion/native-device test.
"""
from pathlib import Path
import json,re,sys
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
out=Path('work/external-flight-review');out.mkdir(parents=True,exist_ok=True)
errors=[];rows=[]
common='''const {ECHO}=await import('/src/game/echo.ts');
__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true},chapter);
__game.setState({storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}});
__clock.paused=true;'''
flight='''const {currentWorld}=await import('/src/game/sim.ts');const {truthValues}=await import('/src/engine/chain.ts');
const {bestDirectTransfer,modelFromPrimaries}=await import('/src/engine/planner.ts');
const {flyTransfer}=await import('/src/game/travelSupplies.ts');
const sys=currentWorld().system,sheet=Object.fromEntries(Object.entries(truthValues(sys)).map(([k,value])=>[k,{value,sigma:0}]));
const plan=bestDirectTransfer(modelFromPrimaries(sheet),sys.windows[0]).plan;
__game.setState({sheet});const outcome=flyTransfer(__game.getState(),sys,sys.fuelDv,plan);'''

def settle(page):
    page.wait_for_timeout(150)
    resume=page.get_by_role('button',name='Resume expedition',exact=True)
    if resume.count():resume.click()

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for w,h,large in [(1440,900,False),(390,844,False),(320,568,True),(844,390,False)]:
        context=browser.new_context(viewport={'width':w,'height':h},has_touch=True,reduced_motion='reduce')
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base,wait_until='networkidle')
        if large:
            page.keyboard.press('F2');page.get_by_label('Text size',exact=True).select_option('1.3');page.keyboard.press('Escape')
        # Unknown radius: visible, associated requirement and working instrument links.
        page.evaluate('async()=>{const chapter=2;'+common+"__game.setState({phase:'play',screen:'probe'});}")
        settle(page)
        button=page.get_by_role('button',name='Launch probe',exact=True);expect(button).to_be_disabled()
        requirement=page.get_by_role('status',name='Probe launch requirement',exact=True)
        requirement.scroll_into_view_if_needed();expect(requirement).to_contain_text('Planet radius R₂ is missing')
        assert button.get_attribute('aria-describedby')=='probe-launch-requirement'
        assert requirement.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        page.screenshot(path=str(out/f'probe-{w}.png'))
        requirement.get_by_role('button',name='Measure distance · rover',exact=True).click()
        page.wait_for_function('__game.getState().screen==="rover"')
        # Long moon log: full log remains present, bounded fit survives full-log reset.
        page.evaluate('async()=>{const chapter=1;'+common+'''
const {ARCSEC,DAY}=await import('/src/engine/constants.ts');
const moonTrack=Array.from({length:401},(_,i)=>{const x=i/4;return {at:x*DAY,v:30*Math.sin(2*Math.PI*x/3.3-.02*x+.4)*ARCSEC}});
const track=Array.from({length:101},(_,i)=>({at:i*DAY,v:.02*i}));
__game.setState({phase:'play',screen:'observatory',identified:true,moonTrack,track});}''')
        settle(page);page.get_by_role('button',name='Moon',exact=True).click()
        selected=page.locator('[aria-label="Selected moon fit"]');expect(selected).to_be_visible()
        page.get_by_role('button',name='Full log · recent fit',exact=True).click();expect(selected).to_be_visible()
        expect(page.get_by_text('Full observation log shown.',exact=False)).to_be_visible()
        page.get_by_label('Moon start day',exact=True).fill('0');page.get_by_label('Moon end day',exact=True).fill('100')
        page.get_by_role('button',name='Apply dates',exact=True).click()
        expect(page.get_by_role('button',name='Fit latest 20 days',exact=True)).to_be_visible()
        page.get_by_role('button',name='Fit latest 20 days',exact=True).click();expect(selected).to_be_visible()
        assert page.evaluate('__game.getState().moonTrack.length')==401
        selected.scroll_into_view_if_needed();page.screenshot(path=str(out/f'moon-{w}.png'))
        # Exercise the actual launch confirmation and compare its allowance to the stored flight budget.
        page.evaluate('async()=>{const chapter=1;'+common+flight+"__clock.t=plan.departTime;__game.setState({phase:'play',screen:'launch',savedT:plan.departTime,outcome:null});__clock.emit();}")
        settle(page);page.get_by_role('button',name='Launch now',exact=True).click()
        expected=page.evaluate('''async()=>{const {guidedLaunchBudget}=await import('/src/game/launchFuel.ts');const {launchWind}=await import('/src/game/launchWeather.ts');const {currentWorld}=await import('/src/game/sim.ts');const s=__game.getState(),sys=currentWorld().system;return guidedLaunchBudget(sys,s.penaltyDv,launchWind(sys.seed,__clock.t,s.settings.survival));}''')
        page.get_by_role('button',name=re.compile('Confirm launch')).click()
        now=page.get_by_role('button',name='Launch immediately',exact=True)
        if now.count():now.click()
        page.wait_for_function('__game.getState().phase==="flight"')
        assert abs(page.evaluate('__game.getState().outcome.cruise.budget')-expected)<1e-6
        # An unaffordable proposal is explained, and deliberate coasting is not an execution error.
        page.get_by_role('button',name='Plan correction',exact=True).click()
        page.get_by_label('Proposed Δv (m/s)',exact=True).fill('100000')
        expect(page.get_by_text('The proposed burn exceeds available fuel by',exact=False)).to_be_visible()
        expect(page.get_by_role('button',name='Let ECHO execute this burn',exact=True)).to_be_disabled()
        page.get_by_role('button',name='Coast without burning',exact=True).click()
        page.wait_for_function('__game.getState().outcome.navigation.finished')
        assert page.evaluate('__game.getState().outcome.navigation.burn.requested.spent')==0
        assert page.evaluate('__game.getState().outcome.result.correctionCost')==0
        page.evaluate("__game.setState({phase:'results'})")
        expect(page.get_by_text('Not attempted · deliberate coast',exact=True)).to_be_visible()
        expect(page.get_by_text('Correction execution error',exact=True)).to_have_count(0)
        page.screenshot(path=str(out/f'coast-{w}.png'))
        # An interrupted parachute descent must not report orbit or invent touchdown.
        page.evaluate('async()=>{const chapter=1;'+common+flight+'''
const {settleCruise}=await import('/src/game/travelSupplies.ts');const {routeOptions,useArrivalRoute}=await import('/src/game/arrivalFlight.ts');
const zero={vector:[0,0,0],spent:0},coasted=settleCruise(outcome,sys,{requested:zero,delivered:zero,pilot:'none',predictedSeparation:0});
const route=routeOptions(coasted,sys).find(r=>r.kind==='capture');if(!route)throw Error('No entry fixture');
__clock.t=123456;__game.setState({outcome:useArrivalRoute(coasted,route),phase:'landing',savedT:123456});}''')
        settle(page);page.wait_for_function('window.__prologue?.runId===__game.getState().runId')
        page.evaluate('''()=>{const s=__prologue.sim.current;s.stage='descent';s.d.y=11000;s.d.chute='open';s.d.t=51;s.entry.seconds=123;}''')
        page.get_by_role('button',name='Skip',exact=True).click()
        expect(page.get_by_role('heading',name='Descent skipped',exact=True)).to_be_visible()
        expect(page.get_by_role('heading',name='Safe in orbit',exact=True)).to_have_count(0)
        assert page.evaluate('__clock.t')==123630
        assert page.evaluate('__game.getState().arrival.coordinate===undefined')
        assert page.evaluate('__game.getState().arrival.at')==123630
        page.screenshot(path=str(out/f'skipped-{w}.png'))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        rows.append({'viewport':[w,h],'large_text':large,'probe_requirement':True,'long_moon_log':True,'launch_budget_match':True,'coast_accounting':True,'interrupted_descent':True})
        print('PASS six-finding UI flow',w,h,flush=True);context.close()
    browser.close()
assert not errors,errors
(out/'browser-results.json').write_text(json.dumps({'cases':rows,'errors':errors,'evidence':'engineered UI fixtures; original c37 unavailable'},indent=2))
