"""Exercise production startup and setup sharing with disposable browser profiles.

Requires the normal Vite server plus a server serving dist (build first).
No player profile or public service is used. Deferred requests model a slow
connection; synthetic game states check UI integration, not earned completions.
"""
import asyncio
import json
from pathlib import Path
import sys
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright, expect

dev = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
production = sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:4186/'
out = Path('work/boot-sharing'); out.mkdir(parents=True, exist_ok=True)
errors = []; results = []

async def no_overflow(page, selector):
    assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert await page.locator(selector).evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        for w,h in [(1440,900),(390,844),(320,568),(1024,768),(844,390)]:
            context = await browser.new_context(viewport={'width':w,'height':h},service_workers='block',reduced_motion='reduce')
            # Make the 12-second help threshold fast, without changing application code.
            await context.add_init_script("const realTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms===12000?150:ms,...args)")
            page = await context.new_page(); page.on('pageerror',lambda e:errors.append(str(e)))
            gate = asyncio.Event()
            async def hold(route):
                await gate.wait(); await route.continue_()
            await page.route('**/assets/**',hold)
            await page.route('**/fonts/**',hold)
            await page.goto(production+'?daily=1',wait_until='commit')
            await expect(page.get_by_role('heading',name='STRANDED',exact=True)).to_be_visible()
            await expect(page.locator('#boot-status')).to_have_text('Loading Stranded…')
            await expect(page.locator('#boot-help')).to_contain_text('longer than usual')
            assert not await page.locator('#boot-status').get_by_role('progressbar').count()
            await no_overflow(page,'#boot-screen')
            retry_box = await page.locator('#boot-retry').bounding_box()
            assert retry_box['y']>=0 and retry_box['y']+retry_box['height']<=h, retry_box
            await page.screenshot(path=str(out/f'loading-{w}.png'))
            gate.set()
            await expect(page.locator('#boot-screen')).to_have_count(0,timeout=30000)
            await expect(page.locator('#boot-style')).to_have_count(0)
            await expect(page.get_by_role('dialog',name='A shared expedition',exact=True)).to_be_visible()
            results.append({'startup_viewport':[w,h],'visible_before_game_css_and_fonts':True,'slow_hint_and_ready_cleanup':True})
            await context.close()
        for asset in ['index-*.js','main-*.js','main-*.css']:
            context = await browser.new_context(service_workers='block')
            await context.add_init_script("localStorage.setItem('boot-sentinel','saved-progress');window.__nativePrompts=0;window.prompt=()=>window.__nativePrompts++")
            page = await context.new_page()
            await page.route('**/assets/'+asset,lambda route:route.abort())
            target = production+'?seed=316&ch=1&mode=cadet&rules=12&score=3#keep'
            await page.goto(target,wait_until='domcontentloaded')
            await expect(page.locator('#boot-status')).to_have_text('Unable to load Stranded.')
            async with page.expect_navigation(wait_until='domcontentloaded'):
                await page.get_by_role('button',name='Retry loading',exact=True).click()
            assert page.url == target
            assert await page.evaluate("localStorage.getItem('boot-sentinel')") == 'saved-progress'
            assert await page.evaluate('window.__nativePrompts') == 0
            results.append({'failed_asset':asset,'clear_error_and_safe_retry':True})
            await context.close()
        context = await browser.new_context(java_script_enabled=False,viewport={'width':320,'height':568})
        page = await context.new_page(); await page.goto(production)
        # Playwright's text engine skips <noscript>; address its rendered paragraph.
        await expect(page.locator('noscript p')).to_be_visible()
        await expect(page.locator('noscript p')).to_contain_text('Stranded needs JavaScript to run.')
        await expect(page.locator('#boot-status')).not_to_be_visible()
        await no_overflow(page,'#boot-screen'); await context.close()
        # Create a disposable save, then restore it through the real production boot path.
        context = await browser.new_context(); page = await context.new_page()
        await page.goto(dev,wait_until='networkidle')
        await page.evaluate("__game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true},1);__clock.t=4567;__clock.paused=true;__game.setState({phase:'play',savedT:4567,sheet:{g:{value:9.8765,sigma:.2}}})")
        saved = await page.evaluate("localStorage.getItem('stranded-save-v1')")
        await context.close()
        context = await browser.new_context(service_workers='block')
        await context.add_init_script('localStorage.setItem("stranded-save-v1",'+json.dumps(saved)+');window.__bootStatuses=[];window.addEventListener("stranded-boot-status",e=>__bootStatuses.push(e.detail))')
        page = await context.new_page(); page.on('pageerror',lambda e:errors.append(str(e)))
        gate = asyncio.Event()
        async def hold_worker(route):
            await gate.wait(); await route.continue_()
        await page.route('**/assets/world.worker-*.js',hold_worker)
        await page.goto(production,wait_until='domcontentloaded')
        await expect(page.locator('#boot-status')).to_have_text('Restoring your expedition…')
        await page.screenshot(path=str(out/'restoring.png'))
        gate.set(); await expect(page.locator('#boot-screen')).to_have_count(0,timeout=30000)
        restored = await page.evaluate("JSON.parse(localStorage.getItem('stranded-save-v1')).state")
        assert restored['seed']==316 and restored['sheet']['g']['value']==9.8765
        assert 'Restoring your expedition…' in await page.evaluate('window.__bootStatuses')
        await context.close(); results.append({'restore_status_and_preserved_save':True})
        for w,h,daily,clipboard in [(1440,900,False,'ok'),(390,844,True,'reject'),(320,568,True,'missing')]:
            context = await browser.new_context(viewport={'width':w,'height':h})
            await context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:"+('undefined' if clipboard=='missing' else "{writeText:async text=>{"+("throw Error('blocked')" if clipboard=='reject' else "window.__link=text")+"}}")+"})")
            page = await context.new_page(); page.on('pageerror',lambda e:errors.append(str(e)))
            await page.goto(dev,wait_until='networkidle')
            await page.evaluate('''async daily=>{const {ECHO}=await import('/src/game/echo.ts');const {dailyIdentity}=await import('/src/game/shareExpedition.ts');const i=dailyIdentity(new Date('2026-12-05T12:00:00Z'));__game.getState().newGame(daily?i.seed:316,{difficulty:'cadet',sound:false,survival:false,formulas:true},1);__clock.t=8000;__clock.paused=true;__game.setState({dailyDate:daily?i.dailyDate:undefined,phase:'play',screen:'hub',savedT:8000,storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4},sheet:{g:{value:123.456789,sigma:.5}}})}''',daily)
            resume = page.get_by_role('button',name='Resume expedition',exact=True)
            if await resume.count():
                await resume.click()
            snapshot = await page.evaluate('JSON.stringify([__game.getState().seed,__game.getState().dailyDate,__game.getState().sheet,__clock.t])')
            await page.get_by_role('button',name='Menu',exact=True).click()
            button = page.get_by_role('button',name='Share expedition',exact=True)
            await button.click(); dialog = page.get_by_role('dialog',name='Share expedition setup',exact=True)
            await expect(dialog).to_be_visible()
            field = dialog.get_by_role('textbox',name='Expedition setup link',exact=True)
            link = await field.input_value(); payload = parse_qs(urlparse(link).query)
            assert link.startswith('https://stranded-astro.games/?seed=')
            assert '123.456789' not in link
            assert (payload.get('daily')==['2026-12-05']) if daily else 'daily' not in payload
            await dialog.get_by_role('button',name='Copy link',exact=True).click()
            if clipboard=='ok':
                assert await page.evaluate('window.__link')==link
                await expect(dialog.locator('p[role="status"]')).to_contain_text('copied')
            else:
                await expect(dialog.locator('p[role="status"]')).to_contain_text('Select the link')
            await dialog.get_by_role('button',name='Select link',exact=True).click()
            assert await field.evaluate('(el)=>el.selectionEnd-el.selectionStart')==len(link)
            await no_overflow(page,'[aria-label="Share expedition setup"]')
            await page.screenshot(path=str(out/f'sharing-{w}.png'))
            await page.keyboard.press('Escape'); await expect(button).to_be_focused()
            assert await page.evaluate('JSON.stringify([__game.getState().seed,__game.getState().dailyDate,__game.getState().sheet,__clock.t])')==snapshot
            # Exercise the Journal's immediate-copy fallback through its actual UI.
            if clipboard!='ok':
                await page.get_by_role('button',name='Open Navigator’s Journal',exact=True).click()
                await page.get_by_role('button',name='Share and export',exact=True).click()
                await page.get_by_role('button',name='Copy expedition link',exact=True).click()
                await expect(dialog).to_be_visible(); await expect(field).to_have_value(link)
            results.append({'sharing_viewport':[w,h],'daily':daily,'clipboard':clipboard,'menu_journal_and_save_protection':True})
            await context.close()
        await browser.close()
    assert not errors, errors
    (out/'browser-results.json').write_text(json.dumps({'checks':results,'errors':errors,'javascript_disabled_message':True},indent=2))
    print('PASS production loading, slow and failed files, restore, safe retry, no JavaScript, responsive layouts, menu sharing and Journal copy fallbacks')

asyncio.run(main())
