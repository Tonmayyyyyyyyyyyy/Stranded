"""UI-only regression for the independent playtest's instrument obstruction.

No development state, injected progress, hidden answers or source imports.
Run against a production server with its /Stranded/ route as argv[1].
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'
out = Path('work/internal-playtest-round-01/repair-verification')
out.mkdir(parents=True, exist_ok=True)


def separate(a, b):
    return a['x'] + a['width'] <= b['x'] + 1 or b['x'] + b['width'] <= a['x'] + 1 or a['y'] + a['height'] <= b['y'] + 1 or b['y'] + b['height'] <= a['y'] + 1


def visible_box(locator):
    # Scrolled content can have a DOM box outside its clipped panel. Check
    # pixels that are actually visible, rather than treating that as overlap.
    return locator.evaluate('''el=>{
      const r=el.getBoundingClientRect(); let l=r.left,t=r.top,b=r.bottom,h=r.right;
      for(let a=el.parentElement;a;a=a.parentElement){
        const s=getComputedStyle(a),q=a.getBoundingClientRect();
        if(/auto|scroll|hidden|clip/.test(s.overflowX)){l=Math.max(l,q.left);h=Math.min(h,q.right)}
        if(/auto|scroll|hidden|clip/.test(s.overflowY)){t=Math.max(t,q.top);b=Math.min(b,q.bottom)}
      }
      return {x:l,y:t,width:Math.max(0,h-l),height:Math.max(0,b-t)};
    }''')


metrics = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for width, height in [(320,568), (390,844), (844,390), (820,1180), (1180,820), (1440,900)]:
        context = browser.new_context(viewport={'width':width, 'height':height}, has_touch=True, device_scale_factor=2)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='networkidle')
        page.get_by_role('button', name='Flight School', exact=False).click()
        page.get_by_role('button', name='Open · Use the micrometer', exact=True).click()
        page.get_by_role('button', name='Got it', exact=True).click(timeout=60000)
        guide = page.get_by_role('region', name='Flight School guide', exact=True)
        guide.get_by_role('button', name='Next', exact=True).click()
        page.get_by_role('button', name='🔭 Sky', exact=True).click()
        page.get_by_role('button', name='Micrometer', exact=True).click()
        page.get_by_role('button', name='Point at the blue planet', exact=True).click()
        image = page.get_by_role('img', name='Micrometer.', exact=False)
        controls = page.get_by_role('group', name='Micrometer wire controls', exact=True)
        controls.scroll_into_view_if_needed()
        page.screenshot(path=str(out / f'micrometer-expanded-{width}x{height}.png'))
        assert separate(image.bounding_box(), visible_box(controls))
        assert separate(image.bounding_box(), guide.bounding_box())
        assert guide.locator('.tut-scroll-content').bounding_box()['height'] >= 20
        # A minimized guide must actually give back space, retain instructions,
        # and hide its repeated progress/context rather than just its prose.
        before = guide.bounding_box()['height']
        minimize = guide.get_by_role('button', name='Minimise', exact=True)
        if minimize.count(): minimize.click()
        after = guide.bounding_box()['height']
        assert after <= before
        expect(guide.locator('.tut-instruction').first).to_be_visible()
        expect(guide.get_by_label('Practice goals recorded', exact=True)).to_be_hidden()
        # Reframe after the image gains space; the fine controls remain usable.
        page.get_by_role('button', name='Point at the blue planet', exact=True).click()
        page.get_by_role('button', name='Wire B', exact=True).click()
        old = float(page.get_by_label('Wire B position', exact=True).inner_text())
        page.get_by_role('button', name='Move selected wire right', exact=True).click()
        page.wait_for_timeout(160)
        new = float(page.get_by_label('Wire B position', exact=True).inner_text())
        assert abs(new - old - .1) < .002
        page.screenshot(path=str(out / f'micrometer-minimized-{width}x{height}.png'))
        box = image.bounding_box()
        assert box['height'] >= 70 and box['width'] >= 120, box
        assert separate(box, visible_box(controls)) and separate(box, guide.bounding_box())
        assert page.locator('body').evaluate('el=>el.scrollWidth<=innerWidth')
        assert not errors, errors
        metrics.append({'viewport':[width,height], 'image':box, 'guide_before':before, 'guide_after':after, 'fine_wire_delta':new-old, 'errors':errors})
        print(f'{width}×{height}: unobscured image, docked controls, compact guide and actual fine adjustment passed', flush=True)
        context.close()
    browser.close()
(out/'metrics.json').write_text(json.dumps(metrics, indent=2))
