import {calcular} from './formulas.js';
import {evaluate} from './expression.js';

const number=value=>{const n=Number(String(value).replace(',','.'));if(!Number.isFinite(n)||n<0)throw new Error('Informe números válidos, maiores ou iguais a zero.');return n};

export function recalculateRecord(row,measurements,template){
  if(row.operation_code==='perdas_colheita_safra')return calcular(measurements);
  const fields=template?.input_fields||[];
  const series=fields.find(f=>f.type==='series');
  if(series){
    const values=measurements[series.key];
    if(!Array.isArray(values)||!values.length||values.length>Number(series.options?.count))throw new Error('Confira a quantidade de pontos.');
    const nums=values.map(number),limit=Number(series.options.threshold),min=series.options.min==null?null:Number(series.options.min);
    const below=min==null?0:nums.filter(v=>v<min).length;
    const within=nums.filter(v=>v<=limit&&(min==null||v>=min)).length;
    const above=nums.filter(v=>v>limit).length;
    const mean=nums.reduce((a,b)=>a+b,0)/nums.length;
    return min!=null?{media_cm:mean,amostras_abaixo_faixa:below,amostras_dentro_faixa:within,amostras_acima_faixa:above,percentual_dentro_faixa:within/nums.length*100,total_amostras:nums.length,limite_min_cm:min,limite_max_cm:limit}:{altura_media_cm:mean,amostras_ate_limite:within,amostras_acima_limite:above,percentual_ate_limite:within/nums.length*100,percentual_acima_limite:above/nums.length*100,total_amostras:nums.length,limite_cm:limit};
  }
  const samples=fields.find(f=>f.type==='sample_series');
  if(samples){
    const values=measurements[samples.key];
    if(!Array.isArray(values)||!values.length||values.length>Number(samples.options?.count||100))throw new Error('Confira a quantidade de amostras.');
    const sum=k=>values.reduce((total,s)=>total+number(s[k]),0);
    const viaveis=sum('gemas_viaveis'),inviaveis=sum('gemas_inviaveis'),total=viaveis+inviaveis;
    const brocas=sum('brocas');
    return {total_amostras:values.length,comprimento_medio_cm:sum('comprimento_cm')/values.length,media_brocas:brocas/(values.filter(s=>number(s.brocas)>0).length||1),total_brocas:brocas,gemas_viaveis:viaveis,gemas_inviaveis:inviaveis,total_gemas:total,percentual_gemas_viaveis:total?viaveis/total*100:0};
  }
  if(!template)throw new Error('Formulário da coleta não encontrado.');
  const pointLimit=Number(template.context_fields?.find(x=>/^points:\d+$/.test(x))?.split(':')[1]||0);
  const scope={...measurements},results={};
  if(pointLimit){for(const f of fields){const values=measurements[f.key];if(!Array.isArray(values)||values.length!==pointLimit)throw new Error(`Confira os ${pointLimit} valores de ${f.label}.`);scope[f.key]=values.reduce((sum,value)=>sum+number(value),0)}}
  for(const f of fields){if(f.required&&(measurements[f.key]==null||measurements[f.key]===''))throw new Error(`Informe ${f.label}.`);if(!pointLimit&&(f.type==='number'||f.type==='numeric_choice')&&measurements[f.key]!=='')scope[f.key]=number(measurements[f.key]);}
  for(const f of template.calculated_fields||[]){results[f.key]=evaluate(f.expression,scope);scope[f.key]=results[f.key]}
  const prior=Object.keys(row.results||{}).filter(k=>!results.hasOwnProperty(k));
  if(prior.includes('bicos_fora_faixa')){
    const lower=(template.calculated_fields||[]).find(f=>/limite.*(?:inferior|10\s*%)/i.test(f.label)&&!/(?:superior|\+\s*10)/i.test(f.label));
    const upper=(template.calculated_fields||[]).find(f=>/limite.*(?:superior|\+\s*10)/i.test(f.label));
    if(lower&&upper){const readings=fields.map(f=>({bico:Number(/^bico\s+(\d+)/i.exec(f.label)?.[1]),ml:Number(scope[f.key])})).filter(x=>Number.isInteger(x.bico)&&x.bico>0&&Number.isFinite(x.ml)&&x.ml>0);results.bicos_fora_faixa={avaliados:readings.length,abaixo:readings.filter(x=>x.ml<results[lower.key]),acima:readings.filter(x=>x.ml>results[upper.key])}}
  }
  return results;
}
