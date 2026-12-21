export const LOSS_LIMIT=3;
export const COMPONENTS=[['estilhaco','Estilhaço'],['tolete','Tolete'],['cana_inteira','Cana inteira'],['toco','Toco'],['ponta','Ponta']];
const num=value=>{const n=Number(value);return Number.isFinite(n)?n:null};
const mean=(rows,fn)=>{const values=rows.map(fn).filter(v=>v!=null&&Number.isFinite(v));return values.length?values.reduce((a,b)=>a+b,0)/values.length:null};
export function summarizeHarvest(rows,frontName=()=>null){
  const valid=rows.filter(row=>num(row.results?.total_perdas)!=null&&num(row.results?.percentual_perdas)!=null);
  const summarize=group=>({count:group.length,total:mean(group,r=>num(r.results.total_perdas)),percent:mean(group,r=>num(r.results.percentual_perdas)),tch:mean(group,r=>num(r.measurements?.tch_estimado)),components:Object.fromEntries(COMPONENTS.map(([key])=>[key,mean(group,r=>num(r.measurements?.[key])==null?null:num(r.measurements[key])/1000)]))});
  const grouped=new Map();for(const row of valid){const key=row.front_id||'none';if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row)}
  const fronts=[...grouped].map(([id,group])=>({id,name:frontName(id)||'Sem frente',...summarize(group)})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
  const overall=summarize(valid);
  const worst=fronts.filter(f=>f.percent>LOSS_LIMIT).sort((a,b)=>b.percent-a.percent)[0]||null;
  const lead=worst?COMPONENTS.map(([key,label])=>({key,label,value:worst.components[key]})).sort((a,b)=>(b.value||0)-(a.value||0))[0]:null;
  return {overall,fronts,worst,lead,rows:valid};
}
