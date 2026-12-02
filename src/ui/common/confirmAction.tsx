import { createRoot } from 'react-dom/client';
import { Modal } from './widgets';

/** A game dialog whose result can be awaited by title and debrief actions. */
export function confirmAction(title:string, message:string, confirmLabel:string) {
  return new Promise<boolean>(resolve=>{
    const host=document.createElement('div');document.body.appendChild(host);
    const root=createRoot(host);let settled=false;
    const finish=(accepted:boolean)=>{if(settled)return;settled=true;queueMicrotask(()=>{root.unmount();host.remove();resolve(accepted);});};
    root.render(<Modal label={title} onClose={()=>finish(false)}><h2>{title}</h2><p>{message}</p><div className="row"><button className="btn primary" onClick={()=>finish(false)}>Keep current expedition</button><button className="btn" onClick={()=>finish(true)}>{confirmLabel}</button></div></Modal>);
  });
}
