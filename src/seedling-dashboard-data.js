const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const numeric=value=>{if(value==null||value==='')return null;const n=Number(String(value).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null};
export const seedlingTemplates=templates=>templates.filter(t=>/qualidade\s*de\s*mudas?/.test(norm(t.name)));
export function parseSeedlings(row,template,farmId){
  const field=template?.input_fields?.find(f=>f.type==='sample_series');
  const samples=field?row.measurements?.[field.key]:null;
  if(!Array.isArray(samples)||!samples.length)return {...row,farm_id:farmId,valid:false};
  let viable=0,unviable=0,borers=0,length=0;
  for(const sample of samples){
    const v=numeric(sample?.gemas_viaveis),u=numeric(sample?.gemas_inviaveis),b=numeric(sample?.brocas),l=numeric(sample?.comprimento_cm);
    if(v==null||u==null||b==null||l==null||!Number.isInteger(v)||!Number.isInteger(u)||!Number.isInteger(b))return {...row,farm_id:farmId,valid:false};
    viable+=v;unviable+=u;borers+=b;length+=l;
  }
  return {...row,farm_id:farmId,valid:true,sampleCount:samples.length,viable,unviable,borers,lengthTotal:length,lengthMean:length/samples.length};
}
export function summarizeSeedlings(rows){
  const valid=rows.filter(r=>r.valid),sum=key=>valid.reduce((n,r)=>n+r[key],0),viable=sum('viable'),unviable=sum('unviable'),total=viable+unviable,samples=sum('sampleCount');
  return {evaluations:valid.length,check:rows.length-valid.length,samples,viable,unviable,total,viability:total?viable/total*100:null,borers:sum('borers'),borersPerEvaluation:valid.length?sum('borers')/valid.length:null,lengthMean:samples?sum('lengthTotal')/samples:null};
}
