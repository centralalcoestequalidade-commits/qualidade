const code=value=>{const text=String(value??'').trim();return /^\d+$/.test(text)?String(Number(text)):text.toLocaleLowerCase('pt-BR')};
export function uniqueByNumber(items){const seen=new Set();return items.filter(item=>{const key=code(item.name);if(seen.has(key))return false;seen.add(key);return true})}
export function fieldsForFarm(fields,farms,farmId){
  if(!farmId)return [];
  const name=farms.find(farm=>farm.id===farmId)?.name;
  const sameFarm=new Set(farms.filter(farm=>code(farm.name)===code(name)).map(farm=>farm.id));
  return uniqueByNumber(fields.filter(field=>sameFarm.has(field.farm_id)));
}
export function matchesLocation(rowFieldId,farmId,fieldId,fields,farms){
  if(!farmId)return !fieldId;
  const current=fields.find(field=>field.id===rowFieldId),selectedFarm=farms.find(farm=>farm.id===farmId),rowFarm=farms.find(farm=>farm.id===current?.farm_id);
  if(!current||!selectedFarm||code(rowFarm?.name)!==code(selectedFarm.name))return false;
  if(!fieldId)return true;
  const selectedField=fields.find(field=>field.id===fieldId);
  return Boolean(selectedField&&code(current.name)===code(selectedField.name));
}
