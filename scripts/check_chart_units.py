"""Browser regression for physical chart input units; explicit engineering fixture."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import math

out = Path('work/full-campaign-round-02')
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1000, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:5173/', wait_until='networkidle')
    page.evaluate('''async () => {
      const react = await import('/node_modules/.vite/deps/react.js');
      const React = react.default ?? react;
      const dom = await import('/node_modules/.vite/deps/react-dom_client.js');
      const createRoot = dom.createRoot ?? dom.default.createRoot;
      const {Chart} = await import('/src/ui/common/Chart.tsx');
      const host = document.createElement('div');
      host.style.cssText='position:fixed;inset:0;z-index:999999;background:#101827;padding:20px;overflow:auto';
      document.body.append(host);
      const slog=h=>Math.sign(h)*Math.log10(1+Math.abs(h));
      const hours=x=>Math.sign(x)*(10**Math.abs(x)-1);
      window.chartTest = {slog, selected:null, cursor:null};
      function Fixture() {
        const [cursor,setCursor]=React.useState(slog(-400));
        return React.createElement(Chart,{
          series:[{pts:[-720,-600,-400,0,100,200].map(h=>({x:slog(h),y:4})),color:'#fff',kind:'dots'}],
          xLabel:'Hours from closest approach', yLabel:'Speed',
          xFmt:x=>hours(x).toFixed(0),
          xInput:{toDisplay:hours,fromDisplay:slog},
          onBand:b=>window.chartTest.selected=b, brushMode:'band',
          cursor,onCursor:x=>{setCursor(x);window.chartTest.cursor=x}
        });
      }
      window.chartTest.root=createRoot(host);
      window.chartTest.root.render(React.createElement(Fixture));
      window.chartTest.identity=()=>window.chartTest.root.render(React.createElement(Chart,{
        series:[{pts:[{x:10,y:1},{x:20,y:2}],color:'#fff',kind:'dots'}],
        xLabel:'Day',yLabel:'Angle',onBand:b=>window.chartTest.selected=b,brushMode:'band'
      }));
    }''')
    page.get_by_text('Data & keyboard controls', exact=True).click()
    start = page.get_by_role('spinbutton', name='Chart range start', exact=True)
    end = page.get_by_role('spinbutton', name='Chart range end', exact=True)
    start.fill('-720'); end.fill('-400')
    expect(page.locator('.accessible-chart [role=status]')).to_have_text('3 plotted points in this range.')
    page.get_by_role('button', name='Select range', exact=True).click()
    selected = page.evaluate('window.chartTest.selected')
    assert all(abs(a-b)<1e-12 for a,b in zip(selected,[-math.log10(721),-math.log10(401)])), selected
    page.screenshot(path=str(out/'chart-hour-inputs.png'))
    cursor=page.get_by_role('spinbutton',name='Chart cursor Hours from closest approach',exact=True)
    cursor.fill('100')
    assert abs(page.evaluate('window.chartTest.cursor')-math.log10(101))<1e-12
    start.fill('100');end.fill('200')
    expect(page.locator('.accessible-chart [role=status]')).to_have_text('2 plotted points in this range.')
    start.fill('300');end.fill('400')
    expect(page.locator('.accessible-chart [role=status]')).to_have_text('This range contains no plotted points.')
    start.fill('500')
    expect(page.get_by_role('button',name='Select range',exact=True)).to_be_disabled()
    expect(page.locator('.accessible-chart [role=status]')).to_have_text('Enter a finite range with the end after the start.')
    page.get_by_role('button',name='Reset range',exact=True).click()
    assert page.evaluate('window.chartTest.selected') is None
    page.evaluate('window.chartTest.identity()')
    page.get_by_text('Data & keyboard controls', exact=True).click()
    start.fill('10');end.fill('20')
    expect(page.locator('.accessible-chart [role=status]')).to_have_text('2 plotted points in this range.')
    page.get_by_role('button',name='Select range',exact=True).click()
    assert page.evaluate('window.chartTest.selected')==[10,20]
    assert not errors, errors
    print('PASS: negative/positive physical hours, cursor conversion, empty/reversed ranges, reset, identity chart; no browser errors')
    browser.close()
