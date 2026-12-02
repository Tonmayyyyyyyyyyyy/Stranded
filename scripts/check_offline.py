"""Checks the production build under /Stranded/, including a closed-browser offline restart.
Serve a disposable copy of dist at work/pwa-site/Stranded on localhost:4173.
This modifies only that disposable service worker to exercise the update protocol.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, shutil, base64, sys
root=Path('work/pwa-check');root.mkdir(parents=True,exist_ok=True)
profile=root/'profile'
if profile.exists():shutil.rmtree(profile)
url=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:4173/Stranded/'
site=Path(sys.argv[2]) if len(sys.argv)>2 else Path('work/pwa-site/Stranded')
saved={'version':2,'state':{'phase':'play','screen':'hub','runId':515151,'seed':316,'chapter':1,'savedT':8000,'navigatorName':'Offline navigator','settings':{'difficulty':'navigator','sound':False,'survival':False,'formulas':True,'freeRoam':True,'rulesetVersion':12},'readings':[{'id':'offline-reading','at':7000,'key':'g','value':8.8,'kept':True,'note':'Offline field record'}]}}
errors=[]
with sync_playwright() as p:
 def launch():return p.chromium.launch_persistent_context(str(profile),executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'],viewport={'width':1280,'height':900})
 c=launch();page=c.pages[0];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("if(!localStorage.getItem('stranded-save-v1'))localStorage.setItem('stranded-save-v1',"+json.dumps(json.dumps(saved))+");")
 page.goto(url);page.get_by_role('button',name='Resume expedition',exact=True).click()
 page.wait_for_function('navigator.serviceWorker.getRegistration().then(r=>!!r?.active)',timeout=30000)
 page.wait_for_function('!!navigator.serviceWorker.controller')
 page.keyboard.press('F2')
 page.get_by_text('Offline ready · this version’s game files are stored on this device.',exact=True).wait_for(state='attached')
 page.screenshot(path=str(root/'offline-ready.png'))
 # An actual IndexedDB photograph must survive app updates as well as the save.
 page.evaluate("""async()=>{await new Promise((resolve,reject)=>{let r=indexedDB.open('stranded-memories',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>{let db=r.result,t=db.transaction('photos','readwrite');t.objectStore('photos').put(new Blob(['retained photograph'],{type:'image/png'}),'offline-photo');t.oncomplete=()=>{db.close();resolve()};t.onerror=reject};r.onerror=reject})}""")
 cached=page.evaluate("async()=>{let names=await caches.keys();let cache=await caches.open(names.find(n=>n.startsWith('stranded-shell-')));return (await cache.keys()).map(r=>r.url)}")
 assert any('/fonts/inter-' in f for f in cached) and any('/assets/world.worker-' in f for f in cached),cached
 assert all(any(name in f for f in cached) for name in ['crew-atlas-','equipment-atlas-','terrain-atlas-']), cached
 c.close()
 # New browser process, same disk profile, network disabled before navigation.
 c=launch();c.set_offline(True);page=c.pages[0];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url,wait_until='domcontentloaded');page.get_by_role('button',name='Resume expedition',exact=True).wait_for(timeout=30000)
 assert page.get_by_text('Offline field record',exact=False).count()>0
 page.get_by_role('button',name='Resume expedition',exact=True).click();page.keyboard.press('F2')
 assert page.evaluate("JSON.parse(localStorage.getItem('stranded-save-v1')).state.navigatorName")=='Offline navigator'
 page.keyboard.press('Escape')
 # Fetch a new worker online; it must WAIT rather than reloading the active game.
 c.set_offline(False)
 sw=site/'sw.js';original=sw.read_text();sw.write_text(original.replace("const CACHE = PREFIX + '","const CACHE = PREFIX + 'update-check-",1))
 page.evaluate('async()=>{let r=await navigator.serviceWorker.getRegistration();await r.update()}')
 page.wait_for_function('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)',timeout=30000)
 assert page.evaluate("!localStorage.getItem('stranded-before-update')")
 page.keyboard.press('F2')
 page.get_by_role('button',name='Check for update',exact=True).click()
 page.get_by_role('button',name='Save backup & update',exact=True).wait_for()
 with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Save backup & update',exact=True).click()
 page.get_by_role('button',name='Resume expedition',exact=True).wait_for()
 states=page.evaluate("()=>[JSON.parse(localStorage.getItem('stranded-save-v1')).state,JSON.parse(localStorage.getItem('stranded-before-update')).state]")
 for state in states:assert state['navigatorName']=='Offline navigator' and state['readings'][0]['id']=='offline-reading'
 blob=page.evaluate("""async()=>await new Promise((resolve,reject)=>{let r=indexedDB.open('stranded-memories',1);r.onsuccess=()=>{let db=r.result,q=db.transaction('photos').objectStore('photos').get('offline-photo');q.onsuccess=async()=>{resolve(await q.result.text());db.close()};q.onerror=reject};r.onerror=reject})""")
 assert blob=='retained photograph',blob
 sw.write_text(original)
 result={'closed_browser_offline_restart':True,'update_waited':True,'save_and_backup_preserved':True,'photo_database_preserved':True,'cached_files':len(cached),'external_assets':any(not f.startswith(url) for f in cached),'errors':errors}
 (root/'results.json').write_text(json.dumps(result,indent=2));assert not errors,errors;print(json.dumps(result));c.close()
