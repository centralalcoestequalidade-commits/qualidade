import {uniqueByNumber,fieldsForFarm,matchesLocation} from './dashboard-location.js';
import {summarizeHarvest,LOSS_LIMIT,COMPONENTS} from './harvest-dashboard-data.js';
import {safraCollectionFilter,normalizeSafraCollection} from './safra-template.js';

export function createHarvestDashboard({state,shell,selectAll,esc,toast}){
  const $=s=>document.querySelector(s),today=()=>new Date().toLocaleDateString('en-CA');
  let from=`${new Date().getFullYear()}-01-01`,to=today(),rows=[],catalog=null,requestId=0;
  const fmt=(n,d=2)=>n==null?'—':new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
  const integer=n=>new Intl.NumberFormat('pt-BR').format(n);
  const lookup=(list,id)=>list?.find(x=>x.id===id)?.name||'—';
  const date=d=>new Date(d).toLocaleDateString('pt-BR');
  const palette=n=>n!=null&&n>LOSS_LIMIT?'bad':'good';
  const summaryCard=(label,value,unit,caption,tone='')=>`<div class="harvest-kpi ${tone}"><span>${label}</span><strong>${value}${unit}</strong><small>${caption}</small></div>`;
  function render(){
    if(!['admin','viewer'].includes(state.profile?.role)){state.view='home';return}
    shell('Perdas na Colheita – Safra','DASHBOARD / QUALIDADE',`<div class="harvest-dashboard"><div class="harvest-banner"><div><span>OPERAÇÃO QUALIDADE</span><h2>Perdas da Colheita</h2><p>Indicadores dos apontamentos sincronizados · limite operacional: ${fmt(LOSS_LIMIT)}%</p></div><div class="harvest-banner-meta"><span id="harvest-updated">Carregando dados…</span><button type="button" class="secondary" id="harvest-refresh">Atualizar</button></div></div><section class="card harvest-filters"><label><span>De</span><input type="date" id="harvest-from" value="${from}"></label><label><span>Até</span><input type="date" id="harvest-to" value="${to}"></label><label><span>Fazenda</span><select id="harvest-farm"><option value="">Todas as fazendas</option></select></label><label><span>Talhão</span><select id="harvest-field"><option value="">Todos os talhões</option></select></label><label><span>Frente</span><select id="harvest-front"><option value="">Todas as frentes</option></select></label><label><span>Máquina</span><select id="harvest-machine"><option value="">Todas as máquinas</option></select></label><label><span>Turno</span><select id="harvest-shift"><option value="">Todos os turnos</option></select></label><button type="button" class="secondary" id="harvest-clear">Limpar filtros</button></section><div id="harvest-content" aria-live="polite"><section class="card">Carregando análises…</section></div></div>`);
    $('#harvest-from').onchange=e=>{from=e.target.value;load()};$('#harvest-to').onchange=e=>{to=e.target.value;load()};
    $('#harvest-refresh').onclick=load;
    $('#harvest-clear').onclick=()=>{from=`${new Date().getFullYear()}-01-01`;to=today();$('#harvest-from').value=from;$('#harvest-to').value=to;for(const id of ['farm','field','front','machine','shift'])$(`#harvest-${id}`).value='';fillFields();load()};
    $('#harvest-farm').onchange=()=>{fillFields();filter()};
    for(const id of ['field','front','machine','shift'])$(`#harvest-${id}`).onchange=filter;
    load();
  }
  const options=(list,selected)=>list.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(x.name)}</option>`).join('');
  function fillOptions(id,list){const select=$(`#harvest-${id}`),previous=select.value;select.innerHTML=select.options[0].outerHTML+options(list,previous);select.value=list.some(x=>x.id===previous)?previous:''}
  function fillFields(){if(!catalog)return;const farm=$('#harvest-farm').value;fillOptions('field',fieldsForFarm(catalog.fields,catalog.farms,farm));const field=$('#harvest-field');field.disabled=!farm;field.options[0].textContent=farm?'Todos os talhões':'Selecione uma fazenda'}
  async function load(){
    const token=++requestId,target=$('#harvest-content');if(!target)return;
    if(!from||!to||from>to){target.innerHTML='<section class="card">Confira as datas do período.</section>';return}
    target.innerHTML='<section class="card">Carregando análises…</section>';
    try{
      const start=new Date(`${from}T00:00:00`).toISOString(),end=new Date(new Date(`${to}T00:00:00`).getTime()+86400000).toISOString();
      const [collections,fields,farms,fronts,harvesters,shifts]=await Promise.all([
        selectAll('collections',`select=id,operation_code,operation_template_id,field_id,front_id,harvester_id,shift_id,measured_at,measurements,results&${safraCollectionFilter(state.templates)}&measured_at=gte.${encodeURIComponent(start)}&measured_at=lt.${encodeURIComponent(end)}&order=measured_at.desc`),
        selectAll('fields','select=id,farm_id,name'),selectAll('farms','select=id,name'),selectAll('fronts','select=id,name'),selectAll('harvesters','select=id,name'),selectAll('shifts','select=id,name')
      ]);
      if(token!==requestId||state.view!=='harvestDashboard')return;
      rows=collections.map(row=>normalizeSafraCollection(row,state.templates.find(t=>t.id===row.operation_template_id)));catalog={fields,farms,fronts,harvesters,shifts};
      fillOptions('farm',uniqueByNumber(farms));fillFields();fillOptions('front',fronts);fillOptions('machine',harvesters);fillOptions('shift',shifts);
      $('#harvest-updated').textContent=`Atualizado em ${new Date().toLocaleString('pt-BR')}`;
      filter();
    }catch(error){target.innerHTML=`<section class="card">${esc(error.message)}</section>`;toast(error.message)}
  }
  function filter(){if(!catalog)return;
    const farm=$('#harvest-farm').value,field=$('#harvest-field').value,front=$('#harvest-front').value,machine=$('#harvest-machine').value,shift=$('#harvest-shift').value;
    const filtered=rows.filter(row=>matchesLocation(row.field_id,farm,field,catalog.fields,catalog.farms)&&(!front||row.front_id===front)&&(!machine||row.harvester_id===machine)&&(!shift||row.shift_id===shift));
    draw(filtered);
  }
  function draw(filtered){
    const data=summarizeHarvest(filtered,id=>lookup(catalog.fronts,id));
    const {overall,fronts,worst,lead}=data;
    const maxPercent=Math.max(LOSS_LIMIT,...fronts.map(x=>x.percent||0))*1.12;
    const maxTotal=Math.max(0.1,...fronts.map(x=>x.total||0),...fronts.map(x=>(x.tch||0)*LOSS_LIMIT/100))*1.08;
    const maxComponent=Math.max(.01,...COMPONENTS.map(([key])=>overall.components[key]||0));
    const maxTch=Math.max(1,...fronts.map(x=>x.tch||0));
    const bars=fronts.map(f=>`<div class="harvest-chart-col" title="${esc(f.name)}: ${fmt(f.percent)}% · ${f.count} amostras"><b>${fmt(f.percent)}%</b><div class="harvest-chart-track"><div class="harvest-chart-fill ${palette(f.percent)}" style="height:${Math.max(2,(f.percent||0)/maxPercent*100)}%"></div></div><span>${esc(f.name)}</span></div>`).join('');
    const frontRows=fronts.map(f=>{const reference=(f.tch||0)*LOSS_LIMIT/100;return `<div class="harvest-horizontal-row"><b>${esc(f.name)}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill ${palette(f.percent)}" style="width:${Math.min(100,(f.total||0)/maxTotal*100)}%"></div><i style="left:${Math.min(100,reference/maxTotal*100)}%" title="Limite individual: ${fmt(reference)} t/ha"></i></div><strong>${fmt(f.total)}<small>t/ha</small></strong></div>`}).join('');
    const componentRows=COMPONENTS.map(([key,label])=>`<div class="harvest-horizontal-row"><b>${label}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill good" style="width:${((overall.components[key]||0)/maxComponent)*100}%"></div></div><strong>${fmt(overall.components[key])}</strong></div>`).join('');
    const tchRows=fronts.map(f=>`<div class="harvest-horizontal-row"><b>${esc(f.name)}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill good" style="width:${(f.tch||0)/maxTch*100}%"></div></div><strong>${fmt(f.tch)}</strong></div>`).join('');
    const table=fronts.slice().sort((a,b)=>(b.percent||0)-(a.percent||0)).map(f=>`<tr><td>${esc(f.name)}</td><td>${integer(f.count)}</td><td>${fmt(f.total)}</td><td class="${palette(f.percent)}">${fmt(f.percent)}%</td><td>${fmt(f.tch)}</td></tr>`).join('');
    const details=data.rows.map(row=>{const pct=Number(row.results.percentual_perdas),tone=palette(pct);return `<tr><td>${esc(date(row.measured_at))}</td><td>${esc(lookup(catalog.fronts,row.front_id))}</td><td>${esc(lookup(catalog.farms,catalog.fields.find(f=>f.id===row.field_id)?.farm_id))}</td><td>${esc(lookup(catalog.fields,row.field_id))}</td><td>${esc(lookup(catalog.harvesters,row.harvester_id))}</td><td>${esc(lookup(catalog.shifts,row.shift_id))}</td><td>${fmt(Number(row.results.total_perdas))} t/ha</td><td><span class="harvest-status ${tone}">${fmt(pct)}%</span></td></tr>`}).join('');
    const insight=worst?`<div><span>LEITURA EXECUTIVA</span><h3>${esc(worst.name)} ultrapassa o limite de ${fmt(LOSS_LIMIT)}%</h3><p>${esc(worst.name)} registra ${fmt(worst.percent)}% e ${fmt(worst.total)} t/ha de perdas em ${integer(worst.count)} amostras.</p></div><div><span>DESVIO PRINCIPAL</span><b>+${fmt(worst.percent-LOSS_LIMIT)} p.p.</b><small>Acima do limite operacional</small></div><div><span>COMPONENTE RELEVANTE</span><b>${esc(lead?.label||'—')} · ${fmt(lead?.value)} t/ha</b></div><div><span>AÇÃO SUGERIDA</span><b>Verificar a frente ${esc(worst.name)} e o componente destacado.</b></div>`:`<div><span>LEITURA EXECUTIVA</span><h3>${fronts.length?'Nenhuma frente acima do limite':'Sem dados para o período'}</h3><p>${fronts.length?'As médias das frentes estão até o limite de 3%. Confira as análises individuais abaixo.':'Altere os filtros para consultar outras coletas sincronizadas.'}</p></div>`;
    $('#harvest-content').innerHTML=`<div class="harvest-kpis">${summaryCard('Frentes monitoradas',integer(fronts.length),'','Com amostras no período')}${summaryCard('Amostras',integer(overall.count),'','Pontos com resultados válidos')}${summaryCard('Perda total',fmt(overall.total),' t/ha','Média dos pontos',palette(overall.percent))}${summaryCard('Percentual de perdas',fmt(overall.percent),'%','Média dos pontos',palette(overall.percent))}${summaryCard('TCH estimado',fmt(overall.tch),' t/ha','Média dos pontos')}</div><section class="harvest-insight ${worst?'alert':''}">${insight}</section><div class="harvest-panels"><section class="card harvest-panel harvest-main-chart"><h3>Percentual de perdas por frente</h3><p>Média dos pontos por frente · limite de ${fmt(LOSS_LIMIT)}%</p><div class="harvest-chart" style="--limit-y:${LOSS_LIMIT/maxPercent*210}px"><div class="harvest-chart-limit"><span>Limite ${fmt(LOSS_LIMIT)}%</span></div>${bars||'<div class="harvest-empty">Sem dados</div>'}</div></section><section class="card harvest-panel"><h3>Perda total por frente</h3><p>Marcador: 3% do TCH médio de cada frente.</p>${frontRows||'<p>Sem dados</p>'}</section><section class="card harvest-panel"><h3>Composição das perdas</h3><p>Componentes médios, em t/ha.</p>${overall.count?componentRows:'<p>Sem dados</p>'}</section><section class="card harvest-panel"><h3>TCH estimado por frente</h3><p>Média das amostras, em t/ha.</p>${tchRows||'<p>Sem dados</p>'}</section><section class="card harvest-panel harvest-summary"><h3>Detalhamento por frente</h3><p>Indicadores calculados sobre os pontos filtrados.</p><div class="harvest-table-scroll"><table><thead><tr><th>Frente</th><th>Amostras</th><th>Perda t/ha</th><th>% Perdas</th><th>TCH</th></tr></thead><tbody>${table||'<tr><td colspan="5">Sem dados</td></tr>'}</tbody></table></div></section></div><section class="card harvest-panel harvest-detail-table"><div class="harvest-table-head"><div><h3>Análises do período</h3><p>Dados corrigidos em Apontamentos são refletidos após atualizar.</p></div><strong>${integer(data.rows.length)} análise(s)</strong></div><div class="harvest-table-scroll"><table><thead><tr><th>Data</th><th>Frente</th><th>Fazenda</th><th>Talhão</th><th>Máquina</th><th>Turno</th><th>Perda total</th><th>% de perda</th></tr></thead><tbody>${details||'<tr><td colspan="8">Nenhuma análise neste recorte.</td></tr>'}</tbody></table></div></section><p class="harvest-method">Metodologia: médias aritméticas dos pontos com resultados válidos. Cada ponto tem o mesmo peso. Indicadores são atualizados ao aplicar filtros ou clicar em Atualizar.</p>`;
  }
  return {render};
}

