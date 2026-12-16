const DB='coleta-qualidade-v1';
function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('queue',{keyPath:'id'});d.createObjectStore('cache',{keyPath:'key'})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function tx(store,mode,run){const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(store,mode);const s=t.objectStore(store);let result;const q=run(s);q.onsuccess=()=>result=q.result;t.oncomplete=()=>{d.close();resolve(result)};t.onerror=()=>{d.close();reject(t.error)}})}
export const queuePut=v=>tx('queue','readwrite',s=>s.put(v));
export const queueAll=()=>tx('queue','readonly',s=>s.getAll());
export const queueDelete=id=>tx('queue','readwrite',s=>s.delete(id));
export const cachePut=(key,value)=>tx('cache','readwrite',s=>s.put({key,value}));
export const cacheGet=async key=>(await tx('cache','readonly',s=>s.get(key)))?.value;
