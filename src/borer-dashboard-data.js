export const BORER_LIMIT=3;
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const number=value=>{if(value==null||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null};
const total=value=>Array.isArray(value)?value.reduce((sum,item)=>{const n=number(item);return n==null?NaN:sum+n},0):number(value);
export function borerTemplates(templates){return templates.filter(t=>/broca/.test(normalize(t.name))&&!/muda/.test(normalize(t.name))&&(/infestacao final|broca do colmo/.test(normalize(t.name))||/safra/.test(normalize(t.group_name))))}
const key=(template,pattern)=>template?.input_fields?.find(f=>pattern.test(normalize(f.label)))?.key;
export function parseBorer(row,template,farmId){
  const caneKey=key(template,/cana.*avaliad/),internodeKey=key(template,/entren.*avaliad/),boredKey=key(template,/entren.*brocad/);
  if(!caneKey||!internodeKey||!boredKey)return null;
  const canes=total(row.measurements?.[caneKey]),internodes=total(row.measurements?.[internodeKey]),bored=total(row.measurements?.[boredKey]);
  if(canes==null||internodes==null||bored==null||!Number.isFinite(canes+internodes+bored)||internodes<=0||bored>internodes)return null;
  return {...row,farm_id:farmId,canes,internodes,bored,incidence:bored/internodes*100};
}
const summarize=rows=>{const base=rows.reduce((a,r)=>({analyses:a.analyses+1,canes:a.canes+r.canes,internodes:a.internodes+r.internodes,bored:a.bored+r.bored}),{analyses:0,canes:0,internodes:0,bored:0});return {...base,incidence:base.internodes?base.bored/base.internodes*100:null}};
export function summarizeBorer(rows,frontName=()=>null,farmName=()=>null){
  const grouped=(key,label)=>{const map=new Map();for(const row of rows){const id=key(row)||'none';if(!map.has(id))map.set(id,[]);map.get(id).push(row)}return [...map].map(([id,items])=>({id,name:label(id)||'Sem identificação',...summarize(items)}))};
  const fronts=grouped(r=>r.front_id,frontName).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
  const farms=grouped(r=>r.farm_id,farmName).sort((a,b)=>(b.incidence||0)-(a.incidence||0));
  const months=[...new Set(rows.map(r=>r.measured_at.slice(0,7)))].sort();
  const heat=fronts.map(front=>({front,values:months.map(month=>summarize(rows.filter(r=>(r.front_id||'none')===front.id&&r.measured_at.startsWith(month))))}));
  return {overall:summarize(rows),fronts,farms,months,heat,rows};
}
