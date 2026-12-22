import {calcular} from './formulas.js';

export const SAFRA_OPERATION_KEY='e766d2d0-9272-4aad-b1df-23db16dcb8d3';
export const SAFRA_NAME='Perdas na Colheita – Safra';
const field=(key,label,type='number',extra={})=>({key,label,type,required:true,before_group:false,default_value:'',options:[],...extra});

export function newSafraDraft(){
  const labels=['Estilhaço (kg)','Tolete (kg)','Cana inteira (kg)','Toco (kg)','Ponta (kg)','TCH estimado (t/ha)','Metros avaliados para pisoteio','Metros com pisoteio'];
  return {
    operation_key:SAFRA_OPERATION_KEY,version:1,module:'Qualidade',name:SAFRA_NAME,group_name:SAFRA_NAME,status:'draft',
    context_fields:['front_id','group:front_id','shift_id','harvester_id'],
    input_fields:[
      ...labels.map((label,i)=>field(`c${i+1}`,label,'number',i===6?{default_value:'60'}:{})),
      field('c9','Espaçamento','numeric_choice',{default_value:'6666',options:[{label:'1,5 m',value:'6666'},{label:'1,4 m',value:'7142'}]}),
      ...Array.from({length:5},(_,i)=>field(`c${i+10}`,`Paralelismo ${i+1} (cm)`))
    ],
    calculated_fields:[
      {key:'r1',label:'Total de perdas (t/ha)',expression:'(c1+c2+c3+c4+c5)/1000',visible:true},
      {key:'r2',label:'Percentual de perdas (%)',expression:'r1/c6*100',visible:true},
      {key:'r3',label:'Percentual de pisoteio (%)',expression:'c8/c7*100',visible:true}
    ]
  };
}

export function isSafraTemplate(template){
  return template?.operation_key===SAFRA_OPERATION_KEY||template?.name?.trim().toLocaleLowerCase('pt-BR')===SAFRA_NAME.toLocaleLowerCase('pt-BR');
}

export function safraCollectionFilter(templates=[]){
  const ids=templates.filter(isSafraTemplate).map(t=>t.id).filter(Boolean);
  const terms=['operation_code.eq.perdas_colheita_safra',`operation_code.eq.custom_${SAFRA_OPERATION_KEY}`];
  if(ids.length)terms.push(`operation_template_id.in.(${ids.join(',')})`);
  return `or=(${terms.join(',')})`;
}

export function normalizeSafraCollection(row,template){
  if(row.operation_code==='perdas_colheita_safra')return row;
  template ||= newSafraDraft();
  const mapped={};
  const names=['estilhaco','tolete','cana_inteira','toco','ponta','tch_estimado','metros_pisoteio','pisoteio','metros_lineares',...Array.from({length:5},(_,i)=>`paralelismo_${i+1}`)];
  const standard=newSafraDraft().input_fields;
  for(let i=0;i<names.length;i++){
    const source=template.input_fields?.find(f=>f.label===standard[i].label)?.key||standard[i].key;
    mapped[names[i]]=row.measurements?.[source];
  }
  const resultNames=['total_perdas','percentual_perdas','percentual_pisoteio'];
  const results={};
  for(let i=0;i<resultNames.length;i++){
    const source=template.calculated_fields?.find(f=>f.label===newSafraDraft().calculated_fields[i].label)?.key||`r${i+1}`;
    results[resultNames[i]]=row.results?.[source];
  }
  if(resultNames.some(key=>results[key]==null)){
    try{Object.assign(results,calcular(mapped))}catch{}
  }
  return {...row,measurements:mapped,results};
}
