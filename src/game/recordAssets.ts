/** Photographs live outside the small synchronous save. The journal stores IDs. */
function openAssets():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined') return reject(new Error('Photo storage is unavailable.'));
    const request=indexedDB.open('stranded-memories',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(new Error('Photo storage could not be opened.'));
  });
}
export async function savePhotoAsset(id:string,blob:Blob) {
  const db=await openAssets();
  try { await new Promise<void>((resolve,reject)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(blob,id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('Photo storage is full or unavailable. Download the photograph to keep it.'));tx.onabort=()=>reject(new Error('Photo was not stored.'));}); }
  finally { db.close(); }
}
export async function readPhotoAsset(id:string):Promise<Blob|null> {
  const db=await openAssets();
  try {return await new Promise((resolve,reject)=>{const request=db.transaction('photos').objectStore('photos').get(id);request.onsuccess=()=>resolve(request.result??null);request.onerror=()=>reject(request.error);});}
  finally { db.close(); }
}
export function downloadBlob(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export const escaped=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
