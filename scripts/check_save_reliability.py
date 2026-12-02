"""Save/load against Vite. Uses a disposable browser profile and synthetic expeditions."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('work/save-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 context=b.new_context(viewport={'width':1280,'height':900});page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://localhost:5173');page.get_by_role('button',name='Access',exact=True).wait_for()
 page.evaluate("async()=>{const f=await import('/src/ui/common/flightPractice.ts');f.startFlightPractice('ascent','navigator')}")
 page.get_by_role('button',name='Ready to fly',exact=True).click();page.get_by_role('button',name='Full',exact=True).click();page.wait_for_timeout(1300)
 page.get_by_role('button',name='Pause flight',exact=True).click();page.wait_for_timeout(650)
 before=page.evaluate('__game.getState().runtimeSnapshots.ascent.state')
 assert before['t']>0 and before['dv']>0,before
 page.reload();page.get_by_role('button',name='Resume expedition',exact=True).click();page.get_by_role('button',name='Ready to fly',exact=True).wait_for()
 after=page.evaluate('__game.getState().runtimeSnapshots.ascent.state');assert before==after,(before,after)
 assert page.get_by_label('Throttle',exact=False).count()>0
 page.evaluate("async()=>{const{savePhotoAsset}=await import('/src/game/recordAssets.ts');const blob=new Blob(['test photo bytes'],{type:'image/png'});await savePhotoAsset('backup-photo',blob);const g=__game.getState();g.set({memories:{...g.memories,photos:[{id:'backup-photo',at:0,title:'Test exposure',location:'Test site'}]}})}")
 page.keyboard.press('F2');page.get_by_role('button',name='Preview local diagnostic report',exact=True).click()
 with page.expect_download() as download:page.get_by_role('button',name='Download expedition backup',exact=True).click()
 download.value.save_as(out/'backup.json');backup=json.loads((out/'backup.json').read_text());assert backup['state']['runtimeSnapshots']['ascent']['state']==before
 assert backup['photos'][0]['id']=='backup-photo' and backup['photos'][0]['data'].startswith('data:image/png;base64,')
 page.locator('input[type=file]').set_input_files(out/'backup.json');page.get_by_role('button',name='Replace current expedition with this backup',exact=True).click()
 page.get_by_role('button',name='Restore expedition and checkpoints',exact=True).click()
 page.get_by_role('button',name='Resume expedition',exact=True).click();page.get_by_role('button',name='Ready to fly',exact=True).wait_for()
 assert page.evaluate('__game.getState().runtimeSnapshots.ascent.state')==before
 page.keyboard.press('F2')
 page.keyboard.press('Escape')
 # Destination descent restores the whole physical state and reopens paused.
 page.evaluate("async()=>{const f=await import('/src/ui/common/flightPractice.ts');f.startFlightPractice('landing','navigator')}")
 page.get_by_role('button',name='Ready to fly',exact=True).click();page.wait_for_timeout(1100)
 page.get_by_role('button',name='Pause flight',exact=True).click();page.wait_for_timeout(650)
 landing=page.evaluate('__game.getState().runtimeSnapshots.landing')
 page.reload();page.get_by_role('button',name='Resume expedition',exact=True).click();page.get_by_role('button',name='Ready to fly',exact=True).wait_for()
 assert page.evaluate('__game.getState().runtimeSnapshots.landing')==landing
 # Another tab's save pauses this tab and suppresses later persistence.
 second=page.context.new_page();second.goto('http://localhost:5173')
 second.evaluate("()=>{const raw=JSON.parse(localStorage.getItem('stranded-save-v1'));raw.state.savedT+=1;localStorage.setItem('stranded-save-v1',JSON.stringify(raw))}")
 second.close()
 page.keyboard.press('F2');page.get_by_text('Another tab changed this expedition.',exact=False).first.wait_for()
 stored=page.evaluate("localStorage.getItem('stranded-save-v1')");page.evaluate("__game.setState({navigatorName:'must not overwrite'})");assert page.evaluate("localStorage.getItem('stranded-save-v1')")==stored
 assert not errors,errors
 print(json.dumps({'ascent_snapshot_equal':True,'landing_snapshot_equal':True,'backup_export':True,'competing_tab_detected':True,'errors':errors}));b.close()
