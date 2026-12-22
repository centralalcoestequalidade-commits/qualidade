export const TRAMPLING_LIMIT=15;
export const PARALLEL_MIN=145;
export const PARALLEL_MAX=155;
const numeric=value=>{if(value==null||value==='')return null;const n=Number(value);return Number.isFinite(n)?n:null};
export function parseTrampling(row,farmId){
  const evaluated=numeric(row.measurements?.metros_pisoteio),trampled=numeric(row.measurements?.pisoteio);
  if(evaluated==null||trampled==null||evaluated<=0||trampled<0||trampled>evaluated)return null;
  const parallel=Array.from({length:5},(_,i)=>{
    const value=numeric(row.measurements?.[`paralelismo_${i+1}`]);
    return value!=null&&value>0&&value<3?value*100:value;
  });
  const readings=parallel.filter(x=>x!=null);
  return {...row,farm_id:farmId,evaluated,trampled,incidence:trampled/evaluated*100,parallel,parallelMean:readings.length?readings.reduce((a,b)=>a+b,0)/readings.length:null};
}
export function summarizeTrampling(rows){
  const evaluated=rows.reduce((sum,row)=>sum+row.evaluated,0),trampled=rows.reduce((sum,row)=>sum+row.trampled,0);
  const readings=rows.flatMap(row=>row.parallel.filter(x=>x!=null));
  const inside=readings.filter(x=>x>=PARALLEL_MIN&&x<=PARALLEL_MAX).length;
  return {analyses:rows.length,evaluated,trampled,incidence:evaluated?trampled/evaluated*100:null,parallel:{count:readings.length,mean:readings.length?readings.reduce((a,b)=>a+b,0)/readings.length:null,min:readings.length?Math.min(...readings):null,max:readings.length?Math.max(...readings):null,inside,outside:readings.length-inside,insidePct:readings.length?inside/readings.length*100:null}};
}
export function groupTrampling(rows,key,name){
  const groups=new Map();for(const row of rows){const id=key(row)||'none';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(row)}
  return [...groups].map(([id,items])=>({id,name:name(id)||'Sem identificação',...summarizeTrampling(items),rows:items}));
}
