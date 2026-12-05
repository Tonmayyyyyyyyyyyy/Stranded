"""Render the social preview from the actual camp and bundled brand fonts.

Run against an unchanged Vite development server:
    python scripts/capture_social_preview.py http://127.0.0.1:5173/
Requires the same Python Playwright/system Chromium used by browser checks.
Uses a disposable context; never reads or changes a player's expedition.
"""
import base64
import json
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
out = root / 'work/social-preview'
out.mkdir(parents=True, exist_ok=True)
url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1200, 'height': 720}, device_scale_factor=1, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url, wait_until='networkidle')
    page.wait_for_function('!!window.__game && !!window.__clock')
    scene = page.evaluate('''async () => {
      const {currentWorld}=await import('/src/game/sim.ts');
      const {starAltitude}=await import('/src/engine/sky.ts');
      const {ECHO}=await import('/src/game/echo.ts');
      __game.getState().newGame(316,{difficulty:'cadet',sound:false,survival:false,formulas:true,freeRoam:true},1);
      const sys=currentWorld().system;
      let at=null;
      for(let t=0;t<sys.home.siderealDay*3;t+=30){
        const alt=starAltitude(sys,t,sys.site);
        if(alt<-.5*Math.PI/180 && alt>-1.5*Math.PI/180 && starAltitude(sys,t+30,sys.site)<alt){at=t;break;}
      }
      if(at===null)throw Error('No dusk epoch found');
      __clock.t=at;__clock.paused=true;__clock.emit();
      const s=__game.getState();
      __game.setState({phase:'play',screen:'hub',storyQueue:[],echo:[],seenEcho:Object.values(ECHO).map(e=>e.id),actsSeen:[1,2,3,4,5],crewWelcome:{offered:true,completed:true,cursor:4},accessibility:{...s.accessibility,quality:'low',reducedMotion:true,reducedFlicker:true}});
      return {seed:316,chapter:1,at,sunAltitudeDegrees:starAltitude(sys,at,sys.site)*180/Math.PI};
    }''')
    page.wait_for_timeout(1800)
    result = page.evaluate('''async () => {
      const {capturePhotoScene}=await import('/src/game/photoScenes.ts');
      await document.fonts.load('700 76px "Space Grotesk"');
      await document.fonts.load('500 30px Inter');
      await document.fonts.ready;
      const frame=capturePhotoScene();if(!frame)throw Error('Camp photograph unavailable');
      const c=document.createElement('canvas');c.width=1200;c.height=630;
      const g=c.getContext('2d');
      const source=frame.canvas;
      const k=Math.max(1200/source.width,630/source.height);
      g.drawImage(source,(1200-source.width*k)/2,(630-source.height*k)/2,source.width*k,source.height*k);
      // Typography on the original game render; no new scenery or sky objects.
      let shade=g.createLinearGradient(0,0,0,280);shade.addColorStop(0,'rgba(5,7,15,.86)');shade.addColorStop(1,'rgba(5,7,15,0)');g.fillStyle=shade;g.fillRect(0,0,1200,280);
      shade=g.createLinearGradient(0,520,0,630);shade.addColorStop(0,'rgba(5,7,15,0)');shade.addColorStop(1,'rgba(5,7,15,.9)');g.fillStyle=shade;g.fillRect(0,520,1200,110);
      g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle='#eef5fc';g.font='700 76px "Space Grotesk"';g.letterSpacing='13px';g.fillText('STRANDED',606,100);g.letterSpacing='0px';
      g.font='500 30px Inter';g.fillStyle='#e8eefc';g.fillText('Measure an unknown star system.',600,152);g.fillStyle='#99d7fb';g.fillText('Fly home.',600,192);
      g.font='500 22px Inter';g.fillStyle='#e8eefc';g.textAlign='left';g.fillText('stranded-astro.games',48,590);
      g.textAlign='right';g.font='500 19px Inter';g.fillStyle='#d3e0eb';g.fillText('Free in your browser · No sign-in',1152,590);
      return {uri:c.toDataURL('image/png'),source:frame.source,sourceSize:[source.width,source.height],location:frame.location};
    }''')
    (root/'public/og.png').write_bytes(base64.b64decode(result.pop('uri').split(',')[1]))
    page.screenshot(path=str(out/'source-game-view.png'))
    assert not errors, errors
    (out/'capture.json').write_text(json.dumps({**scene,**result,'errors':errors},indent=2))
    print(json.dumps({**scene,**result,'errors':errors}))
    browser.close()
