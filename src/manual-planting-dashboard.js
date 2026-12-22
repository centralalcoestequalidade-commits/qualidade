import {manualTemplates,MANUAL_METRICS,parseManual,summarizeManual} from './manual-planting-data.js';
import {uniqueByNumber,fieldsForFarm,matchesLocation} from './dashboard-location.js';

export function createManualPlantingDashboard({state,shell,selectAll,esc,toast}){
  const $=s=>document.querySelector(s),today=()=>new Date().toLocaleDateString('en-CA');
  let from=`${new Date().getFullYear()}-01-01`,to=today(),rows=[],catalog=null,requestId=0,metricKey='parallel';
  const fmt=n=>n==null?'—':new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
  const whole=n=>new Intl.NumberFormat('pt-BR').format(n);
  const lookup=(items,id)=>items.find(x=>x.id===id)?.name||'—';
  const options=(items,selected)=>items.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(x.name)}</option>`).join('');
  function render(){
    if(!['admin','viewer'].includes(state.profile?.role)){state.view='home';return}
    shell('Plantio manual','DASHBOARD / PLANTIO',`<div class="harvest-dashboard manual-dashboard"><div class="harvest-banner"><div><span>QUALIDADE DO PLANTIO</span><h2>Monitor de Plantio Manual</h2><p>Paralelismo · profundidade · altura de cobrição · gemas viáveis</p></div><div class="harvest-banner-meta"><span id="manual-updated">Carregando dados…</span><button type="button" class="secondary" id="manual-refresh">Atualizar</button></div></div><section class="card harvest-filters"><label><span>De</span><input type="date" id="manual-from" value="${from}"></label><label><span>Até</span><input type="date" id="manual-to" value="${to}"></label><label><span>Fazenda</span><select id="manual-farm"><option value="">Todas as fazendas</option></select></label><label><span>Talhão</span><select id="manual-field"><option value="">Selecione uma fazenda</option></select></label><button type="button" class="secondary" id="manual-clear">Limpar filtros</button></section><div id="manual-content" aria-live="polite"><section class="card">Carregando análises…</section></div></div>`);
    $('#manual-from').onchange=e=>{from=e.target.value;load()};$('#manual-to').onchange=e=>{to=e.target.value;load()};$('#manual-refresh').onclick=load;
    $('#manual-clear').onclick=()=>{from=`${new Date().getFullYear()}-01-01`;to=today();$('#manual-from').value=from;$('#manual-to').value=to;$('#manual-farm').value='';fillFields();load()};
    $('#manual-farm').onchange=()=>{fillFields();filter()};$('#manual-field').onchange=filter;load();
  }
  function fill(id,items){const el=$(`#manual-${id}`),selected=el.value;el.innerHTML=el.options[0].outerHTML+options(items,selected);el.value=items.some(x=>x.id===selected)?selected:''}
  function fillFields(){if(!catalog)return;const farm=$('#manual-farm').value;fill('field',fieldsForFarm(catalog.fields,catalog.farms,farm));$('#manual-field').disabled=!farm;$('#manual-field').options[0].textContent=farm?'Todos os talhões':'Selecione uma fazenda'}
  async function load(){
    const token=++requestId,target=$('#manual-content');if(!target)return;
    if(!from||!to||from>to){target.innerHTML='<section class="card">Confira as datas do período.</section>';return}
    const templates=manualTemplates(state.templates);if(!templates.length){target.innerHTML='<section class="card"><h2>Plantio manual ainda não publicado</h2><p>Publique as avaliações no painel admin para acompanhar as medições.</p></section>';return}
    target.innerHTML='<section class="card">Carregando análises…</section>';
    try{
      const start=new Date(`${from}T00:00:00`).toISOString(),end=new Date(new Date(`${to}T00:00:00`).getTime()+86400000).toISOString(),ids=templates.map(t=>t.id).join(',');
      const [collections,fields,farms]=await Promise.all([selectAll('collections',`select=id,field_id,operation_template_id,measured_at,measurements,results&operation_template_id=in.(${ids})&measured_at=gte.${encodeURIComponent(start)}&measured_at=lt.${encodeURIComponent(end)}&order=measured_at.desc`),selectAll('fields','select=id,farm_id,name'),selectAll('farms','select=id,name')]);
      if(token!==requestId||state.view!=='manualPlantingDashboard')return;
      catalog={fields,farms};rows=collections.map(r=>parseManual(r,templates.find(t=>t.id===r.operation_template_id),fields.find(f=>f.id===r.field_id)?.farm_id));
      fill('farm',uniqueByNumber(farms));fillFields();$('#manual-updated').textContent=`Atualizado em ${new Date().toLocaleString('pt-BR')}`;filter();
    }catch(error){target.innerHTML=`<section class="card">${esc(error.message)}</section>`;toast(error.message)}
  }
  function filter(){if(!catalog)return;const farm=$('#manual-farm').value,field=$('#manual-field').value;draw(rows.filter(r=>matchesLocation(r.field_id,farm,field,catalog.fields,catalog.farms)))}
  function draw(filtered){
    const selected=MANUAL_METRICS.find(m=>m.key===metricKey)||MANUAL_METRICS[0],data=summarizeManual(filtered,selected);
    const cards=MANUAL_METRICS.map(m=>{const s=summarizeManual(filtered,m);return `<section class="card manual-metric"><h3>${esc(m.label)}</h3><strong class="${s.percent!=null&&s.percent<100?'bad':'good'}">${fmt(s.mean)}${s.mean==null?'':` ${m.unit}`}</strong><small>Dentro ${s.percent==null?'—':`${fmt(s.percent)}%`} (${whole(s.inside)}/${whole(s.count)}) · Fora ${whole(s.outside)} · faixa ${m.min} a ${m.max} ${m.unit}</small></section>`}).join('');
    const measured=filtered.filter(r=>r.values[selected.key]!=null),months=[...new Set(measured.map(r=>r.measured_at.slice(0,7)))].sort(),byMonth=months.map(month=>({name:month,...summarizeManual(measured.filter(r=>r.measured_at.startsWith(month)),selected)}));
    const farmIds=[...new Set(measured.map(r=>r.farm_id))],byFarm=farmIds.map(id=>({name:lookup(catalog.farms,id),...summarizeManual(measured.filter(r=>r.farm_id===id),selected)})).sort((a,b)=>a.percent-b.percent);
    const bars=byMonth.map(m=>`<div class="harvest-chart-col" title="${esc(m.name)} · ${whole(m.count)} avaliações"><b>${fmt(m.percent)}%</b><div class="harvest-chart-track"><div class="harvest-chart-fill" style="height:210px;background:linear-gradient(to top,#30b4b9 0 ${m.percent}%,#e96a78 ${m.percent}% 100%)"></div></div><span>${esc(m.name.slice(5))}/${esc(m.name.slice(2,4))}</span></div>`).join('');
    const farmBars=byFarm.map(f=>`<div class="harvest-horizontal-row"><b>${esc(f.name)}</b><div class="harvest-horizontal-track"><div class="harvest-horizontal-fill" style="width:100%;background:linear-gradient(to right,#30b4b9 0 ${f.percent}%,#e96a78 ${f.percent}% 100%)"></div></div><strong>${fmt(f.percent)}%</strong></div>`).join('');
    const details=measured.map(r=>{const value=r.values[selected.key],inside=value>=selected.min&&value<=selected.max;return `<tr><td>${esc(new Date(r.measured_at).toLocaleDateString('pt-BR'))}</td><td>${esc(lookup(catalog.farms,r.farm_id))}</td><td>${esc(lookup(catalog.fields,r.field_id))}</td><td>${fmt(value)} ${selected.unit}</td><td class="${inside?'good':'bad'}">${inside?'Dentro':'Fora'}</td></tr>`}).join('');
    $('#manual-content').innerHTML=`<div class="manual-metrics">${cards}</div><div class="manual-panels"><section class="card harvest-panel"><h3>Conformidade ao longo do tempo</h3><p>${esc(selected.label)} · faixa ${selected.min} a ${selected.max} ${selected.unit} · percentual de avaliações dentro do padrão.</p><div class="harvest-chart">${bars||'<div class="harvest-empty">Sem avaliações com valor</div>'}</div></section><section class="card harvest-panel"><h3>Indicadores por fazenda</h3><p>Escolha o indicador para os gráficos e o detalhamento.</p><select id="manual-metric-choice" aria-label="Indicador">${MANUAL_METRICS.map(m=>`<option value="${m.key}" ${m.key===selected.key?'selected':''}>${esc(m.label)} · ${m.min} a ${m.max} ${m.unit}</option>`).join('')}</select><div class="manual-farm-list">${farmBars||'<p>Sem avaliações com valor</p>'}</div></section></div><section class="card harvest-panel manual-details"><h3>Detalhamento das avaliações</h3><p>${esc(selected.label)} · ${whole(data.count)} avaliações com valor.</p><div class="harvest-table-scroll"><table><thead><tr><th>Data</th><th>Fazenda</th><th>Talhão</th><th>${esc(selected.label)}</th><th>Status</th></tr></thead><tbody>${details||'<tr><td colspan="5">Sem avaliações com valor no período.</td></tr>'}</tbody></table></div></section><p class="harvest-method">Metodologia: cada avaliação com valor entra uma vez no indicador; quando há várias leituras na avaliação, usa-se a média delas. Percentual dentro = avaliações na faixa ÷ avaliações com valor × 100. Faixas conforme a referência enviada.</p>`;
    $('#manual-metric-choice').onchange=e=>{metricKey=e.target.value;draw(filtered)};
  }
  return {render};
}
