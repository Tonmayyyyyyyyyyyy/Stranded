import { createRoot } from 'react-dom/client';
import { Modal } from './widgets';
import { holdPresentation } from '../../game/presentationPause';

let active = false;
let serial = 0;
interface ConfirmOptions { cancelLabel?: string; destructive?: boolean; signal?: AbortSignal }

/** A game dialog whose result can be awaited by title and debrief actions. */
export function confirmAction(title:string, message:string, confirmLabel:string, options:ConfirmOptions = {}) {
  if(active || options.signal?.aborted)return Promise.resolve(false);
  active = true;
  const release = holdPresentation();
  return new Promise<boolean>(resolve=>{
    const host=document.createElement('div');document.body.appendChild(host);
    const root=createRoot(host);let settled=false;
    const messageId=`confirmation-message-${++serial}`;
    const abort=()=>finish(false);
    const finish=(accepted:boolean)=>{
      if(settled)return;settled=true;
      options.signal?.removeEventListener('abort',abort);
      queueMicrotask(()=>{root.unmount();host.remove();release();active=false;resolve(accepted);});
    };
    options.signal?.addEventListener('abort',abort,{once:true});
    root.render(<Modal label={title} descriptionId={messageId} className="confirmation-modal" onClose={()=>finish(false)}><h2>{title}</h2><p id={messageId}>{message}</p><div className="row"><button className="btn primary" onClick={()=>finish(false)}>{options.cancelLabel??'Keep current expedition'}</button><button className={`btn${options.destructive?' danger':''}`} onClick={()=>finish(true)}>{confirmLabel}</button></div></Modal>);
  });
}
