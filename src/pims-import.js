const clean=v=>String(v??'').trim();
const code=v=>/^\d+$/.test(clean(v))?String(Number(clean(v))):'';
const decimal=v=>Number(clean(v).replace(/\./g,'').replace(',','.'));

export function parsePimsCsv(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
  const cells=line=>{const out=[];let value='',quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted}else if(c===';'&&!quoted){out.push(value);value=''}else value+=c}out.push(value);return out};
  const header=cells(lines.shift()||'');
  if(header.length<7||clean(header[4]).toLowerCase()!=='talhão'||clean(header[6]).toUpperCase()!=='TCH')throw new Error('O arquivo não tem as colunas Talhão e TCH esperadas do PIMS.');
  const rows=[],seen=new Set();let totals=0;
  for(const [index,line] of lines.entries()){
    if(!line.trim())continue;
    const parts=cells(line),farm=code(parts[0]),field=code(parts[4]);
    if(!farm||!field){totals++;continue}
    const tch=decimal(parts[6]);
    if(!Number.isFinite(tch)||tch<0)throw new Error(`TCH inválido na linha ${index+2}.`);
    const key=`${farm}:${field}`;
    if(seen.has(key))throw new Error(`Fazenda ${farm}, talhão ${field} aparece mais de uma vez.`);
    seen.add(key);rows.push({farm,field,farm_name:clean(parts[1]),tch});
  }
  if(!rows.length)throw new Error('Nenhum talhão encontrado no arquivo.');
  return {rows,totals};
}

export function previewPims(rows,farms,fields,tchRows,year){
  const farmMap=new Map(),fieldMap=new Map(),tchMap=new Map();
  const farmsById=new Map(farms.map(f=>[f.id,f]));
  for(const farm of farms){const key=code(farm.name);if(key){const list=farmMap.get(key)||[];list.push(farm);farmMap.set(key,list)}}
  for(const field of fields){const farm=farmsById.get(field.farm_id),key=`${code(farm?.name)}:${code(field.name)}`;if(key.startsWith(':')||key.endsWith(':'))continue;const list=fieldMap.get(key)||[];list.push(field);fieldMap.set(key,list)}
  for(const item of tchRows)if(Number(item.crop_year)===year)tchMap.set(item.field_id,Number(item.tch));
  const changes={farms:new Set(),fields:0,tchNew:0,tchChanged:0,tchSame:0,duplicates:0,examples:[]};
  for(const row of rows){const key=`${row.farm}:${row.field}`,farm=farmMap.get(row.farm),field=fieldMap.get(key),old=field?.map(f=>tchMap.get(f.id)).find(v=>v!==undefined);
    if(!farm)changes.farms.add(row.farm);
    if(!field)changes.fields++;
    if((farm?.length||0)>1||(field?.length||0)>1)changes.duplicates++;
    if(old===undefined)changes.tchNew++;else if(Math.abs(old-row.tch)>0.000001){changes.tchChanged++;if(changes.examples.length<12)changes.examples.push({key,old,tch:row.tch})}else changes.tchSame++;
  }
  const incoming=new Set(rows.map(row=>`${row.farm}:${row.field}`));
  changes.missing=[...fieldMap.keys()].filter(key=>!incoming.has(key)).length;
  return changes;
}
