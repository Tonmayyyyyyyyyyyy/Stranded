"""Result sharing: clipboard paths, setup-only payload and recipient guards.

Uses disposable engineering result states, not earned campaign completions.
Run against Vite: python scripts/check_result_sharing.py [URL]
"""
import json
from pathlib import Path
import sys
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'
out = Path('work/result-sharing'); out.mkdir(parents=True, exist_ok=True)
rows = []; errors = []
fixture = '''async ({chapter,assisted,restricted}) => {
 const {ECHO}=await import('/src/game/echo.ts');
 __game.getState().newGame(316,{difficulty:restricted?'astronomer':'cadet',sound:false,survival:restricted,formulas:true,challenges:restricted?['stopwatch']:[]},chapter);
 const s=__game.getState();__clock.t=8000;__clock.paused=true;__clock.emit();
 __game.setState({phase:'results',debriefSeen:true,storyPreference:'logs',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4},navigatorName:'PRIVATE_NAME_SENTINEL',sheet:{g:{value:123.456789,sigma:.5}},readings:[{id:'PRIVATE_READING',at:123,key:'g',value:123.456789,kept:true,note:'PRIVATE_DISCOVERY_SENTINEL'}],accessUsed:['pendulum-auto-count'],piloting:{...s.piloting,assisted:assisted?['ascent']:[]}});
}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    cases=[('copied',1440,900,1,False),('denied',390,844,1,False),('denied',320,568,1,False),('absent',1024,768,1,False),('throw',844,390,1,False),('copied',390,844,7,True)]
    for clipboard,w,h,chapter,assisted in cases:
        c=b.new_context(viewport={'width':w,'height':h});page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script('''(() => { const mode = '''+json.dumps(clipboard)+''';
          window.__sharedText=null;window.__nativePrompts=0;window.prompt=()=>{window.__nativePrompts++;throw Error('Native prompt must not be used')};
          Object.defineProperty(navigator,'clipboard',{configurable:true,value:mode==='absent'?undefined:{writeText:text=>{if(mode==='throw')throw Error('Blocked synchronously');if(mode==='denied')return Promise.reject(new Error('Clipboard denied'));window.__sharedText=text;return Promise.resolve();}}});
        })();''')
        restricted=not(clipboard=='copied' and chapter==1)
        page.goto(url,wait_until='networkidle');page.wait_for_function('!!window.__game');page.evaluate(fixture,{'chapter':chapter,'assisted':assisted,'restricted':restricted})
        button=page.get_by_role('button',name='Share assisted journey' if assisted else 'Share result',exact=True)
        expect(button).to_be_visible()
        before=page.evaluate('JSON.stringify([__game.getState().sheet,__game.getState().readings,__clock.t])')
        button.click()
        if clipboard=='copied':
            expect(page.get_by_role('button',name='Copied!',exact=True)).to_be_visible();text=page.evaluate('window.__sharedText')
            assert not page.get_by_role('dialog',name='Share your result',exact=True).count()
        else:
            dialog=page.get_by_role('dialog',name='Share your result',exact=True);expect(dialog).to_be_visible()
            field=dialog.get_by_role('textbox',name='Result share text',exact=True);text=field.input_value()
            expect(field).to_have_attribute('readonly','')
            dialog.get_by_role('button',name='Select text',exact=True).click()
            assert field.evaluate('e=>e.selectionStart===0&&e.selectionEnd===e.value.length')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            page.screenshot(path=str(out/f'fallback-{w}-{clipboard}.png'))
            page.keyboard.press('Escape');expect(dialog).not_to_be_visible();expect(button).to_be_focused()
            # A repeat after a denial is still recoverable.
            button.click();expect(dialog).to_be_visible();expect(field).to_have_value(text)
            dialog.get_by_role('button',name='Done',exact=True).click();expect(dialog).not_to_be_visible()
        assert before==page.evaluate('JSON.stringify([__game.getState().sheet,__game.getState().readings,__clock.t])')
        assert page.evaluate('window.__nativePrompts')==0
        assert 'Try this expedition:\nhttps://stranded-astro.games/?seed=' in text
        link=text.splitlines()[-1];payload=parse_qs(urlparse(link).query)
        assert set(payload)<=set(['seed','ch','mode','rules','score','survival','challenges','assisted','methods'])
        assert set(['seed','ch','mode','rules','score'])<=set(payload)
        assert not any(x in text for x in ['PRIVATE_NAME_SENTINEL','PRIVATE_READING','PRIVATE_DISCOVERY_SENTINEL','123.456789'])
        parsed=page.evaluate('async search=>(await import("/src/game/shareExpedition.ts")).readExpeditionLink(search)','?'+urlparse(link).query)
        identity=page.evaluate('async()=>(await import("/src/game/expeditionRecord.ts")).identityOf(__game.getState())')
        assert parsed=={'identity':identity,'compatible':True},(parsed,identity)
        if assisted:assert 'assisted journey · unscored' in text
        # Fresh recipients see the existing preview and chapter restrictions.
        recipient=b.new_context(viewport={'width':w,'height':h});receiver=recipient.new_page();receiver.on('pageerror',lambda e:errors.append(str(e)))
        receiver.goto(url+'?'+urlparse(link).query,wait_until='networkidle')
        launch=receiver.get_by_role('button',name='Launch this setup',exact=True);expect(launch).to_be_visible()
        if chapter>1:
            expect(launch).to_be_disabled()
        elif restricted:
            # Modifiers are also gated for a fresh recipient.
            expect(launch).to_be_disabled();expect(receiver.get_by_text('Unlock Astronomer modifiers before launching this setup.',exact=True)).to_be_visible()
        else:
            expect(launch).to_be_enabled();launch.click();receiver.wait_for_function('__game.getState().phase!=="title"')
            assert receiver.evaluate('__game.getState().seed')==316
            assert receiver.evaluate('__game.getState().settings.difficulty')=='cadet'
        recipient.close()
        rows.append({'clipboard':clipboard,'viewport':[w,h],'chapter':chapter,'assisted':assisted,'setup_round_trip':True,'answers_excluded':True,'recipient_guards_preserved':True})
        c.close()
    b.close()
assert not errors,errors
(out/'results.json').write_text(json.dumps({'cases':rows,'errors':errors},indent=2))
print('PASS',len(rows),'result-share cases: clipboard success/denial/absence/throw, exact selectable fallback, privacy, round-trip and recipient guards')
