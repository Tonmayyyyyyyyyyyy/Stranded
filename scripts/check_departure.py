"""Check the flown orbital departure through the launch planner and cruise."""

import shutil
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'
OUT = Path('/tmp/stranded-departure')
OUT.mkdir(exist_ok=True)

FIXTURE = """async difficulty => {
  __game.getState().newGame(316, { difficulty, survival:false, formulas:false, sound:false, campaignRun:true });
  const {currentWorld} = await import('/src/game/sim.ts');
  const {botPlay, PERFECT} = await import('/src/engine/solver.ts');
  const run = botPlay(currentWorld().system, PERFECT, 7);
  if (run.result?.outcome !== 'success') throw Error('Departure fixture needs a viable plan');
  __clock.t = run.departTime;
  __clock.paused = true;
  __game.setState({phase:'play', screen:'launch', savedT:run.departTime, sheet:run.primaries,
    identified:true, actsSeen:[1,2,3,4,5], storyQueue:[], echo:[]});
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), headless=True, args=['--no-sandbox'])
    for width, height, difficulty in [(390, 844, 'navigator'), (1440, 900, 'legend'), (844, 390, 'navigator')]:
        page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width != 1440)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL, wait_until='networkidle')
        page.evaluate(FIXTURE, difficulty)
        page.get_by_role('button', name='Now', exact=True).click()
        page.get_by_role('button', name='Launch now', exact=True).click()
        expect(page.get_by_label('Orbital departure fuel estimate')).to_be_visible()
        page.get_by_role('button', name='Begin manual ascent' if difficulty == 'legend' else 'Fly the ascent yourself').click()
        page.wait_for_function('Boolean(window.__ascent)')
        # Place the ship just before the real ascent-to-orbit confirmation.
        page.evaluate('''() => {
            const a = __ascent;
            const radius = a.params.R + a.params.orbitAlt;
            Object.assign(a.state.current, {r:radius, vr:0, vt:Math.sqrt(a.params.mu / radius), dv:a.baseline, t:360});
        }''')
        page.get_by_role('button', name='Ready to fly', exact=True).click()
        page.get_by_role('button', name='Departure burn →', exact=True).click()
        expect(page.get_by_role('region', name='Departure flight', exact=True)).to_be_visible()
        start = page.evaluate('__game.getState().pendingLaunch')
        assert start['plan'].get('flyby') is None
        assert start['departure']['cue']['dv'] > 1000
        assert start['departure']['craft']['elapsed'] >= 360
        page.get_by_role('button', name='Burn & flight data', exact=True).click()
        expect(page.get_by_role('progressbar', name='Departure burn progress')).to_be_visible()
        page.screenshot(path=str(OUT / f'parking-{width}.png'))
        if width != 1440:
            page.get_by_role('button', name='Coast to burn point', exact=True).click()
            coasted = page.evaluate('__game.getState().pendingLaunch.departure')
            assert abs(coasted['craft']['elapsed'] - coasted['cue']['at']) < .01
            assert coasted['craft']['spent'] == 0
            # Aim fixture before reload. The player controls the subsequent short burn.
            page.evaluate('''() => {
                const departure = __departure.current;
                __departure.current = {...departure, craft:{...departure.craft, heading:departure.cue.heading}};
            }''')
            page.reload(wait_until='networkidle')
            if page.get_by_role('button', name='Resume expedition', exact=True).count():
                page.get_by_role('button', name='Resume expedition', exact=True).click()
            expect(page.get_by_role('region', name='Departure flight', exact=True)).to_be_visible()
            expect(page.get_by_role('region', name='Primary flight instruments').get_by_text('Aim error', exact=True).locator('xpath=following-sibling::dd[1]')).to_have_text('0.0°')
        else:
            page.get_by_role('button', name='Back to paused flight', exact=True).click()
        if width == 390:
            page.get_by_role('button', name='Ready to fly', exact=True).click()
            page.get_by_role('slider', name='Throttle', exact=True).fill('18')
            page.wait_for_function('__game.getState().pendingLaunch.departure.craft.spent > 60')
            page.get_by_role('button', name='Cut', exact=True).click()
            page.get_by_role('button', name='Pause flight', exact=True).click()
            spent = page.evaluate('__game.getState().pendingLaunch.departure.craft.spent')
            assert spent > 60
            expect(page.get_by_role('button', name='Begin cruise')).to_have_count(0)
            page.get_by_role('button', name='Burn & flight data', exact=True).click()
            page.get_by_role('button', name='Recalculate burn cue', exact=True).click()
            assert page.evaluate('__game.getState().pendingLaunch.departure.cue.spentBefore') == spent
            page.get_by_role('button', name='Back to paused flight', exact=True).click()

        if width == 844:
            # Click the actual controls on animation frames for a precise burn under CI load.
            page.evaluate('''() => new Promise((resolve, reject) => {
                const button = text => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === text);
                const timeout = performance.now() + 15000;
                const cue = __departure.current.cue;
                function cutAtCue() {
                    if (performance.now() > timeout) { reject(new Error('Manual burn timed out')); return; }
                    if (__departure.current.craft.spent >= cue.dv - 12) {
                        button('Cut').click();
                        resolve();
                    } else requestAnimationFrame(cutAtCue);
                }
                button('Ready to fly').click();
                requestAnimationFrame(() => {
                    button('Full').click();
                    requestAnimationFrame(cutAtCue);
                });
            })''')
        else:
            page.get_by_role('button', name='Burn & flight data', exact=True).click()
            page.get_by_role('button', name='Let ECHO fly', exact=True).click()
            expect(page.get_by_text('ECHO flying the burn', exact=True)).to_be_visible()
            page.get_by_role('button', name='Burn & flight data', exact=True).click()
            expect(page.get_by_role('button', name='Take over', exact=True)).to_be_visible()
            page.get_by_role('button', name='Back to paused flight', exact=True).click()
            page.get_by_role('button', name='Resume flight', exact=True).click()
        expect(page.locator('.flight-status')).to_contain_text('Escape confirmed', timeout=20000)
        page.get_by_role('button', name='Burn & flight data', exact=True).click()
        begin = page.get_by_role('button', name='Begin cruise', exact=True)
        expect(begin).to_be_enabled(timeout=20000)
        begin.click()
        page.wait_for_function("__game.getState().phase === 'flight'")
        outcome = page.evaluate('__game.getState().outcome')
        report, expected = outcome['departure'], start['plan']
        assert outcome['result']['outcome'] == 'success', {
            'outcome': outcome['result']['outcome'], 'fuel_left': outcome['result']['fuelLeft'], 'report': report,
        }
        assert report['echoed'] == (width != 844) and report['flownDv'] >= 1000
        assert abs(outcome['result']['departCost'] - report['ascentDv'] - report['flownDv']) < .001
        assert report['at'] > expected['departTime']
        assert outcome['cruise']['departedAt'] == report['at']
        assert abs(report['at'] + outcome['cruise']['elapsed'] - expected['departTime'] - expected['tof']) < .01
        assert page.evaluate("__game.getState().piloting.assisted.length") == 0
        if width == 390:
            page.get_by_role('button', name='Skip', exact=True).click()
            page.get_by_role('button', name='Choose arrival approach →', exact=True).click()
            scan = page.get_by_role('button', name='Scan sites for direct entry', exact=True)
            expect(scan).to_be_enabled()
            scan.click()
            page.get_by_role('button', name='Commit to direct entry', exact=True).click()
            page.get_by_role('button', name='Skip', exact=True).click()
            expect(page.get_by_role('region', name='Departure burn review')).to_be_visible()
        assert not errors, errors
        print(f'{width}×{height}, {difficulty}: orbital burn, elapsed time, fuel and cruise checked', flush=True)
        page.close()
    browser.close()
