const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const manualTemplates=templates=>templates.filter(t=>/plantio\s*manual/.test(norm(`${t.name} ${t.group_name||''}`)));
export const MANUAL_METRICS=[
  {key:'parallel',label:'Paralelismo',min:145,max:155,unit:'cm',match:/paralel/},
  {key:'depth',label:'Profundidade do sulco',min:30,max:35,unit:'cm',match:/profund/},
  {key:'cover',label:'Altura da cobrição',min:7,max:10,unit:'cm',match:/cobri/},
  {key:'buds',label:'Gemas viáveis por metro',min:8,max:12,unit:'/m',match:/gemas?\s*viav/}
];
const number=value=>{if(value==null||value==='')return null;const n=Number(String(value).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null};
export function parseManual(row,template,farmId){
  const values={};for(const metric of MANUAL_METRICS){
    const fields=(template?.input_fields||[]).filter(f=>metric.match.test(norm(f.label)));
    const readings=fields.flatMap(f=>{const raw=row.measurements?.[f.key];return Array.isArray(raw)?raw:[raw]}).map(number).filter(v=>v!=null);
    values[metric.key]=readings.length?readings.reduce((a,b)=>a+b,0)/readings.length:null;
  }
  return {...row,farm_id:farmId,values};
}
export function summarizeManual(rows,metric){const measured=rows.map(r=>r.values[metric.key]).filter(v=>v!=null),inside=measured.filter(v=>v>=metric.min&&v<=metric.max).length;return {count:measured.length,inside,outside:measured.length-inside,mean:measured.length?measured.reduce((a,b)=>a+b,0)/measured.length:null,percent:measured.length?inside/measured.length*100:null}}
