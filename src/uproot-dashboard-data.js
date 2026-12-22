export const UPROOT_LIMIT=6;
const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const number=value=>{if(value==null||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null};
const total=value=>Array.isArray(value)?value.reduce((sum,item)=>sum+Number(item||0),0):number(value);
export const uprootTemplates=templates=>templates.filter(t=>/arranquio.*soqueira/.test(norm(t.name)));
export function parseUproot(row,template,farmId){
  const fields=template?.input_fields||[];
  const sampledField=fields.find(f=>/soqueir.*amostrad/.test(norm(f.label)))||fields.find(f=>/amostrad/.test(norm(f.label)));
  const uprootedField=fields.find(f=>/soqueir.*arrancad/.test(norm(f.label)))||fields.find(f=>/arrancad/.test(norm(f.label)));
  if(!sampledField||!uprootedField)return null;
  const sampled=total(row.measurements?.[sampledField.key]),uprooted=total(row.measurements?.[uprootedField.key]);
  if(sampled==null||uprooted==null||!Number.isFinite(sampled+uprooted)||sampled<=0||uprooted>sampled)return null;
  return {...row,farm_id:farmId,sampled,analyzed:sampled-uprooted,uprooted,incidence:uprooted/sampled*100};
}
export function summarizeUproot(rows){const sampled=rows.reduce((n,r)=>n+r.sampled,0),uprooted=rows.reduce((n,r)=>n+r.uprooted,0);return {analyses:rows.length,sampled,analyzed:sampled-uprooted,uprooted,incidence:sampled?uprooted/sampled*100:null}}
export function groupUproot(rows,key,name){const groups=new Map();for(const row of rows){const id=key(row)||'none';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(row)}return [...groups].map(([id,items])=>({id,name:name(id)||'Sem identificação',...summarizeUproot(items)}))}
