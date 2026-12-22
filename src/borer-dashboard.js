import {uniqueByNumber,fieldsForFarm,matchesLocation} from './dashboard-location.js';
import {BORER_LIMIT,borerTemplates,parseBorer,summarizeBorer} from './borer-dashboard-data.js';

export function createBorerDashboard({state,shell,selectAll,esc,toast}){
  const $=s=>document.querySelector(s);
  const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
  let from=`${new Date().getFullYear()}-01-01`,to=localDate(),rows=[],catalog=null,requestId=0;
  const fmt=(n,d=2)=>n==null?'—':new Intl.NumberFormat('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);
  const whole=n=>new Intl.NumberFormat('pt-BR').format(n);
  const label=(list,id)=>list?.find(x=>x.id===id)?.name||'—';
  const date=value=>new Date(value).toLocaleDateString('pt-BR');
  const tone=n=>n!=null&&n>BORER_LIMIT?'bad':'good';
  const option=(items,id)=>items.map(x=>`<option value="${esc(x.id)}" ${x.id===id?'selected':''}>${esc(x.name)}</option>`).join('');
  function render(){
    if(!['admin','viewer'].includes(state.profile?.role)){state.view='home';return}
    shell('Infestação Final – Broca do Colmo','DASHBOARD / PERDAS NA COLHEITA – SAFRA',`<div class="harvest-dashboard borer-dashboard"><div class="harvest-banner"><div><span>MONITORAMENTO DE BROCA FINAL</span><h2>Infestação Final – Broca do Colmo</h2><p>Incidência ponderada pelos entrenós avaliados · limite operacional: ${fmt(BORER_LIMIT)}%</p></div><div class="harvest-banner-meta"><span id="borer-updated">Carregando dados…</span><button type="button" class="secondary" id="borer-refresh">Atualizar</button></div></div><section class="card harvest-filters borer-filters"><label><span>De</span><input type="date" id="borer-from" value="${from}"></label><label><span>Até</span><input type="date" id="borer-to" value="${to}"></label><label><span>Fazenda</span><select id="borer-farm"><option value="">Todas as fazendas</option></select></label><label><span>Talhão</span><select id="borer-field"><option value="">Todos os talhões</option></select></label><label><span>Frente</span><select id="borer-front"><option value="">Todas as frentes</option></select></label><button type="button" class="secondary" id="borer-clear">Limpar filtros</button></section><div id="borer-content" aria-live="polite"><section class="card">Carregando análises…</section></div></div>`);
    $('#borer-from').onchange=e=>{from=e.target.value;load()};$('#borer-to').onchange=e=>{to=e.target.value;load()};
    $('#borer-refresh').onclick=load;
    $('#borer-clear').onclick=()=>{from=`${new Date().getFullYear()}-01-01`;to=localDate();$('#borer-from').value=from;$('#borer-to').value=to;for(const name of ['farm','field','front'])$(`#borer-${name}`).value='';fillFields();load()};
    $('#borer-farm').onchange=()=>{fillFields();filter()};$('#borer-field').onchange=filter;$('#borer-front').onchange=filter;
    load();
  }
  function fill(name,items){const select=$(`#borer-${name}`),old=select.value;select.innerHTML=select.options[0].outerHTML+option(items,old);select.value=items.some(x=>x.id===old)?old:''}
  function fillFields(){if(!catalog)return;const farm=$('#borer-farm').value;fill('field',fieldsForFarm(catalog.fields,catalog.farms,farm));const field=$('#borer-field');field.disabled=!farm;field.options[0].textContent=farm?'Todos os talhões':'Selecione uma fazenda'}
  async function load(){
    const token=++requestId,target=$('#borer-content');if(!target)return;
    if(!from||!to||from>to){target.innerHTML='<section class="card">Confira as datas do período.</section>';return}
    const templates=borerTemplates(state.templates);
    if(!templates.length){target.innerHTML='<section class="card borer-empty"><h2>Operação ainda não publicada</h2><p>Publique “Infestação Final – Broca do Colmo” no painel admin. Depois, as coletas sincronizadas aparecerão aqui.</p></section>';$('#borer-updated').textContent='Aguardando publicação';return}
    target.innerHTML='<section class="card">Carregando análises…</section>';
    try{
      const start=new Date(`${from}T00:00:00`).toISOString(),end=new Date(new Date(`${to}T00:00:00`).getTime()+86400000).toISOString();
      const ids=templates.map(t=>t.id).join(',');
      const [collections,fields,farms,fronts]=await Promise.all([
        selectAll('collections',`select=id,field_id,front_id,operation_template_id,measured_at,measurements,results&operation_template_id=in.(${ids})&measured_at=gte.${encodeURIComponent(start)}&measured_at=lt.${encodeURIComponent(end)}&order=measured_at.desc`),
        selectAll('fields','select=id,farm_id,name'),selectAll('farms','select=id,name'),selectAll('fronts','select=id,name')
      ]);
      if(token!==requestId||state.view!=='borerDashboard')return;
      catalog={fields,farms,fronts};
      rows=collections.map(row=>parseBorer(row,templates.find(t=>t.id===row.operation_template_id),fields.find(f=>f.id===row.field_id)?.farm_id)).filter(Boolean);
      fill('farm',uniqueByNumber(farms));fillFields();fill('front',fronts);
      $('#borer-updated').textContent=`Atualizado em ${new Date().toLocaleString('pt-BR')}`;
      filter();
    }catch(error){target.innerHTML=`<section class="card">${esc(error.message)}</section>`;toast(error.message)}
  }
  function filter(){if(!catalog)return;const farm=$('#borer-farm').value,field=$('#borer-field').value,front=$('#borer-front').value;draw(rows.filter(r=>matchesLocation(r.field_id,farm,field,catalog.fields,catalog.farms)&&(!front||r.front_id===front)))}
  function draw(filtered){
    const data=summarizeBorer(filtered,id=>label(catalog.fronts,id),id=>label(catalog.farms,id));
    const {overall,fronts,farms,months,heat}=data;
    const worst=farms[0];
    const kpi=(name,value,caption,kind='')=>`<div class="harvest-kpi ${kind}"><span>${name}</span><strong>${value}</strong><small>${caption}</small></div>`;
    const max=Math.max(BORER_LIMIT,...fronts.map(x=>x.incidence||0))*1.12;
    const frontBars=fronts.map(f=>`<div class="harvest-chart-col" title="${esc(f.name)} · ${whole(f.analyses)} análises"><b>${fmt(f.incidence)}%</b><div class="harvest-chart-track"><div class="harvest-chart-fill ${tone(f.incidence)}" style="height:${Math.max(2,(f.incidence||0)/max*100)}%"></div></div><span>${esc(f.name)}</span></div>`).join('');
    const farmMax=Math.max(1,...farms.map(f=>f.incidence||0));
    const farmBars=farms.map(f=>`<div class="harvest-horizontal-row"><b title="${esc(f.name)}">${esc(f.name)}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill ${tone(f.incidence)}" style="width:${(f.incidence||0)/farmMax*100}%"></div></div><strong>${fmt(f.incidence)}%</strong></div>`).join('');
    const totalBored=overall.bored||1;
    const participation=fronts.slice().sort((a,b)=>b.bored-a.bored).map(f=>`<div class="harvest-horizontal-row"><b>${esc(f.name)}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill good" style="width:${f.bored/totalBored*100}%"></div></div><strong>${fmt(f.bored/totalBored*100)}%</strong></div>`).join('');
    const details=filtered.map(r=>`<tr><td>${esc(date(r.measured_at))}</td><td>${esc(label(catalog.fronts,r.front_id))}</td><td>${esc(label(catalog.farms,r.farm_id))}</td><td>${esc(label(catalog.fields,r.field_id))}</td><td>${whole(r.canes)}</td><td>${whole(r.internodes)}</td><td>${whole(r.bored)}</td><td><span class="harvest-status ${tone(r.incidence)}">${fmt(r.incidence)}%</span></td></tr>`).join('');
    const heatHeader=months.map(m=>`<th>${esc(m.slice(5))}/${esc(m.slice(0,4))}</th>`).join('');
    const heatRows=heat.map(item=>`<tr><th>${esc(item.front.name)}</th>${item.values.map(v=>`<td><span class="borer-heat-cell ${v.analyses?tone(v.incidence):'empty'}" title="${v.analyses} análises · ${whole(v.bored)} brocados · ${whole(v.internodes)} avaliados">${v.analyses?`${fmt(v.incidence)}%`:'—'}</span></td>`).join('')}</tr>`).join('');
    const insight=overall.analyses?`<div><span>LEITURA EXECUTIVA</span><h3>${overall.incidence>BORER_LIMIT?'Incidência acima do limite':'Operação dentro do critério de 3%'}</h3><p>Incidência ponderada de ${fmt(overall.incidence)}% em ${whole(overall.analyses)} avaliações.</p></div><div><span>MAIOR INCIDÊNCIA POR FAZENDA</span><b>${esc(worst?.name||'—')} · ${fmt(worst?.incidence)}%</b></div><div><span>BASE DA INCIDÊNCIA</span><b>${whole(overall.bored)} brocados ÷ ${whole(overall.internodes)} avaliados</b></div><div><span>AÇÃO SUGERIDA</span><b>${overall.incidence>BORER_LIMIT?'Priorizar as fazendas e frentes em alerta.':'Continuar o monitoramento nos próximos pontos.'}</b></div>`:`<div><span>LEITURA EXECUTIVA</span><h3>Aguardando a primeira análise</h3><p>Depois de salvar e sincronizar a primeira avaliação de broca, os indicadores aparecerão aqui.</p></div>`;
    $('#borer-content').innerHTML=`<div class="harvest-kpis borer-kpis">${kpi('Análises',whole(overall.analyses),'Avaliações completas')}${kpi('Canas avaliadas',whole(overall.canes),'Cobertura da inspeção')}${kpi('Entrenós avaliados',whole(overall.internodes),'Base da incidência')}${kpi('Entrenós brocados',whole(overall.bored),'Ocorrências encontradas')}${kpi('Incidência ponderada',overall.incidence==null?'—':`${fmt(overall.incidence)}%`,'Brocados ÷ avaliados',tone(overall.incidence))}${kpi('Fazendas monitoradas',whole(farms.length),'No período selecionado')}</div><section class="harvest-insight ${overall.incidence>BORER_LIMIT?'alert':''}">${insight}</section><div class="harvest-panels borer-panels"><section class="card harvest-panel harvest-main-chart"><h3>Incidência consolidada por frente</h3><p>Entrenós brocados ÷ avaliados · acima de 3% em vermelho.</p><div class="harvest-chart" style="--limit-y:${BORER_LIMIT/max*210}px"><div class="harvest-chart-limit"><span>Limite ${fmt(BORER_LIMIT)}%</span></div>${frontBars||'<div class="harvest-empty">Sem análises neste período</div>'}</div></section><section class="card harvest-panel"><h3>Incidência por fazenda</h3><p>Ranking ponderado no recorte selecionado.</p>${farmBars||'<p>Sem análises</p>'}</section><section class="card harvest-panel"><h3>Participação dos brocados por frente</h3><p>Percentual do total de entrenós brocados.</p>${overall.bored?participation:'<p>Sem entrenós brocados no período.</p>'}</section><section class="card harvest-panel borer-inspections"><h3>Detalhamento das inspeções</h3><p>Uma linha por avaliação completa.</p><div class="harvest-table-scroll"><table><thead><tr><th>Data</th><th>Frente</th><th>Fazenda</th><th>Talhão</th><th>Canas</th><th>Entrenós</th><th>Brocados</th><th>Incidência</th></tr></thead><tbody>${details||'<tr><td colspan="8">Nenhuma análise sincronizada neste período.</td></tr>'}</tbody></table></div></section></div><section class="card harvest-panel borer-heat-panel"><h3>Mapa de cor por frente e mês</h3><p>Incidência ponderada em cada combinação de frente e mês.</p><div class="harvest-table-scroll"><table class="borer-heat-table"><thead><tr><th>Frente</th>${heatHeader}</tr></thead><tbody>${heatRows||'<tr><td>Nenhuma análise no período.</td></tr>'}</tbody></table></div></section><p class="harvest-method">Metodologia: soma dos entrenós brocados ÷ soma dos entrenós avaliados × 100. Avaliações sem os três campos numéricos válidos ficam fora dos indicadores.</p>`;
  }
  return {render};
}
