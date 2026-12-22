import {normalizeSafraCollection} from './safra-template.js';
import {parseUproot} from './uproot-dashboard-data.js';

const numeric=value=>{if(value==null||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null};
export function harvesterType(name){const value=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(/(?:^|\W)1\s*linhas?\b/.test(value))return '1 linha';if(/(?:^|\W)2\s*linhas?\b/.test(value))return '2 linhas';return null}
export function parseLoss(row,template,farmId){const normalized=normalizeSafraCollection(row,template),m=normalized.measurements||{},r=normalized.results||{};const total=numeric(r.total_perdas),tch=numeric(m.tch_estimado),evaluated=numeric(m.metros_pisoteio),trampled=numeric(m.pisoteio);if(total==null||tch==null||tch<=0)return null;return {...normalized,farm_id:farmId,total,tch,evaluated:evaluated>0&&trampled!=null&&trampled<=evaluated?evaluated:null,trampled:evaluated>0&&trampled!=null&&trampled<=evaluated?trampled:null}}
export function parseUprootForType(row,template,farmId){return parseUproot(row,template,farmId)}
export function summarizeType(losses,uproots){
  const sum=(items,key)=>items.reduce((n,item)=>n+item[key],0),validTrampling=losses.filter(r=>r.evaluated!=null),evaluated=sum(validTrampling,'evaluated'),sampled=sum(uproots,'sampled'),total=sum(losses,'total'),tch=sum(losses,'tch');
  return {lossCount:losses.length,uprootCount:uproots.length,total:losses.length?total/losses.length:null,tch:losses.length?tch/losses.length:null,lossPct:tch?total/tch*100:null,trampling:evaluated?sum(validTrampling,'trampled')/evaluated*100:null,uprootPct:sampled?sum(uproots,'uprooted')/sampled*100:null};
}
