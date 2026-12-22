const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const number=value=>{if(value==null||value==='')return null;const n=Number(String(value).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null};
export const aivecaTemplates=templates=>templates.filter(t=>/aiveca/.test(norm(`${t.name} ${t.group_name||''}`)));
export const subsolagemTemplates=templates=>templates.filter(t=>/subsolagem/.test(norm(`${t.name} ${t.group_name||''}`)));
export function parseAiveca(row,template,farmId,strict=false){
  const fields=(template?.input_fields||[]).filter(f=>/profund|aiveca/.test(norm(f.label)));
  const values=[];
  for(const field of fields){const raw=row.measurements?.[field.key];for(const item of Array.isArray(raw)?raw:[raw]){const value=number(item);if(value!=null)values.push(value)}}
  const inside=values.filter(v=>strict?v>40:v>=40).length;
  return {...row,farm_id:farmId,samples:values.length,inside,outside:values.length-inside,valid:values.length>0&&fields.length>0};
}
export function summarizeAiveca(rows){const valid=rows.filter(r=>r.valid),samples=valid.reduce((n,r)=>n+r.samples,0),inside=valid.reduce((n,r)=>n+r.inside,0);return {evaluations:valid.length,samples,inside,outside:samples-inside,percent:samples?inside/samples*100:null,check:rows.length-valid.length}}
