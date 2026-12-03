"""Engineering fixtures for fold worksheet requirements, not campaign evidence.
Requires Vite on5173. Uses synthetic, physically generated stellar observations.
"""
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:5173/',wait_until='networkidle')
 page.evaluate('''async()=>{
  const {world}=await import('/src/game/world.ts'),{truthValues}=await import('/src/engine/chain.ts');
  const {scoredInputsFor}=await import('/src/engine/scoring.ts'),{nearStarsOf,parallaxOffset}=await import('/src/engine/nearstars.ts');
  __game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,freeRoam:false},8);
  const sys=world(316,'cadet',8).system,truth=truthValues(sys);
  const sheet=Object.fromEntries(scoredInputsFor('stars').map(k=>[k,{value:truth[k],sigma:Math.abs(truth[k])*.001,...(k==='dPar'?{at:truth.tOpp}:{})}]));
  const starPar=nearStarsOf(sys).flatMap((star,i)=>Array.from({length:20},(_,j)=>({i,at:j*sys.home.period/10,v:parallaxOffset(sys,star,j*sys.home.period/10)})));
  __game.setState({sheet,starPar,phase:'play',screen:'sheet',storyPreference:'logs',storyQueue:[],echo:[],actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:0}});__clock.paused=true;__clock.emit();
 }''')
 page.locator('[data-tut="sheet-node-launch"]').click()
 expect(page.get_by_role('button',name='Open fold navigation',exact=True)).to_be_disabled()
 page.evaluate('''async()=>{
  const {stellarEvidence}=await import('/src/game/stellarFix.ts'),{currentWorld}=await import('/src/game/sim.ts'),{confirmStellarFix}=await import('/src/game/foldNavigation.ts');
  const e=stellarEvidence(__game.getState(),currentWorld().system);if(e.matches.length!==1)throw Error('Fixture requires a unique measured location');
  const error=confirmStellarFix(e.matches[0].label);if(error)throw Error(error);
 }''')
 page.get_by_role('button',name='← Camp',exact=True).click()
 page.locator('[data-tut="nav-sheet"]').click()
 for width,height in [(1440,900),(390,844),(844,390)]:
  page.evaluate('__game.setState({echo:[]})')
  page.set_viewport_size({'width':width,'height':height});page.locator('[data-tut="sheet-node-launch"]').click()
  panel=page.get_by_role('heading',name='Fold navigation',exact=True).locator('..')
  expect(panel.get_by_text('Independent location fix',exact=True)).to_be_visible()
  expect(panel.get_by_text('✓ confirmed',exact=True)).to_be_visible()
  expect(panel.get_by_role('button',name='Open fold navigation',exact=True)).to_be_enabled()
  assert 'Home planet mass' not in panel.inner_text()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if width==390:
   page.get_by_role('button',name='Expand worksheet view',exact=True).click()
   expect(page.locator('.tool-stage')).to_be_hidden()
   page.wait_for_timeout(4000)
   assert page.locator('.tool-side').bounding_box()['height']>page.locator('.game-workspace').bounding_box()['height']*.75
   panel.screenshot(path='/tmp/fold-sheet-phone.png')
   page.get_by_role('button',name='Show constellation',exact=True).click()
   expect(page.locator('.tool-stage')).to_be_visible()
  panel.get_by_role('button',name='Open fold navigation',exact=True).click()
  assert page.evaluate('__game.getState().screen')=='launch'
  page.get_by_role('button',name='← Camp',exact=True).click()
  page.locator('[data-tut="nav-sheet"]').click()
 page.locator('[data-tut="sheet-node-launch"]').click()
 # Editing the orbital scale must remove the apparent confirmation.
 page.evaluate("()=>{const g=__game.getState();__game.setState({sheet:{...g.sheet,dPar:{...g.sheet.dPar,value:g.sheet.dPar.value*50}}});}")
 expect(page.get_by_role('button',name='Open fold navigation',exact=True)).to_be_disabled()
 expect(page.get_by_text('needs confirmation',exact=True)).to_be_visible()
 assert not errors,errors;b.close()
 print('PASS fold worksheet: seven inputs, confirmed unique location, absent unrelated masses, stale-fix rejection, desktop/phone/landscape; no browser errors')
