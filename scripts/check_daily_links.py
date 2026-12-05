"""Daily preview, rollover, sharing and save protection in isolated Chromium profiles.

Run against Vite; test-only store hooks never touch an existing player profile.
"""
import json
from pathlib import Path
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'
out = Path('work/daily-links'); out.mkdir(parents=True, exist_ok=True)
before = '2026-12-05T23:59:59.999Z'
after = '2026-12-06T00:00:00.000Z'
clock_script = """window.__dailyNow=Date.parse('2026-12-05T23:59:59.999Z');
const NativeDate=Date;window.Date=class extends NativeDate {
 constructor(...args){super(...(args.length?args:[window.__dailyNow]));}
 static now(){return window.__dailyNow;}
};"""
errors = []; cases = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for width, height, clipboard in [(1440,900,'ok'), (390,844,'reject'), (320,568,'missing')]:
        context = browser.new_context(viewport={'width':width,'height':height}, timezone_id='Asia/Dhaka')
        context.add_init_script(clock_script)
        if clipboard == 'ok':
            context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.__copied=text}})")
        elif clipboard == 'reject':
            context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('blocked')}}})")
        else:
            context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined})")
        page = context.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base+'?daily=1', wait_until='networkidle')
        dialog = page.get_by_role('dialog', name='A shared expedition', exact=True)
        expect(dialog.get_by_text('Daily system · 5 December 2026 (UTC)', exact=True)).to_be_visible()
        expect(dialog.get_by_text('Daily changes at 00:00 UTC', exact=False)).to_be_visible()
        seed = page.evaluate('async()=> (await import("/src/game/shareExpedition.ts")).dailyIdentity().seed')
        # Keep an already-open preview through UTC midnight.
        page.evaluate('(value)=>window.__dailyNow=Date.parse(value)', after)
        dialog.get_by_role('button', name='Copy dated challenge link', exact=True).click()
        if clipboard == 'ok':
            page.wait_for_function('!!window.__copied'); link = page.evaluate('window.__copied')
        else:
            field = dialog.get_by_role('textbox', name='Dated challenge link', exact=True)
            expect(field).to_be_visible(); link = field.input_value()
            dialog.get_by_role('button', name='Select link', exact=True).click()
            assert field.evaluate('(el)=>el.selectionEnd-el.selectionStart') == len(link)
        assert 'daily=2026-12-05' in link and 'seed='+str(seed) in link
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert dialog.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
        page.screenshot(path=str(out/f'daily-copy-{width}.png'))
        dialog.get_by_role('button', name='Launch this setup', exact=True).click()
        page.wait_for_function('(seed)=>__game.getState().seed===seed && __game.getState().dailyDate==="2026-12-05"', arg=seed)
        # Reload keeps provenance; a dated link reopens the same setup on another day.
        page.goto(base, wait_until='networkidle')
        assert page.evaluate('__game.getState().dailyDate') == '2026-12-05'
        page.goto(base+'?'+urlparse(link).query, wait_until='networkidle')
        expect(dialog.get_by_text('Daily system · 5 December 2026 (UTC)', exact=True)).to_be_visible()
        snapshot = page.evaluate('JSON.stringify([__game.getState().seed,__game.getState().runId,__game.getState().dailyDate,__game.getState().sheet,__clock.t])')
        dialog.get_by_role('button', name='Launch this setup', exact=True).click()
        confirm = page.get_by_role('dialog', name='Start a new expedition?', exact=True)
        expect(confirm).to_be_visible()
        confirm.get_by_role('button', name='Keep current expedition', exact=True).click()
        assert page.evaluate('JSON.stringify([__game.getState().seed,__game.getState().runId,__game.getState().dailyDate,__game.getState().sheet,__clock.t])') == snapshot
        # A fresh evergreen request selects the next day (not the frozen preview).
        context.add_init_script("window.__dailyNow=Date.parse('2026-12-06T00:00:00.000Z')")
        page.goto(base+'?daily=1', wait_until='networkidle')
        expect(dialog.get_by_text('Daily system · 6 December 2026 (UTC)', exact=True)).to_be_visible()
        cases.append({'viewport':[width,height], 'clipboard':clipboard, 'rollover_frozen':True,'save_and_cancel_preserved':True})
        context.close()
    # Real title setup retains the selected mode and exports through the Journal.
    context = browser.new_context(viewport={'width':1440,'height':900})
    context.add_init_script(clock_script)
    context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.__copied=text}})")
    page = context.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base, wait_until='networkidle')
    page.get_by_role('button',name='Single expedition',exact=True).click()
    page.get_by_role('radio',name='Stargazer',exact=True).click()
    page.get_by_role('button',name='Daily system',exact=True).click()
    dialog = page.get_by_role('dialog',name='A shared expedition',exact=True)
    expect(dialog.get_by_text('System ',exact=False).filter(has_text='stargazer')).to_be_visible()
    dialog.get_by_role('button',name='Launch this setup',exact=True).click()
    page.wait_for_function('__game.getState().dailyDate==="2026-12-05"')
    assert page.evaluate('__game.getState().settings.difficulty') == 'stargazer'
    page.evaluate('''async()=>{const {ECHO}=await import('/src/game/echo.ts');__clock.t=8000;__clock.paused=true;__game.setState({phase:'play',screen:'codex',savedT:8000,storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4}})}''')
    page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click()
    page.get_by_role('button',name='Share and export',exact=True).click()
    page.get_by_role('button',name='Copy expedition link',exact=True).click()
    page.wait_for_function('!!window.__copied')
    assert 'daily=2026-12-05' in page.evaluate('window.__copied')
    assert 'mode=stargazer' in page.evaluate('window.__copied')
    page.keyboard.press('Escape')
    # Synthetic result state checks the real result share action, not campaign completion.
    page.evaluate("__copied=null;__game.setState({phase:'results',debriefSeen:true})")
    page.get_by_role('button',name='Share result',exact=True).click()
    page.wait_for_function('!!window.__copied')
    assert 'daily=2026-12-05' in page.evaluate('window.__copied')
    context.close(); browser.close()
assert not errors, errors
(out/'browser-results.json').write_text(json.dumps({'cases':cases,'title_settings_journal_and_result':True,'errors':errors},indent=2))
print('PASS Daily UTC rollover, frozen dated links, selected settings, clipboard fallbacks, mobile layout, saved date, replacement protection and Journal/result exports')
