"""Check actual CanvasView offscreen/pause/resize behavior against Vite.

The isolated fixture integrates an observable experiment counter in draw(),
as real instrument activities do. Only a declared pure view may skip frames.
Real lesson completion/owner-clock tests remain in check_lesson_motion.py.
"""
from pathlib import Path
import json, re, sys
from playwright.sync_api import sync_playwright, expect

out=Path('work/canvas-lifecycle-fixture');out.mkdir(parents=True,exist_ok=True)
(out/'index.html').write_text('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Canvas lifecycle fixture</title></head><body><div id="fixture"></div><script type="module" src="./fixture.tsx"></script></body></html>')
(out/'fixture.tsx').write_text('''import React,{useState,useRef} from 'react';
import{createRoot}from'react-dom/client';
import{CanvasView}from'../../src/ui/common/CanvasView';
import{holdPresentation}from'../../src/game/presentationPause';
function Field({pure,hidden,width}:{pure:boolean;hidden:boolean;width:number}){
 const elapsed=useRef(0),draws=useRef(0);
 return <CanvasView aria-label={pure?'Pure scenic view':'Active experiment'} role="img" cullWhenOffscreen={pure}
 style={{position:'absolute',left:10,top:pure?160:60,width,height:70,transform:hidden?'translateX(10000px)':'none'}}
 draw={({ctx,w,h,dt,canvas})=>{elapsed.current+=dt;draws.current++;canvas.dataset.elapsed=String(elapsed.current);canvas.dataset.draws=String(draws.current);ctx.fillStyle='#142b3e';ctx.fillRect(0,0,w,h);}}/>;
}
function Fixture(){const[hidden,setHidden]=useState(false),[width,setWidth]=useState(120);const release=useRef<null|(()=>void)>(null);
 return <><button onClick={()=>setHidden(v=>!v)}>Toggle visibility</button><button onClick={()=>{release.current?.();release.current=holdPresentation();}}>Hold</button><button onClick={()=>{release.current?.();release.current=null;}}>Release</button><button onClick={()=>setWidth(180)}>Resize</button><Field pure={false} hidden={hidden} width={width}/><Field pure hidden={hidden} width={width}/></>;}
createRoot(document.getElementById('fixture')!).render(<Fixture/>);''')
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5173/'
errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':800,'height':500});page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base.rstrip('/')+'/work/canvas-lifecycle-fixture/',wait_until='networkidle')
 active=page.get_by_role('img',name='Active experiment',exact=True);pure=page.get_by_role('img',name='Pure scenic view',exact=True)
 expect(active).to_have_attribute('data-draws',re.compile(r'\d+'))
 page.get_by_role('button',name='Toggle visibility',exact=True).click();page.wait_for_timeout(150)
 before=float(active.get_attribute('data-elapsed'));scenic=int(pure.get_attribute('data-draws'))
 page.wait_for_timeout(450);advanced=float(active.get_attribute('data-elapsed'))
 assert advanced>before+.2,(before,advanced)
 assert int(pure.get_attribute('data-draws'))==scenic
 page.get_by_role('button',name='Hold',exact=True).click();page.wait_for_timeout(100)
 held=float(active.get_attribute('data-elapsed'));page.wait_for_timeout(250)
 assert float(active.get_attribute('data-elapsed'))==held
 page.get_by_role('button',name='Resize',exact=True).click();page.wait_for_timeout(150)
 assert active.evaluate('e=>e.width===Math.round(e.clientWidth*devicePixelRatio)')
 assert float(active.get_attribute('data-elapsed'))==held
 page.get_by_role('button',name='Release',exact=True).click();page.get_by_role('button',name='Toggle visibility',exact=True).click();page.wait_for_timeout(300)
 assert int(pure.get_attribute('data-draws'))>scenic
 assert float(active.get_attribute('data-elapsed'))>held+.15
 assert not errors,errors;b.close()
result={'offscreen_experiment_advances':True,'explicit_pure_view_culled':True,'explicit_hold_freezes':True,'paused_resize_mapping':True,'visible_resume':True,'errors':errors}
(out/'results.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
