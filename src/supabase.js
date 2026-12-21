const cfg=window.APP_CONFIG||{};
const valid=cfg.supabaseUrl?.startsWith('https://')&&!cfg.supabaseUrl.includes('SEU-PROJETO')&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.includes('SUA_CHAVE');
export const configured=Boolean(valid);
const root=cfg.supabaseUrl?.replace(/\/$/,'');
let session=JSON.parse(localStorage.getItem('cq-session')||'null');
export function currentSession(){return session}
export function logout(){session=null;localStorage.removeItem('cq-session')}
async function request(path,opts={}){if(!configured)throw new Error('Configure config.js antes de usar.');const headers={'apikey':cfg.supabaseAnonKey,'Content-Type':'application/json',...opts.headers};if(session?.access_token)headers.Authorization=`Bearer ${session.access_token}`;const r=await fetch(`${root}${path}`,{...opts,headers});const body=await r.text();let data;try{data=body?JSON.parse(body):null}catch{data=body}if(!r.ok)throw new Error(data?.message||data?.error_description||data?.error||`Erro HTTP ${r.status}`);return data}
export async function login(email,password){session=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});localStorage.setItem('cq-session',JSON.stringify(session));return session}
export async function ensureSession(){if(!session)return null;if(session.expires_at&&session.expires_at*1000>Date.now()+60000)return session;if(!navigator.onLine)return session;try{session=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});localStorage.setItem('cq-session',JSON.stringify(session));return session}catch{logout();return null}}
export async function select(table,query=''){await ensureSession();return request(`/rest/v1/${table}?${query}`,{headers:{Accept:'application/json'}})}
export async function selectAll(table,query='select=*'){const out=[];for(let start=0;;start+=1000){await ensureSession();const page=await request(`/rest/v1/${table}?${query}`,{headers:{Accept:'application/json',Range:`${start}-${start+999}`}});out.push(...page);if(page.length<1000)return out}}
export async function insert(table,row){await ensureSession();return request(`/rest/v1/${table}`,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)})}
export async function upsert(table,row,conflict){await ensureSession();return request(`/rest/v1/${table}?on_conflict=${encodeURIComponent(conflict)}`,{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(row)})}
export async function update(table,id,row){await ensureSession();return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(row)})}
export async function invokeFunction(name,payload){await ensureSession();const [fn,query]=name.split('?');return request(`/functions/v1/${encodeURIComponent(fn)}${query?'?'+query:''}`,{method:'POST',body:JSON.stringify(payload)})}
export async function rpc(name,payload){await ensureSession();return request(`/rest/v1/rpc/${encodeURIComponent(name)}`,{method:'POST',body:JSON.stringify(payload)})}
