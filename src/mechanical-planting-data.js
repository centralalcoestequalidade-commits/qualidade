const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const mechanicalTemplates=templates=>templates.filter(t=>/plantio\s*mecanizad/.test(norm(`${t.name} ${t.group_name||''}`)));
export const MECHANICAL_METRICS=[
  {key:'parallel',label:'Paralelismo',min:145,max:155,unit:'cm',match:/paralel/},
  {key:'depth',label:'Profundidade do sulco',min:25,max:35,unit:'cm',match:/profund/},
  {key:'cover',label:'Altura da cobrição',min:5,max:10,unit:'cm',match:/cobri/},
  {key:'pieces',label:'Toletes por metro',min:0,max:12,unit:'/m',match:/toletes?\s*por\s*metro|toletes?\s*\/\s*m/},
  {key:'buds',label:'Gemas viáveis',min:null,max:null,unit:'/m',match:/gemas?\s*viav/},
  {key:'length',label:'Tamanho dos toletes',min:25,max:45,unit:'cm',match:/tamanho.*tolete|comprimento.*tolete/}
];
const number=value=>{if(value==null||value==='')return null;const n=Number(String(value).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null};
export function parseMechanical(row,template,farmId){
  const values={};for(const metric of MECHANICAL_METRICS){
    const fields=(template?.input_fields||[]).filter(f=>metric.match.test(norm(f.label)));
    const readings=fields.flatMap(f=>{const raw=row.measurements?.[f.key];return Array.isArray(raw)?raw:[raw]}).map(number).filter(v=>v!=null);
    values[metric.key]=readings.length?readings.reduce((a,b)=>a+b,0)/readings.length:null;
  }
  const invalidFields=(template?.input_fields||[]).filter(f=>/gemas?\s*inviav/.test(norm(f.label)));
  const invalidReadings=invalidFields.flatMap(f=>{const raw=row.measurements?.[f.key];return Array.isArray(raw)?raw:[raw]}).map(number).filter(v=>v!=null);
  values.invalidBuds=invalidReadings.length?invalidReadings.reduce((a,b)=>a+b,0)/invalidReadings.length:null;
  return {...row,farm_id:farmId,values};
}
export function summarizeMechanical(rows,metric){const measured=rows.map(r=>r.values[metric.key]).filter(v=>v!=null),hasRange=metric.min!=null&&metric.max!=null,inside=hasRange?measured.filter(v=>v>=metric.min&&v<=metric.max).length:null;return {count:measured.length,inside,outside:hasRange?measured.length-inside:null,mean:measured.length?measured.reduce((a,b)=>a+b,0)/measured.length:null,percent:hasRange&&measured.length?inside/measured.length*100:null}}
