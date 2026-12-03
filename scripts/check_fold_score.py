"""Engineering scoring fixtures only; does not establish a completed campaign.
Requires Vite on 5173. Uses independent perfect-input expectations.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path('/tmp/stranded-fold-score');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:5173/',wait_until='networkidle')
 for spent,expected in [(0,1300),(.25,1200),(2,900)]:
  page.evaluate('''async spent=>{
   const {world}=await import('/src/game/world.ts');
   const {truthValues}=await import('/src/engine/chain.ts');
   const {scoredInputsFor}=await import('/src/engine/scoring.ts');
   __game.getState().newGame(316,{difficulty:'cadet',survival:false,sound:false,formulas:false,freeRoam:false},8);
   const sys=world(316,'cadet',8).system,truth=truthValues(sys);
   const sheet=Object.fromEntries(scoredInputsFor('stars').map(k=>[k,{value:truth[k],sigma:Math.abs(truth[k])*.001}]));
   __clock.t=0;__clock.paused=true;__clock.emit();
   __game.setState({sheet,penaltyDv:sys.fuelDv*spent,foldJump:{location:'Engineering fixture',at:0},outcome:null,phase:'results',debriefSeen:true,storyPreference:'logs',storyQueue:[],echo:[],actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:0}});
  }''',spent)
  expect(page.get_by_role('heading',name='Fold complete',exact=True)).to_be_visible()
  expect(page.locator('dt').filter(has_text='Measurement points').locator('xpath=following-sibling::dd[1]')).to_have_text('1,000.0')
  expect(page.locator('dt').filter(has_text='Score').locator('xpath=following-sibling::dd[1]')).to_have_text(str(expected))
  table=page.locator('[data-tut="results-table"]')
  expect(table.get_by_text('Optional · unscored',exact=True)).to_have_count(5)
  summary=page.get_by_text('How this score was calculated · version 3',exact=True)
  if summary.locator('..').get_attribute('open') is None:summary.click()
  expect(page.get_by_text('Stellar navigation scores the four local orbit-scale inputs and three stellar parallaxes.',exact=False)).to_be_visible()
  if spent==.25:
   summary.locator('..').screenshot(path=str(out/'fold-score-breakdown.png'))
   page.set_viewport_size({'width':390,'height':844})
   expect(summary).to_be_visible()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   summary.locator('..').screenshot(path=str(out/'fold-score-breakdown-phone.png'))
   page.set_viewport_size({'width':1440,'height':900})
 assert not errors,errors
 b.close()
 print('PASS fold scoring: seven required inputs; five optional inputs unscored; preserved, spent and exhausted fuel; scoring version and explanation; no browser errors')
