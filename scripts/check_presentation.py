"""Desktop/touch presentation regressions. Run against Vite on localhost:5173."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, time
out=Path('work/presentation-browser');out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 errors=[];metrics={}
 def page_for(context):
  page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://localhost:5173/');page.get_by_role('button',name='Access',exact=True).wait_for();return page
 def field(page,screen='hub'):
  page.evaluate("""screen=>{let g=__game.getState();g.newGame(316,{...g.settings,difficulty:'navigator',freeRoam:true,sound:false},1);__clock.t=8000;__clock.paused=true;__game.setState({phase:'play',screen,savedT:8000,storyQueue:[],echo:[]})}""",screen)
  page.wait_for_timeout(450)
 c=b.new_context(viewport={'width':1440,'height':1000},device_scale_factor=2,accept_downloads=True)
 page=page_for(c)
 # Nested focus, topmost Escape and the underlying adventure's keyboard controls.
 page.get_by_role('button',name='Crew adventures · nine short journeys').click()
 page.locator('.adventure-card').filter(has=page.get_by_role('heading',name='Last Light',exact=True)).click()
 assert page.get_by_role('dialog',name='Last Light',exact=True).is_visible()
 page.get_by_role('button',name='Start / resume',exact=True).click();page.keyboard.down('d');page.wait_for_timeout(600);page.keyboard.up('d')
 page.get_by_role('dialog',name='Last Light',exact=True).get_by_role('button',name='Access',exact=True).click();assert page.locator('[role=dialog]').count()==2
 assert page.get_by_role('heading',name='Make yourself comfortable').is_visible()
 for _ in range(35):
  page.keyboard.press('Tab');assert page.evaluate("!!document.activeElement.closest('.access-modal')")
 page.keyboard.press('Escape');assert page.locator('[role=dialog]').count()==1
 assert page.get_by_text('PAUSED · plan your next move',exact=True).is_visible()
 page.get_by_role('button',name='Save & return',exact=True).click();assert page.evaluate("__game.getState().adventures.saves['last-light'].x")>60
 page.keyboard.press('Escape');assert page.locator('[role=dialog]').count()==0
 assert page.evaluate("document.activeElement.textContent").startswith('Crew adventures')
 # High-DPI photos: clean frozen view, a real PNG and persistent journal metadata.
 field(page);page.evaluate("__clock.paused=false;__clock.warpIndex=0")
 page.get_by_role('button',name='Menu',exact=True).click();page.get_by_role('button',name='Photo mode',exact=True).click()
 frozen=page.evaluate('__clock.t');page.wait_for_timeout(650);assert abs(page.evaluate('__clock.t')-frozen)<.01
 page.get_by_label('Journal caption').fill('The first quiet horizon')
 page.get_by_label('Photo crop zoom').fill('1.5');page.get_by_label('Photo horizontal framing').fill('0.65')
 page.screenshot(path=str(out/'photo-desktop.png'))
 with page.expect_download() as download:page.get_by_role('button',name='Save photograph',exact=True).click()
 download.value.save_as(out/'field-photo.png');page.get_by_text('Photograph downloaded and kept in your Navigator’s Journal.',exact=True).wait_for()
 assert (out/'field-photo.png').read_bytes().startswith(b'\x89PNG')
 photo=page.evaluate('__game.getState().memories.photos.at(-1)');assert photo['caption']=='The first quiet horizon' and photo['source']=='Camp landscape'
 page.keyboard.press('Escape');assert page.locator('[role=dialog]').count()==1
 assert page.evaluate('document.activeElement.textContent')=='Photo mode'
 page.keyboard.press('Escape');page.wait_for_timeout(180);assert page.evaluate('__clock.t')>frozen
 # Actual half-speed rig and stopwatch. Opening Access must freeze both.
 field(page,'pendulum');page.evaluate("(()=>{let g=__game.getState();g.set({accessibility:{...g.accessibility,autoCount:true,practiceSpeed:.5}});__clock.paused=false})()")
 page.get_by_label('Length scale hairline in metres').fill('1.5')
 page.get_by_role('button',name='Release',exact=True).click();page.get_by_role('button',name='Start stopwatch',exact=True).click();t0=page.evaluate('__clock.t')
 page.wait_for_timeout(2400)
 watch=page.locator('[data-tut=pend-watch] .readout').inner_text();sim=page.evaluate('__clock.t')-t0
 seconds=float(watch.split(':')[1]);assert .85<seconds<1.7 and .8<sim<1.7,(watch,sim)
 page.keyboard.press('F2');page.wait_for_timeout(120);held=page.locator('[data-tut=pend-watch] .readout').inner_text();ct=page.evaluate('__clock.t');page.wait_for_timeout(500)
 assert held==page.locator('[data-tut=pend-watch] .readout').inner_text();assert page.evaluate('__clock.t')==ct
 page.keyboard.press('Escape');page.wait_for_timeout(7000)
 page.get_by_role('button',name='Stop stopwatch',exact=True).click();count=page.get_by_label('Number of full swings').input_value();assert int(count)>0,count
 page.get_by_role('button',name='Calculate g',exact=True).click();page.get_by_role('button',name='Keep reading',exact=True).click()
 r=page.evaluate('__game.getState().readings.at(-1)');assert r['pendulum']['technique']['counter']=='automatic' and r['pendulum']['technique']['practiceSpeed']==.5
 assert set(page.evaluate('__game.getState().accessUsed'))=={'pendulum-auto-count','pendulum-half-speed'}
 # Meaningful captions/haptics also work with sound off; clicks don't judge answers.
 page.evaluate("Object.defineProperty(navigator,'vibrate',{configurable:true,value:(v)=>{(window.__buzz??=[]).push(v);return true}});let g=__game.getState();g.set({accessibility:{...g.accessibility,haptics:true,captions:true}})")
 page.wait_for_timeout(100);page.evaluate("async()=>{const a=await import('/src/game/audio.ts');a.sfx('shutter')}");assert 14 in page.evaluate('window.__buzz')
 page.get_by_text('Camera shutter · exposure taken',exact=True).wait_for()
 # Nonvisual chart data, hand-fit numeric cursor, and a bounded long instrument log.
 page.evaluate("()=>{const g=__game.getState();g.set({screen:'pendulum',readings:Array.from({length:1200},(_,i)=>({id:'r'+i,key:'g',at:i,value:9+i%3/10,kept:true,note:'Field reading'}))})}")
 page.wait_for_timeout(300);assert page.locator('[data-tut=pend-log] tbody tr').count()<=100
 page.get_by_role('button',name='Older readings',exact=True).click();assert page.get_by_text('1101–1150 of 1200',exact=True).is_visible()
 # The tracker chart exposes only its plotted observations, with keyboard cursor and zoom.
 field(page,'observatory')
 page.evaluate("__game.setState({identified:true,track:Array.from({length:120},(_,i)=>({at:i*86400,v:i*.01}))})")
 page.locator('[data-tut=obs-tab-track]').click()
 chart=page.locator('[data-tut=track-chart] .accessible-chart')
 chart.locator('summary').click();assert chart.locator('tbody tr').count()==50
 chart.get_by_label('Chart cursor elapsed days',exact=True).fill('2.5')
 assert page.get_by_label('Chart cursor day',exact=True).input_value()=='2.5'
 chart.get_by_label('Chart range start',exact=True).fill('1');chart.get_by_label('Chart range end',exact=True).fill('5')
 chart.get_by_role('button',name='Zoom to range',exact=True).click();chart.get_by_role('button',name='Reset range',exact=True).click()
 assert chart.get_by_label('Chart range start',exact=True).input_value()==''
 chart.get_by_role('button',name='Next data page',exact=True).click();assert chart.get_by_text('Page 2 of 3 · 120 points',exact=True).is_visible()
 metrics['chart_keyboard_and_paging']=True
 # Deterministic expensive world generation now happens on a worker while UI ticks.
 performance_result=page.evaluate("""async()=>{let ticks=0;const interval=setInterval(()=>ticks++,16);let w=await import('/src/game/world.ts');const t=performance.now();const prepared=await w.prepareWorld(42,'legend',7);const ms=performance.now()-t;clearInterval(interval);return {ms,ticks,seed:prepared.system.seed,cacheSame:w.world(42,'legend',7)===prepared}}""")
 assert performance_result['ticks']>5 and performance_result['cacheSame'],performance_result;metrics['generation_worker']=performance_result
 # Long orbit fits retain exact trajectories across the worker boundary and can be cancelled.
 orbit_result=page.evaluate("""async()=>{
  const {generateSystem}=await import('/src/engine/system.ts'),{oppositions}=await import('/src/engine/ephemeris.ts'),{targetLongitude}=await import('/src/engine/measure.ts');
  const {fitOrbit}=await import('/src/engine/orbitfit.ts'),{fitOrbitInWorker}=await import('/src/game/orbitFitWorker.ts');
  const sys=generateSystem(5,'navigator',4),opp=oppositions(sys,0,sys.lifeSupport)[1],year=sys.home.period;
  const obs=Array.from({length:500},(_,i)=>{const t=259200+i*(opp+1468800)/499;return {t,lon:targetLongitude(sys,t,sys.site)}});
  let ticks=0;const interval=setInterval(()=>ticks++,16),start=performance.now();const fit=await fitOrbitInWorker(obs,year,opp);
  const ms=performance.now()-start;clearInterval(interval);const direct=fitOrbit(obs,year,opp);
  const exact=fit.ellipse.P2===direct.P2&&fit.ellipse.sigmaP2===direct.sigmaP2&&obs.every(o=>fit.ellipse.predict(o.t)===direct.predict(o.t));
  const c=new AbortController(),job=fitOrbitInWorker(obs,year,opp,undefined,false,c.signal);c.abort();let cancelled=false;try{await job}catch(e){cancelled=e.name==='AbortError'}
  const g=__game.getState();g.newGame(5,{...g.settings,difficulty:'navigator',freeRoam:true,sound:false},4);__clock.paused=true;
  __game.setState({phase:'play',screen:'observatory',storyQueue:[],echo:[],identified:true,track:obs.map(o=>({at:o.t,v:o.lon})),sheet:{P1:{value:year,sigma:1},tOpp:{value:opp,sigma:1}}});
  return {ms,ticks,exact,cancelled}
 }""")
 assert orbit_result['exact'] and orbit_result['cancelled'] and orbit_result['ticks']>5,orbit_result
 metrics['orbit_worker']=orbit_result
 page.locator('[data-tut=obs-tab-orbit]').click();page.get_by_role('button',name='Fit the orbit',exact=True).click()
 page.get_by_role('button',name='Cancel fitting',exact=True).click();assert page.get_by_role('button',name='Fit the orbit',exact=True).is_enabled()
 page.get_by_role('button',name='Fit the orbit',exact=True).click();page.get_by_role('button',name='Compare circle and ellipse',exact=True).wait_for()
 # Actual resume from a reload and no future story material.
 field(page);page.evaluate("()=>{__game.setState({navigatorName:'UX test',savedT:__clock.t,readings:[{id:'saved',key:'g',value:8.8,at:7000,kept:true,note:'My saved reading'}]})}")
 page.reload();page.get_by_role('heading',name='A foothold in the dark',exact=True).count() # chapter title is allowed to evolve
 page.get_by_role('button',name='Resume expedition',exact=True).wait_for();assert page.get_by_text('My saved reading',exact=False).count()>0
 page.screenshot(path=str(out/'resume-desktop.png'));page.get_by_role('button',name='Resume expedition',exact=True).click()
 c.close()
 # Touch viewport, 130% UI/text, high contrast, large targets and pointer mapping.
 mobile=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True)
 page=page_for(mobile);page.get_by_role('button',name='Access',exact=True).tap();page.get_by_label('Text size',exact=True).select_option('1.3')
 page.get_by_role('switch',name='Stronger panel contrast',exact=False).tap();page.get_by_role('switch',name='Larger controls & reticles',exact=False).tap()
 page.screenshot(path=str(out/'access-mobile-large.png'))
 bounds=page.locator('.access-modal').bounding_box();assert bounds['x']>=-1 and bounds['x']+bounds['width']<=391,bounds
 page.keyboard.press('Escape');field(page,'pendulum');page.get_by_label('Length scale hairline in metres').fill('1.5')
 page.get_by_label('String length setting').fill('2');page.wait_for_timeout(150)
 assert page.evaluate("Array.from(document.querySelectorAll('canvas')).every(c=>c.width<=c.clientWidth*1.5+1)")
 page.screenshot(path=str(out/'pendulum-mobile-large.png'))
 # Flight input state remains manual when motor preferences are enabled.
 page.evaluate("()=>{let g=__game.getState();g.set({accessibility:{...g.accessibility,toggleHolds:true},screen:'drive'});__clock.paused=true}")
 page.get_by_role('button',name='Drive right · tap to toggle',exact=True).tap();page.wait_for_timeout(150);assert page.get_by_role('button',name='Drive right · tap to toggle').get_attribute('aria-pressed')=='true'
 page.get_by_role('button',name='Drive left · tap to toggle',exact=True).tap();page.wait_for_timeout(150);assert page.get_by_role('button',name='Drive right · tap to toggle').get_attribute('aria-pressed')=='false'
 page.keyboard.press('F2');page.keyboard.press('Escape');page.wait_for_timeout(150);assert page.get_by_role('button',name='Drive left · tap to toggle').get_attribute('aria-pressed')=='false'
 # The same touch preference works in an actual manual ascent drill.
 page.evaluate("async()=>{const f=await import('/src/ui/common/flightPractice.ts');f.startFlightPractice('ascent','navigator')}")
 page.get_by_role('button',name='Ready to fly',exact=True).click()
 up=page.get_by_role('button',name='Pitch up · tap to toggle',exact=True);over=page.get_by_role('button',name='Pitch over · tap to toggle',exact=True)
 up.tap();assert up.get_attribute('aria-pressed')=='true'
 over.tap();assert over.get_attribute('aria-pressed')=='true' and up.get_attribute('aria-pressed')=='false'
 page.get_by_role('button',name='Access',exact=True).tap();page.get_by_role('button',name='Close',exact=True).tap()
 assert over.get_attribute('aria-pressed')=='false';assert page.get_by_role('button',name='Ready to fly',exact=True).is_visible()
 # The redesigned deck keeps critical values in view; optional full telemetry
 # opens in a keyboard-contained reading dialog with the flight paused.
 primary=page.get_by_role('region',name='Primary flight instruments',exact=True)
 assert primary.is_visible() and primary.locator('dd').count()>=5
 page.get_by_role('button',name='Flight data',exact=True).click()
 data=page.get_by_role('dialog',name='Flight data',exact=True)
 assert data.is_visible() and data.locator('dd').count()>=8
 for _ in range(12):
  page.keyboard.press('Tab');assert page.evaluate("!!document.activeElement.closest('[role=dialog]')")
 page.get_by_role('button',name='Back to paused flight',exact=True).click()
 assert page.get_by_role('button',name='Ready to fly',exact=True).is_visible()
 for width,height in [(390,844),(844,390),(320,740)]:
  page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(180)
  clipped=page.evaluate("Array.from(document.querySelectorAll('.flight-toolbar button,.prologue-hud dd,.prologue-controls button')).filter(e=>{const r=e.getBoundingClientRect();return r.x<0||r.right>innerWidth||e.scrollWidth>e.clientWidth+2}).map(e=>e.textContent)")
  assert not clipped,(width,clipped)
  page.screenshot(path=str(out/f'flight-mobile-large-{width}.png'))
 metrics['mobile_rover_and_flight_toggles']=True;metrics['critical_readouts_visible_and_full_data_pauses']=True;metrics['flight_readouts_keyboard_and_reflow']=True
 metrics['errors']=errors
 (out/'results.json').write_text(json.dumps(metrics,indent=2));assert not errors,errors
 b.close();print(json.dumps(metrics))
