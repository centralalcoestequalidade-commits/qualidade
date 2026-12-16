export function calcular(v){
  const n=k=>Number(v[k]);
  const perdas=['estilhaco','tolete','cana_inteira','toco','ponta'].reduce((s,k)=>s+n(k),0)/1000;
  const tch=n('tch_estimado'), metros=n('metros_pisoteio'), linha=n('metros_lineares');
  if(!Number.isFinite(perdas)||tch<=0||metros<=0||![6666,7142].includes(linha))throw new Error('Confira TCH, metros analisados e espaçamento.');
  // Expressões originais do MetodologiaQualidade.csv, grupo Perdas na colheita.
  const percentualPerdas=(perdas/tch)*100;
  const percentualPisoteio=linha===6666?(((6666/metros)*n('pisoteio'))*100)/6666:(((7142/metros)*n('pisoteio'))*100)/7142;
  if(!Number.isFinite(percentualPisoteio))throw new Error('Confira o valor de pisoteio.');
  return {total_perdas:perdas,percentual_perdas:percentualPerdas,percentual_pisoteio:percentualPisoteio};
}
