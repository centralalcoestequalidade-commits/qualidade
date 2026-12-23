const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const mechanicalTemplates=templates=>templates.filter(t=>/plantio\s*mecanizad/.test(norm(`${t.name} ${t.group_name||''}`)));

// Os indicadores usam os nomes e unidades publicados no painel admin.
// Um resultado calculado tem prioridade sobre os campos brutos da mesma conta.
export const MECHANICAL_METRICS=[
  {key:'parallel',label:'Paralelismo',min:145,max:155,unit:'cm',sources:[['input',/paralel/]]},
  {key:'depth',label:'Profundidade do sulco',min:25,max:35,unit:'cm',sources:[['input',/profund/]]},
  {key:'cover',label:'Altura da cobrição',min:5,max:10,unit:'cm',sources:[['input',/cobri/]]},
  {key:'pieces',label:'Toletes por metro',min:0,max:12,unit:'/m',sources:[['result',/toletes?\s*por\s*metro|toletes?\s*\/\s*m/],['input',/toletes?\s*por\s*metro|toletes?\s*\/\s*m|total\s*de\s*toletes?\s*em\s*\d+\s*m/]]},
  {key:'buds',label:'Gemas viáveis',min:null,max:null,unit:'/m',sources:[['input',/gemas?\s*viav/]]},
  {key:'length',label:'Tamanho dos toletes',min:25,max:45,unit:'cm',sources:[['input',/tamanho.*tolete|comprimento.*tolete/]]}
];
const INVALID_BUDS={key:'invalidBuds',unit:'/m',sources:[['input',/gemas?\s*inviav/]]};
const number=value=>{if(value==null||value==='')return null;const n=Number(String(value).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null};
const mean=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;

function divisor(label,unit){
  if(unit!=='/m')return 1;
  const match=norm(label).match(/\b(?:em|por)\s*(\d+(?:[,.]\d+)?)\s*m(?:etros?)?\b/);
  return match?Number(match[1].replace(',','.')):1;
}
function metricValue(row,template,metric){
  for(const [source,pattern] of metric.sources){
    const fields=source==='result'?template?.calculated_fields:template?.input_fields;
    const data=source==='result'?row.results:row.measurements;
    const readings=(fields||[]).filter(field=>pattern.test(norm(field.label))).flatMap(field=>{
      const raw=data?.[field.key],values=Array.isArray(raw)?raw:[raw],by=divisor(field.label,metric.unit);
      return values.map(number).filter(value=>value!=null).map(value=>value/by);
    });
    if(readings.length)return mean(readings);
  }
  return null;
}
export function parseMechanical(row,template,farmId){
  const values=Object.fromEntries(MECHANICAL_METRICS.map(metric=>[metric.key,metricValue(row,template,metric)]));
  values.invalidBuds=metricValue(row,template,INVALID_BUDS);
  return {...row,farm_id:farmId,values};
}
export function summarizeMechanical(rows,metric){
  const measured=rows.map(row=>row.values[metric.key]).filter(value=>value!=null);
  const hasRange=metric.min!=null&&metric.max!=null;
  const inside=hasRange?measured.filter(value=>value>=metric.min&&value<=metric.max).length:null;
  return {count:measured.length,inside,outside:hasRange?measured.length-inside:null,mean:mean(measured),percent:hasRange&&measured.length?inside/measured.length*100:null};
}
