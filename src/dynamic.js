import {evaluate,validateFormula} from './expression.js';
import {newSafraDraft,isSafraTemplate} from './safra-template.js';

export function createDynamicUi(api){
  const {state,shell,esc,fmt,toast,selectHtml,render,queuePut,syncQueue,currentSession,select,insert,upsert,update}=api;
  const fmt2=n=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
  const $=s=>document.querySelector(s);
  const contexts={front_id:['Frente','fronts'],shift_id:['Turno','shifts'],harvester_id:['Colhedora','harvesters'],implement_id:['Implemento','implements']};
  const blank=()=>({operation_key:crypto.randomUUID(),version:1,module:'Qualidade',name:'',group_name:'',status:'draft',context_fields:[],input_fields:[],calculated_fields:[]});
  const current=()=>state.activeTemplate;
  const pointCount=t=>Number(t?.context_fields?.find(x=>/^points:\d+$/.test(x))?.split(':')[1]||0);
  const published=()=>{const byOperation=new Map();for(const t of state.templates.filter(x=>x.status!=='draft')){const key=`${t.operation_key}:${t.name.trim().toLocaleLowerCase('pt-BR')}`;const previous=byOperation.get(key);if(!previous||t.version>previous.version)byOperation.set(key,t)}return [...byOperation.values()].filter(t=>t.status==='published').sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))};
  const code=label=>label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
  const operationIcon=item=>{const name=code(item.name);if(name.includes('broca'))return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5 7 3M15 5l2-2M7 12H3m4 4-3 2m13-6h4m-4 4 3 2M9 8c0-2 1-3 3-3s3 1 3 3v2H9V8Zm-2 4c0-2 2-3 5-3s5 1 5 3v4a5 5 0 0 1-10 0v-4Zm5-3v11"/></svg>';if(name.includes('herbicida')||name.includes('adubacao'))return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg>';if(name.includes('plantio')||name.includes('mudas'))return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21V11m0 4c-5 0-7-3-7-7 4 0 7 2 7 7Zm0-3c0-5 3-7 7-7 0 4-2 7-7 7ZM5 21h14"/></svg>';if(item.group)return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>';return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8l3 3v15H5V6l3-3Zm0 0v4h8V3M8 13h8m-8 4h6"/></svg>'};

  const groupNeedsFront=()=>published().some(t=>t.group_name?.trim().toLocaleLowerCase('pt-BR')===state.groupName?.toLocaleLowerCase('pt-BR')&&t.context_fields.includes('front_id'));
  const groupTemplates=()=>published().filter(t=>t.group_name?.trim().toLocaleLowerCase('pt-BR')===state.groupName?.toLocaleLowerCase('pt-BR'));
  const groupContextKeys=()=>Object.keys(contexts).filter(key=>groupTemplates().some(t=>t.context_fields.includes(`group:${key}`)));
  const groupChoiceFields=()=>groupTemplates().flatMap(t=>t.input_fields.filter(f=>f.before_group&&f.type==='choice').map(f=>({template:t,field:f})));
  const groupHasSetup=()=>groupNeedsFront()||groupContextKeys().length>0||groupChoiceFields().length>0;
  const pendingContexts=t=>t.context_fields.filter(key=>contexts[key]&&!(t.group_name&&state.dynamicContext?.[key]));
  const groupChoiceKey=(t,f)=>`group_choice_${t.operation_key}_${f.key}`;
  async function reload(){state.templates=await select('operation_templates','select=*&order=name,version.desc')}

  const operationKey=t=>t?`${t.operation_key}:${t.name.trim().toLocaleLowerCase('pt-BR')}`:'safra';
  let orderSaving=false;
  async function syncOrder(){
    if(orderSaving||!state.orderDirty||!navigator.onLine||!currentSession())return;
    orderSaving=true;
    const uid=currentSession().user.id;
    while(state.orderDirty&&navigator.onLine){
      const snapshot=[...state.operationOrder];
      try{await upsert('operation_preferences',{user_id:uid,order_keys:snapshot,updated_at:new Date().toISOString()},'user_id');if(JSON.stringify(snapshot)===JSON.stringify(state.operationOrder)){state.orderDirty=false;localStorage.removeItem(`cq-operation-order-dirty:${uid}`)}}
      catch(err){toast(`Ordem salva neste aparelho. Falha ao sincronizar: ${err.message}`);break}
    }
    orderSaving=false;
  }
  function renderPicker(){
    const items=[{key:'safra',name:'Perdas na Colheita – Safra',detail:'Formulário atual · 3 resultados',template:null}];
    const groups=new Map();
    for(const t of published()){
      if(isSafraTemplate(t)){const legacy=items.findIndex(item=>item.key==='safra');if(legacy>=0)items.splice(legacy,1)}
      if(t.group_name?.trim()){
        const name=t.group_name.trim(),key=`group:${code(name)}`;
        if(!groups.has(key))groups.set(key,{key,name,detail:'Escolha a avaliação',group:name});
      }else items.push({key:operationKey(t),name:t.name,detail:`Versão ${t.version} · ${t.input_fields.length} campos`,template:t});
    }
    const safraGroup=groups.get(`group:${code('Perdas na Colheita – Safra')}`);
    if(safraGroup){const index=items.findIndex(item=>item.key==='safra');if(index>=0)items.splice(index,1)}
    items.push(...groups.values());
    const positions=new Map((state.operationOrder||[]).map((key,i)=>[key,i]));
    items.sort((a,b)=>(positions.get(a.key)??Number.MAX_SAFE_INTEGER)-(positions.get(b.key)??Number.MAX_SAFE_INTEGER));
    shell('Selecionar operação','PASSO 02 DE 03',`<div class="narrow operation-pick"><button class="back" id="back">← Voltar</button><section class="card operation-pick-card"><div class="operation-list-head"><div><div class="section-num">QUALIDADE AGRÍCOLA</div><h2>Escolha o monitoramento</h2><p class="muted">Selecione a operação que será realizada neste talhão.</p></div><button class="secondary" id="reorder-toggle">${state.reorderOperations?'Concluir':'Organizar'}</button></div><label class="operation-search"><span class="sr-only">Buscar operação</span><input id="operation-search" type="search" placeholder="Buscar operação" autocomplete="off"></label><div class="operation-list" id="operation-list">${items.map((item,i)=>`<div class="operation-sort-row" data-operation-name="${esc(item.name.toLocaleLowerCase('pt-BR'))}"><button class="operation-option" ${item.template?`data-template="${item.template.id}"`:item.group?`data-group="${esc(item.group)}"`:'data-safra'}><span class="operation-icon" aria-hidden="true">${operationIcon(item)}</span><span class="operation-copy"><b>${esc(item.name)}</b><small>${esc(item.detail)}</small></span><span class="operation-chevron" aria-hidden="true">›</span></button>${state.reorderOperations?`<div class="operation-move"><button type="button" data-move="${i}" data-direction="-1" aria-label="Mover ${esc(item.name)} para cima" ${i===0?'disabled':''}>↑</button><button type="button" data-move="${i}" data-direction="1" aria-label="Mover ${esc(item.name)} para baixo" ${i===items.length-1?'disabled':''}>↓</button></div>`:''}</div>`).join('')}</div><p class="operation-empty" id="operation-empty" hidden>Nenhuma operação encontrada.</p></section></div>`);
    $('#back').onclick=()=>{state.view='home';render()};
    $('#reorder-toggle').onclick=()=>{state.reorderOperations=!state.reorderOperations;render()};
    $('#operation-search').oninput=e=>{const query=e.target.value.trim().toLocaleLowerCase('pt-BR');let shown=0;document.querySelectorAll('[data-operation-name]').forEach(row=>{row.hidden=Boolean(query)&&!row.dataset.operationName.includes(query);if(!row.hidden)shown++});$('#operation-empty').hidden=shown>0};
    const safraButton=$('[data-safra]');if(safraButton)safraButton.onclick=()=>{state.view='setup';render()};
    document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{state.groupName=b.dataset.group;state.dynamicContext={};state.view=groupHasSetup()?'groupSetup':'groupOptions';render()});
    document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>{state.activeTemplate=state.templates.find(t=>t.id===b.dataset.template);state.dynamicValues={};state.dynamicResults=null;state.dynamicPoint=1;state.view='dynSetup';render()});
    document.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const from=Number(b.dataset.move),to=from+Number(b.dataset.direction);[items[from],items[to]]=[items[to],items[from]];state.operationOrder=items.map(item=>item.key);const uid=currentSession().user.id;localStorage.setItem(`cq-operation-order:${uid}`,JSON.stringify(state.operationOrder));localStorage.setItem(`cq-operation-order-dirty:${uid}`,'1');state.orderDirty=true;render();syncOrder()});
  }
  function renderGroupSetup(){
    const productFields=groupChoiceFields();
    const contextKeys=[...new Set([...(groupNeedsFront()?['front_id']:[]),...groupContextKeys()])];
    const contextSelects=contextKeys.map(key=>{const [label,table]=contexts[key];return selectHtml(key,label,state[table],state.dynamicContext?.[key]||'')}).join('');
    const productSelects=productFields.map(({template,field})=>{const key=groupChoiceKey(template,field),selected=state.dynamicContext?.[key]||'';return `<label class="field"><span>${esc(field.label)}${field.required?' *':''}</span><select name="${esc(key)}" ${field.required?'required':''}><option value="">Selecione</option>${field.options.map(option=>`<option value="${esc(option)}" ${selected===option?'selected':''}>${esc(option)}</option>`).join('')}</select></label>`}).join('');
    shell(state.groupName,'PASSO 02 DE 03',`<div class="narrow"><button class="back" id="back">← Operações</button><section class="card"><div class="section-num">PREPARAR A COLETA</div><h2>${productFields.length?'Escolha os produtos':contextKeys.includes('implement_id')?'Escolha o implemento':'Qual frente será monitorada?'}</h2><form id="group-front">${contextSelects}${productSelects}<button class="primary full" type="submit">Avançar →</button></form></section></div>`);
    $('#back').onclick=()=>{state.view='operationPick';render()};
    $('#group-front').onsubmit=e=>{e.preventDefault();state.dynamicContext=Object.fromEntries(new FormData(e.target));state.view='groupOptions';render()};
  }
  function renderGroupOptions(){
    const choices=groupTemplates();
    const selections=groupChoiceFields().map(({template,field})=>`<span>${esc(field.label)}: <b>${esc(state.dynamicContext?.[groupChoiceKey(template,field)]||'—')}</b></span>`).join(' · ');
    const legacySafra=code(state.groupName)===code('Perdas na Colheita – Safra')&&!published().some(isSafraTemplate);
    shell(state.groupName,'PASSO 02 DE 03',`<div class="narrow"><button class="back" id="back">← ${groupHasSetup()?'Alterar seleção':'Operações'}</button><section class="card"><div class="section-num">AVALIAÇÃO</div><h2>O que será medido?</h2>${selections?`<p class="muted">${selections}</p>`:''}<div class="operation-list">${legacySafra?'<button class="operation-option" id="group-legacy-safra"><b>Perdas na Colheita – Safra</b><span>Formulário atual</span></button>':''}${choices.map(t=>`<button class="operation-option" data-group-template="${t.id}"><b>${esc(t.name)}</b><span>Versão ${t.version}</span></button>`).join('')}</div></section></div>`);
    $('#back').onclick=()=>{state.view=groupHasSetup()?'groupSetup':'operationPick';render()};
    if(legacySafra)$('#group-legacy-safra').onclick=()=>{if(state.dynamicContext?.front_id)state.context.front_id=state.dynamicContext.front_id;state.view='setup';render()};
    document.querySelectorAll('[data-group-template]').forEach(b=>b.onclick=()=>{const t=choices.find(x=>x.id===b.dataset.groupTemplate);state.activeTemplate=t;state.dynamicValues={};state.dynamicResults=null;state.dynamicPoint=1;state.view=pendingContexts(t).length?'dynSetup':'dynForm';render()});
  }

  function addAdminButton(){
    const target=$('#catalog-form')?.closest('.card');if(!target)return;
    target.insertAdjacentHTML('beforebegin',`<section class="card builder-entry"><div><div class="section-num">FORMULÁRIOS</div><h2>Operações configuráveis</h2><p class="muted">Crie campos, cálculos e publique sem alterar o código.</p></div><button class="primary" id="open-builder">Gerenciar operações →</button></section>`);
    $('#open-builder').onclick=()=>{state.view='builder';state.draft=null;render()};
  }

  function renderBuilder(){
    if(state.profile?.role!=='admin'){state.view='home';return render()}
    if(!state.draft){state.builderEditField=null;state.builderEditFormula=null;return renderBuilderList()}
    renderBuilderEditor();
  }
  function renderBuilderList(){
    const listed=state.templates.filter(t=>t.status!=='archived');
    const grouped=new Map(),standalone=[];
    for(const t of listed){
      if(t.group_name?.trim()){
        const key=code(t.group_name.trim());
        if(!grouped.has(key))grouped.set(key,{name:t.group_name.trim(),templates:[]});
        grouped.get(key).templates.push(t);
      }else standalone.push(t);
    }
    const row=t=>`<div class="template-row"><div><b>${esc(t.name)}</b><small>v${t.version} · ${t.status==='published'?'Publicada':'Rascunho'}</small></div><div class="template-actions"><button class="secondary" data-open="${t.id}">Editar</button><button class="text-btn" data-copy="${t.id}">Duplicar</button><button class="text-btn danger" data-retire="${t.id}">Retirar</button></div></div>`;
    const groupCards=[...grouped.entries()].sort((a,b)=>a[1].name.localeCompare(b[1].name,'pt-BR')).map(([key,group])=>`<details class="template-group" data-admin-group="${esc(key)}" ${state.adminOpenGroup===key?'open':''}><summary><span>${esc(group.name)}</span><small>${group.templates.length} ${group.templates.length===1?'formulário':'formulários'}</small></summary><div class="template-group-body">${group.templates.map(row).join('')}</div></details>`).join('');
    shell('Operações e formulários','ADMIN / METODOLOGIAS',`<div class="narrow"><button class="back" id="back">← Painel admin</button><section class="card"><div class="section-num">CRIAR</div><h2>Nova operação</h2><p class="muted">Defina os campos e cálculos; publique quando estiver pronta.</p><button class="primary" id="new">Criar operação →</button></section><section class="card"><div class="section-num">EXISTENTES</div><h2>Formulários</h2><p class="muted">Abra uma operação principal para escolher o formulário que deseja editar.</p>${groupCards}${standalone.map(row).join('')}${listed.length?'':'<p class="muted">Nenhuma operação configurável ainda.</p>'}</section></div>`);
    $('#back').onclick=()=>{state.view='admin';render()};
    $('#new').onclick=()=>{state.draft=blank();render()};
    if(!state.templates.some(isSafraTemplate)){
      $('#new').insertAdjacentHTML('afterend','<button type="button" class="secondary" id="new-safra" style="margin-left:10px">Preparar Perdas na Colheita – Safra</button>');
      $('#new-safra').onclick=()=>{state.draft=newSafraDraft();render()};
    }
    document.querySelectorAll('[data-admin-group]').forEach(el=>el.ontoggle=()=>{state.adminOpenGroup=el.open?el.dataset.adminGroup:null});
    document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{const t=state.templates.find(x=>x.id===b.dataset.open);if(t.status==='published'){const newer=state.templates.filter(x=>x.operation_key===t.operation_key);const version=Math.max(...newer.map(x=>x.version))+1;state.draft={...structuredClone(t),id:undefined,version,status:'draft'};toast('Edição aberta. Ao publicar, ela será uma nova versão; as coletas antigas ficam preservadas.')}else state.draft=structuredClone(t);render()});
    document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{const t=state.templates.find(x=>x.id===b.dataset.copy);state.draft={...structuredClone(t),id:undefined,operation_key:crypto.randomUUID(),version:1,status:'draft',name:`Cópia de ${t.name}`};render();toast('Cópia aberta como nova operação. Renomeie antes de publicar.')});
    document.querySelectorAll('[data-retire]').forEach(b=>b.onclick=async()=>{const t=state.templates.find(x=>x.id===b.dataset.retire);if(!confirm(`Retirar ${t.name} v${t.version} da coleta? Os registros antigos serão preservados.`))return;b.disabled=true;try{await update('operation_templates',t.id,{status:'archived'});await reload();render();toast('Formulário retirado da coleta.')}catch(err){b.disabled=false;toast(err.message)}});
  }
  function optionsText(f){return f.type==='sample_series'?String(f.options.count):f.type==='series'?f.options.min!=null?`${f.options.count};${f.options.min};${f.options.max}`:`${f.options.count};${f.options.threshold}`:f.type==='numeric_choice'?f.options.map(x=>`${x.label}=${x.value}`).join('; '):f.type==='choice'?f.options.join(', '):''}
  function parseOptions(type,raw){if(type==='sample_series'){const count=Number(raw.trim());if(!Number.isInteger(count)||count<1||count>200)throw new Error('Informe a quantidade máxima de amostras, por exemplo 100.');return {count}}if(type==='series'){const parts=raw.split(';').map(x=>x.trim()),count=Number(parts[0]);const limits=parts.slice(1).map(x=>Number(x.replace(',','.')));if(![2,3].includes(parts.length)||!Number.isInteger(count)||count<2||count>200||limits.some(x=>!Number.isFinite(x)||x<0)||parts.some(x=>!x))throw new Error('Use 30;10 (até 10 cm) ou 150;25;45 (faixa de 25 a 45 cm).');if(parts.length===3){if(limits[0]>limits[1])throw new Error('O limite inicial deve ser menor que o final.');return {count,min:limits[0],max:limits[1],threshold:limits[1]}}return {count,threshold:limits[0]}}if(type==='choice'){const options=raw.split(',').map(x=>x.trim()).filter(Boolean);if(options.length<2)throw new Error('Informe pelo menos duas opções.');return options}if(type==='numeric_choice'){const options=raw.split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const [label,value]=x.split('=').map(y=>y.trim());if(!label||!/^\d+(?:[.,]\d+)?$/.test(value||''))throw new Error('Use o formato 1,5 m=1.5; 1,4 m=1.4.');return {label,value:value.replace(',','.')}});if(options.length<2)throw new Error('Informe pelo menos duas opções.');return options}return []}
  function fieldRows(d){return d.input_fields.map((f,i)=>state.builderEditField===i?`<form class="field-edit" data-index="${i}"><div class="grid2"><label class="field"><span>Nome do campo</span><input name="label" required maxlength="100" value="${esc(f.label)}"></label><label class="field"><span>Tipo</span><select name="type">${[['number','Número'],['text','Texto'],['choice','Escolha'],['numeric_choice','Escolha numérica'],['series','Sequência de pontos'],['sample_series','Qualidade de mudas (4 campos por amostra)']].map(([key,label])=>`<option value="${key}" ${f.type===key?'selected':''}>${label}</option>`).join('')}</select></label></div><label class="field"><span>Opções / configuração</span><input name="options" value="${esc(optionsText(f))}" placeholder="Escolha: 1,5=6666; 1,4=7142 | Pontos: 30;10 ou 150;25;45 | Mudas: 100"></label><label class="field"><span>Valor sugerido</span><input name="default_value" value="${esc(f.default_value||'')}"></label><label class="check-row"><input type="checkbox" name="required" ${f.required?'checked':''}> Obrigatório</label><label class="check-row"><input type="checkbox" name="before_group" ${f.before_group?'checked':''}> Selecionar antes das avaliações (campo Escolha)</label><div class="field-edit-actions"><button class="secondary" type="submit">Salvar campo</button><button class="text-btn" type="button" data-cancel-field>Cancelar</button></div></form>`:`<div class="builder-row"><div><b>${esc(f.label)}</b><small>${esc(f.key)} · ${{number:'Número',choice:'Escolha',numeric_choice:'Escolha numérica',series:'Sequência de pontos',sample_series:'Qualidade de mudas (4 campos por amostra)',text:'Texto'}[f.type]||f.type}${f.required?' · obrigatório':''}${f.before_group?' · antes das avaliações':''}${f.default_value?' · padrão '+esc(f.default_value):''}</small></div><div class="field-row-actions"><button class="text-btn" data-edit-field="${i}">Editar</button><button class="text-btn danger" data-remove-field="${i}">Remover</button></div></div>`).join('')}
  function formulaRows(d){return d.calculated_fields.map((f,i)=>state.builderEditFormula===i?`<form class="field-edit formula-edit" data-index="${i}"><label class="field"><span>Nome do resultado</span><input name="label" required maxlength="100" value="${esc(f.label)}"></label><label class="field"><span>Fórmula</span><input name="expression" required value="${esc(f.expression)}"></label><label class="check-row"><input name="visible" type="checkbox" ${f.visible?'checked':''}> Mostrar ao coletor</label><div class="field-edit-actions"><button class="secondary" type="submit">Salvar cálculo</button><button class="text-btn" type="button" data-cancel-formula>Cancelar</button></div></form>`:`<div class="builder-row"><div><b>${esc(f.label)}</b><small>${esc(f.key)} = ${esc(f.expression)}${f.visible?' · aparece no campo':''}</small></div><div class="field-row-actions"><button class="text-btn" data-edit-formula="${i}">Editar</button><button class="text-btn danger" data-remove-formula="${i}">Remover</button></div></div>`).join('')}
  function renderBuilderEditor(){
    const d=state.draft;
    shell(d.id||d.version>1?`Editar ${d.name||'operação'}`:'Nova operação','ADMIN / EDITOR DE FORMULÁRIOS',`<div class="builder-layout"><div><button class="back" id="back">← Lista de operações</button><section class="card"><div class="section-num">01 / IDENTIFICAÇÃO</div><h2>Operação</h2><label class="field"><span>Nome da operação</span><input id="op-name" maxlength="120" value="${esc(d.name)}" placeholder="Ex.: Quebra Lombo Herbicida"></label><label class="field"><span>Operação principal (opcional)</span><input id="op-group" maxlength="120" value="${esc(d.group_name||'')}" placeholder="Ex.: Plantio mecanizado"></label><p class="hint">Use o mesmo nome nas avaliações que devem aparecer dentro desta operação.</p><label class="field"><span>Módulo</span><input id="op-module" maxlength="80" value="${esc(d.module)}"></label><p class="muted">Versão ${d.version}. Os pontos coletados mantêm a versão usada no dia.</p></section><section class="card"><div class="section-num">02 / ANTES DO PONTO</div><h2>Dados de contexto</h2><p class="muted">Marque o que o coletor deve selecionar antes de começar.</p>${Object.entries(contexts).map(([key,[label]])=>`<label class="check-row"><input type="checkbox" data-context="${key}" ${d.context_fields.includes(key)?'checked':''}> ${label}</label><label class="check-row context-before-group"><input type="checkbox" data-group-context="${key}" ${d.context_fields.includes(`group:${key}`)?'checked':''}> Selecionar ${label.toLowerCase()} antes dos botões da operação principal</label>`).join('')}</section><section class="card"><div class="section-num">03 / CAMPOS</div><h2>O que será digitado?</h2><p class="muted">Para uma medição por ponto, escolha Sequência de pontos e informe quantidade;limite. Ex.: 30;10 ou 150;25;45.</p><label class="field"><span>Quantidade de pontos na avaliação (opcional)</span><input id="point-count" type="number" min="2" max="200" step="1" value="${pointCount(d)||''}" placeholder="Ex.: 10"></label><p class="muted">Se preencher, o coletor digitará os campos abaixo em cada ponto. Os resultados finais usam a soma de cada campo numérico.</p><div class="builder-list">${fieldRows(d)||'<p class="muted">Adicione pelo menos um campo.</p>'}</div><form id="add-field" class="builder-add"><label class="field"><span>Nome do campo</span><input name="label" maxlength="100" required placeholder="Ex.: Dose recomendada"></label><div class="grid2"><label class="field"><span>Tipo</span><select name="type"><option value="number">Número</option><option value="text">Texto</option><option value="choice">Escolha</option><option value="numeric_choice">Escolha numérica</option><option value="series">Sequência de pontos</option><option value="sample_series">Qualidade de mudas (4 campos por amostra)</option></select></label><label class="field"><span>Valor sugerido</span><input name="default_value" placeholder="Opcional"></label></div><label class="field"><span>Opções / configuração</span><input name="options" placeholder="Texto: A, B | Numérica: 1,5=6666; 1,4=7142 | Pontos: 30;10 ou 150;25;45 | Mudas: 100"></label><label class="check-row"><input name="required" type="checkbox" checked> Obrigatório</label><label class="check-row"><input name="before_group" type="checkbox"> Selecionar antes das avaliações (campo Escolha)</label><button class="secondary" type="submit">+ Adicionar campo</button></form></section><section class="card"><div class="section-num">04 / CÁLCULOS</div><h2>Resultados</h2><p class="muted">Use os códigos dos campos em contas com +, −, ×, ÷ e parênteses. Para ignorar bicos zerados: <code>media_positivos(c4;c5;c6)</code>.</p><div class="builder-list">${formulaRows(d)||'<p class="muted">Nenhum cálculo. Você também pode publicar apenas para coleta.</p>'}</div><form id="add-formula" class="builder-add"><label class="field"><span>Nome do resultado</span><input name="label" maxlength="100" required placeholder="Ex.: Dose média"></label><label class="field"><span>Fórmula</span><input name="expression" required placeholder="c1+c2+c3"></label><div class="formula-help">${d.input_fields.filter(f=>f.type==='number'||f.type==='numeric_choice').map(f=>`<span>${esc(f.key)} = ${esc(f.label)}</span>`).join('')}</div><label class="check-row"><input name="visible" type="checkbox" checked> Mostrar ao coletor</label><button class="secondary" type="submit">+ Adicionar cálculo</button></form></section></div><aside class="builder-side"><section class="card"><div class="section-num">PUBLICAÇÃO</div><h2>Pronto para testar?</h2><p class="muted">Salve o rascunho. Ao publicar, a operação aparecerá na escolha do campo.</p><button class="secondary full" id="save-draft">Salvar rascunho</button><button class="primary full" id="publish" style="margin-top:10px">Publicar operação</button><p class="hint">Depois de publicar, alterações criam uma nova versão.</p></section></aside></div>`);
    $('#back').onclick=()=>{state.draft=null;render()};
    $('#op-name').oninput=e=>d.name=e.target.value;$('#op-group').oninput=e=>d.group_name=e.target.value;$('#op-module').oninput=e=>d.module=e.target.value;
    const updateContextFields=()=>{d.context_fields=[...d.context_fields.filter(x=>/^points:\d+$/.test(x)),...Object.keys(contexts).flatMap(k=>$(`[data-context="${k}"]`).checked?[k,...($(`[data-group-context="${k}"]`).checked?[`group:${k}`]:[])]:[])]};document.querySelectorAll('[data-context],[data-group-context]').forEach(x=>x.onchange=()=>{if(x.dataset.groupContext&&x.checked)$(`[data-context="${x.dataset.groupContext}"]`).checked=true;updateContextFields()});
    $('#point-count').onchange=e=>{const count=Number(e.target.value);if(e.target.value&&(!Number.isInteger(count)||count<2||count>200)){toast('Informe de 2 a 200 pontos.');e.target.value='';return}d.context_fields=d.context_fields.filter(x=>!/^points:\d+$/.test(x));if(count)d.context_fields.push(`points:${count}`)};
    $('#add-field').onsubmit=e=>{e.preventDefault();try{const v=new FormData(e.target),label=String(v.get('label')).trim(),type=v.get('type'),options=parseOptions(type,String(v.get('options')||''));if(v.has('before_group')&&(type!=='choice'||!d.group_name.trim()))throw new Error('A seleção antecipada exige um campo Escolha e uma Operação principal.');if(['series','sample_series'].includes(type)&&d.input_fields.length)throw new Error('Use a sequência como único campo deste formulário.');if(!['series','sample_series'].includes(type)&&d.input_fields.some(f=>['series','sample_series'].includes(f.type)))throw new Error('Esta operação já possui uma sequência de amostras.');const key=`c${Math.max(0,...d.input_fields.map(x=>Number(x.key.slice(1))||0))+1}`;d.input_fields.push({key,label,type,required:v.has('required'),before_group:v.has('before_group'),default_value:String(v.get('default_value')||'').trim(),options});render()}catch(err){toast(err.message)}};
    document.querySelectorAll('[data-edit-field]').forEach(b=>b.onclick=()=>{state.builderEditField=Number(b.dataset.editField);render()});
    document.querySelectorAll('[data-cancel-field]').forEach(b=>b.onclick=()=>{state.builderEditField=null;render()});
    document.querySelectorAll('.field-edit').forEach(f=>f.onsubmit=e=>{e.preventDefault();try{const v=new FormData(f),item=d.input_fields[Number(f.dataset.index)],type=v.get('type');if(v.has('before_group')&&(type!=='choice'||!d.group_name.trim()))throw new Error('A seleção antecipada exige um campo Escolha e uma Operação principal.');if(['series','sample_series'].includes(type)&&d.input_fields.length>1)throw new Error('Use a sequência como único campo deste formulário.');Object.assign(item,{label:String(v.get('label')).trim(),type,options:parseOptions(type,String(v.get('options')||'')),default_value:String(v.get('default_value')||'').trim(),required:v.has('required'),before_group:v.has('before_group')});state.builderEditField=null;render();toast('Campo atualizado no rascunho.')}catch(err){toast(err.message)}});
    $('#add-formula').onsubmit=e=>{e.preventDefault();const v=new FormData(e.target),expression=String(v.get('expression')).trim();try{validateFormula(expression,[...d.input_fields.filter(x=>x.type==='number'||x.type==='numeric_choice'),...d.calculated_fields].map(x=>x.key));const key=`r${Math.max(0,...d.calculated_fields.map(x=>Number(x.key.slice(1))||0))+1}`;d.calculated_fields.push({key,label:String(v.get('label')).trim(),expression,visible:v.has('visible')});render()}catch(err){toast(err.message)}};
    document.querySelectorAll('[data-edit-formula]').forEach(b=>b.onclick=()=>{state.builderEditFormula=Number(b.dataset.editFormula);render()});
    document.querySelectorAll('[data-cancel-formula]').forEach(b=>b.onclick=()=>{state.builderEditFormula=null;render()});
    document.querySelectorAll('.formula-edit').forEach(f=>f.onsubmit=e=>{e.preventDefault();try{const v=new FormData(f),index=Number(f.dataset.index),expression=String(v.get('expression')).trim(),keys=[...d.input_fields.filter(x=>x.type==='number'||x.type==='numeric_choice'),...d.calculated_fields.slice(0,index)].map(x=>x.key);validateFormula(expression,keys);Object.assign(d.calculated_fields[index],{label:String(v.get('label')).trim(),expression,visible:v.has('visible')});state.builderEditFormula=null;render();toast('Cálculo atualizado no rascunho.')}catch(err){toast(err.message)}});
    document.querySelectorAll('[data-remove-field]').forEach(b=>b.onclick=()=>{d.input_fields.splice(Number(b.dataset.removeField),1);render()});
    document.querySelectorAll('[data-remove-formula]').forEach(b=>b.onclick=()=>{d.calculated_fields.splice(Number(b.dataset.removeFormula),1);render()});
    $('#save-draft').onclick=()=>persist(false);$('#publish').onclick=()=>persist(true);
  }
  async function persist(publish){
    const d=state.draft;d.name=d.name.trim();d.module=d.module.trim();
    if(!d.name||!d.module)return toast('Informe o nome e o módulo.');
    if(!d.input_fields.length)return toast('Adicione pelo menos um campo.');
    if(d.input_fields.some(f=>f.before_group&&(f.type!=='choice'||!d.group_name?.trim())))return toast('A seleção antes das avaliações exige um campo Escolha e uma Operação principal.');
    if(d.context_fields.some(key=>key.startsWith('group:'))&&!d.group_name?.trim())return toast('Selecione uma Operação principal para pedir dados antes dos botões.');
    if(pointCount(d)&&d.input_fields.some(f=>!['number','numeric_choice'].includes(f.type)))return toast('Na sequência de pontos, use apenas campos Número ou Escolha numérica.');
    try{const keys=[];for(const f of d.input_fields)if(f.type==='number'||f.type==='numeric_choice')keys.push(f.key);for(const f of d.calculated_fields){validateFormula(f.expression,keys);keys.push(f.key)}
      const payload={operation_key:d.operation_key,version:d.version,module:d.module,name:d.name,group_name:d.group_name?.trim()||null,status:'draft',context_fields:d.context_fields,input_fields:d.input_fields,calculated_fields:d.calculated_fields};
      if(d.id)await update('operation_templates',d.id,payload);else{const created=await insert('operation_templates',payload);d.id=created[0].id}
      if(publish){await update('operation_templates',d.id,{status:'published'});d.status='published'}
      await reload();state.draft=null;render();toast(publish?'Operação publicada para o campo.':'Rascunho salvo.');
    }catch(err){toast(err.message)}
  }

  function renderSetup(){
    const t=current();if(!t)return renderPicker();
    const fields=pendingContexts(t).map(key=>{const [label,table]=contexts[key];return selectHtml(key,label,state[table],state.dynamicContext?.[key]||'')}).join('');
    shell('Defina a operação','PASSO 02 DE 03',`<div class="narrow"><button class="back" id="back">← Operações</button><section class="card"><div class="section-num">${esc(t.module)} / VERSÃO ${t.version}</div><h2>${esc(t.name)}</h2><form id="dyn-setup">${fields||'<p class="muted">Esta operação não exige dados adicionais antes do ponto.</p>'}<button class="primary full" type="submit">Avançar →</button></form></section></div>`);
    $('#back').onclick=()=>{state.view=t.group_name?'groupOptions':'operationPick';render()};
    $('#dyn-setup').onsubmit=e=>{e.preventDefault();state.dynamicContext={...(t.group_name?state.dynamicContext:{}),...Object.fromEntries(new FormData(e.target))};state.view='dynForm';render()};
  }
  function inputHtml(f){const value=state.dynamicValues?.[f.key]??f.default_value??'';const displayLabel=isSafraTemplate(current())?/^(Estilhaço|Tolete|Cana inteira|Toco|Ponta)\s*\(kg\)/i.test(f.label)?f.label.replace(/\(kg\)/i,'(g)'):f.label:f.label;if(f.type==='choice'||f.type==='numeric_choice')return `<label class="field"><span>${esc(displayLabel)}${f.required?' *':''}</span><select name="${esc(f.key)}" ${f.required?'required':''}><option value="">Selecione</option>${f.options.map(x=>{const option=f.type==='numeric_choice'?x:{label:x,value:x};return `<option value="${esc(option.value)}" ${String(value)===String(option.value)?'selected':''}>${esc(option.label)}</option>`}).join('')}</select></label>`;return `<label class="field"><span>${esc(displayLabel)}${f.required?' *':''}</span><input name="${esc(f.key)}" type="text" ${f.type==='number'?'inputmode="decimal"':''} value="${esc(value)}" ${f.required?'required':''}></label>`}
  function bicosForaDaFaixa(t,values,results){
    const bicos=t.input_fields.map(f=>({field:f,number:Number(/^bico\s+(\d+)/i.exec(f.label)?.[1])})).filter(x=>Number.isInteger(x.number)&&x.number>0);
    if(bicos.length<2)return null;
    const lower=t.calculated_fields.find(f=>/limite.*(?:inferior|10\s*%)/i.test(f.label)&&!/(?:superior|\+\s*10)/i.test(f.label));
    const upper=t.calculated_fields.find(f=>/limite.*(?:superior|\+\s*10)/i.test(f.label));
    if(!lower||!upper)return null;
    const min=results[lower.key],max=results[upper.key];
    if(!Number.isFinite(min)||!Number.isFinite(max)||min>max)return null;
    const abaixo=[],acima=[];let avaliados=0;
    for(const {field,number} of bicos){const value=Number(values[field.key]);if(!Number.isFinite(value)||value<=0)continue;avaliados++;if(value<min)abaixo.push({bico:number,ml:value});else if(value>max)acima.push({bico:number,ml:value})}
    abaixo.sort((a,b)=>a.bico-b.bico);acima.sort((a,b)=>a.bico-b.bico);
    return {avaliados,abaixo,acima};
  }
  function resultHtml(){
    const t=current();if(!state.dynamicResults)return '<p class="muted">Preencha e toque em Calcular.</p>';
    const normalized=t.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const arranquio=normalized.includes('arranquio')&&normalized.includes('soqueira');
    const inputCards=arranquio?t.input_fields.filter(f=>f.type==='number'&&/amostradas|arrancadas/i.test(f.label)).map(f=>`<div><span>${esc(f.label)}</span><strong>${fmt(state.dynamicValues[f.key])}</strong></div>`):[];
    const resultCards=t.calculated_fields.filter(f=>f.visible).map(f=>{const value=state.dynamicResults[f.key];const display=arranquio&&/soqueiras/i.test(f.label)&&Number.isInteger(value)?fmt(value):fmt2(value);return `<div><span>${esc(f.label)}</span><strong>${display}${arranquio&&f.label.includes('%')?'%':''}</strong></div>`});
    const cards=[...inputCards,...resultCards];
    const bicos=state.dynamicResults.bicos_fora_faixa;
    const alerts=bicos?`<div class="nozzle-check"><h3>Bicos fora da faixa</h3><p class="muted">${bicos.avaliados} bicos avaliados · ${bicos.abaixo.length+bicos.acima.length} fora da faixa</p>${[['Abaixo',bicos.abaixo],['Acima',bicos.acima]].map(([label,items])=>`<div class="nozzle-check-group"><strong>${label} da faixa</strong>${items.length?`<div class="nozzle-check-list">${items.map(item=>`<span>Bico ${item.bico}: ${fmt2(item.ml)} ml</span>`).join('')}</div>`:'<span class="muted">Nenhum</span>'}</div>`).join('')}</div>`:'';
    return (cards.length?`<div class="result-grid">${cards.join('')}</div>`:'<p class="muted">Cálculos concluídos. Os resultados serão salvos para o BI.</p>')+alerts;
  }
  function renderForm(){
    const t=current();if(!t)return renderPicker();if(pointCount(t))return renderPointSequenceForm();if(t.input_fields.some(f=>f.type==='sample_series'))return renderSampleSeriesForm();if(t.input_fields.some(f=>f.type==='series'))return renderSeriesForm();const farm=state.farms.find(x=>x.id===state.context.farm_id)?.name||'';const field=state.fields.find(x=>x.id===state.context.field_id)?.name||'';
    const earlyChoices=t.input_fields.filter(f=>f.before_group).map(f=>`<span>${esc(f.label)}: <b>${esc(state.dynamicContext?.[groupChoiceKey(t,f)]||'Não selecionado')}</b></span>`).join(' · ');
    shell(t.name,'PASSO 03 DE 03',`<div class="narrow"><button class="back" id="back">← Alterar contexto</button><div class="context"><span>${esc(farm)} · Talhão ${esc(field)}</span><strong>Ponto ${state.dynamicPoint||1}</strong></div>${earlyChoices?`<p class="muted">${earlyChoices}</p>`:''}<form id="dyn-form"><section class="card"><div class="section-num">MEDIÇÕES</div><h2>Informe os dados do ponto</h2><div class="grid2">${t.input_fields.filter(f=>!f.before_group).map(inputHtml).join('')}</div></section><section class="card results"><div class="section-num">RESULTADOS</div><h2>Confira antes de salvar</h2><button class="secondary full" type="button" id="dyn-calc">Calcular</button><div id="dyn-result">${resultHtml()}</div><button class="primary full" id="dyn-save" ${state.dynamicResults?'':'disabled'}>Salvar ponto e continuar →</button></section></form></div>`);
    $('#back').onclick=()=>{state.view=t.group_name&&!pendingContexts(t).length?'groupOptions':'dynSetup';render()};const form=$('#dyn-form');form.oninput=()=>{state.dynamicResults=null;$('#dyn-result').innerHTML='<p class="muted">Toque em Calcular para atualizar.</p>';$('#dyn-save').disabled=true};
    if(isSafraTemplate(t)){
      const tchField=t.input_fields.find(f=>/TCH estimado/i.test(f.label));
      const tchInput=tchField?form.elements.namedItem(tchField.key):null;
      if(tchInput){
        const fieldId=state.context.field_id,year=new Date().getFullYear();
        const hint=document.createElement('small');hint.className='muted';hint.textContent=`Buscando TCH do talhão para ${year}…`;tchInput.closest('label')?.append(hint);
        select('field_tch',`select=tch&field_id=eq.${encodeURIComponent(fieldId)}&crop_year=eq.${year}&limit=1`).then(rows=>{
          if(!form.isConnected||state.context.field_id!==fieldId)return;
          const tch=Number(rows[0]?.tch);
          if(rows.length&&Number.isFinite(tch)){
            if(!tchInput.value.trim())tchInput.value=String(tch).replace('.',',');
            hint.textContent=`TCH sugerido pelo PIMS · ${year}. Confira e ajuste se necessário.`;
          }else hint.textContent=`Sem TCH cadastrado para ${year}. Informe o valor medido.`;
        }).catch(()=>{if(form.isConnected)hint.textContent='Não foi possível consultar o TCH. Informe o valor manualmente.'});
      }
    }
    $('#dyn-calc').onclick=()=>{if(!form.reportValidity())return;try{const data=new FormData(form),values={};for(const f of t.input_fields){let raw=String(f.before_group?state.dynamicContext?.[groupChoiceKey(t,f)]??'':data.get(f.key)??'').trim();if(f.required&&!raw)throw new Error(`Selecione ${f.label}.`);if((f.type==='number'||f.type==='numeric_choice')&&raw){raw=raw.replace(',','.');if(!/^\d+(\.\d+)?$/.test(raw))throw new Error(`Confira ${f.label}.`);values[f.key]=Number(raw)}else values[f.key]=raw}const results={},scope={...values};for(const f of t.calculated_fields){results[f.key]=evaluate(f.expression,scope);scope[f.key]=results[f.key]}const bicos=bicosForaDaFaixa(t,values,results);if(bicos)results.bicos_fora_faixa=bicos;state.dynamicValues=values;state.dynamicResults=results;$('#dyn-result').innerHTML=resultHtml();$('#dyn-save').disabled=false}catch(err){toast(err.message)}};
    form.onsubmit=async e=>{e.preventDefault();if(!state.dynamicResults)return;const button=$('#dyn-save');button.disabled=true;const row={id:crypto.randomUUID(),collector_id:currentSession().user.id,field_id:state.context.field_id,front_id:state.dynamicContext?.front_id||null,shift_id:state.dynamicContext?.shift_id||null,harvester_id:state.dynamicContext?.harvester_id||null,implement_id:state.dynamicContext?.implement_id||null,operation_code:`custom_${t.operation_key}`,operation_template_id:t.id,methodology_version:t.version,point_number:state.dynamicPoint||1,measured_at:new Date().toISOString(),context_values:state.dynamicContext||{},measurements:state.dynamicValues,results:state.dynamicResults};try{await queuePut(row);state.dynamicPoint=(state.dynamicPoint||1)+1;state.dynamicValues={};state.dynamicResults=null;render();toast('Ponto salvo no aparelho.');syncQueue()}catch(err){toast(err.message);button.disabled=false}}
  }
  function renderPointSequenceForm(){
    const t=current(),limit=pointCount(t),fields=t.input_fields;
    if(!limit||!fields.length||fields.some(f=>!['number','numeric_choice'].includes(f.type)))return toast('Confira a sequência de pontos no formulário.');
    const storageKey=`quality-points:${currentSession().user.id}:${t.id}:${state.context.field_id}:${JSON.stringify(state.dynamicContext||{})}`;
    let saved;try{saved=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{saved=null}
    const points=Array.isArray(saved?.points)?saved.points:[],step=Math.min(Math.max(Number(saved?.step)||0,0),limit);
    const finished=step===limit;
    const keep=next=>localStorage.setItem(storageKey,JSON.stringify({points,step:next}));
    const parse=()=>{const point={};for(const f of fields){const raw=String($(`[name="${f.key}"]`)?.value||'').trim().replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(raw))throw new Error(`Confira ${f.label}.`);point[f.key]=Number(raw)}return point};
    const totals=Object.fromEntries(fields.map(f=>[f.key,points.slice(0,limit).reduce((sum,p)=>sum+Number(p?.[f.key]||0),0)]));
    let results={};if(finished){const scope={...totals};try{for(const f of t.calculated_fields){results[f.key]=evaluate(f.expression,scope);scope[f.key]=results[f.key]}}catch(error){toast(error.message);return}}
    const farm=state.farms.find(x=>x.id===state.context.farm_id)?.name||'',plot=state.fields.find(x=>x.id===state.context.field_id)?.name||'';
    const inputs=fields.map(f=>`<label class="field"><span>${esc(f.label)} *</span>${f.type==='numeric_choice'?`<select name="${esc(f.key)}" required><option value="">Selecione</option>${f.options.map(o=>`<option value="${esc(o.value)}" ${String(points[step]?.[f.key]??'')===String(o.value)?'selected':''}>${esc(o.label)}</option>`).join('')}</select>`:`<input name="${esc(f.key)}" type="text" inputmode="decimal" value="${esc(points[step]?.[f.key]??'')}" required>`}</label>`).join('');
    const summary=finished?`<div class="result-grid">${fields.map(f=>`<div><span>Total de ${esc(f.label)}</span><strong>${fmt(totals[f.key])}</strong></div>`).join('')}${t.calculated_fields.filter(f=>f.visible).map(f=>`<div><span>${esc(f.label)}</span><strong>${fmt2(results[f.key])}${f.label.includes('%')?'%':''}</strong></div>`).join('')}</div>`:'';
    shell(t.name,'PASSO 03 DE 03',`<div class="narrow"><button class="back" id="point-sequence-context">← Alterar contexto</button><div class="context"><span>${esc(farm)} · Talhão ${esc(plot)}</span><strong>${finished?'Conferência':`Ponto ${step+1} de ${limit}`}</strong></div><section class="card"><div class="section-num">SEQUÊNCIA DE PONTOS</div><h2>${finished?'Confira a avaliação':`Ponto ${step+1} de ${limit}`}</h2><p class="muted">${finished?`Os ${limit} pontos estão preenchidos. Confira os totais antes de salvar.`:'Preencha as medições deste ponto e avance. A avaliação será salva ao final.'}</p>${finished?summary:`<div class="grid2">${inputs}</div>`}<div class="series-actions">${step>0?'<button type="button" class="secondary" id="point-sequence-prev">← Anterior</button>':''}<button type="button" class="primary" id="point-sequence-next">${finished?'Salvar avaliação':step===limit-1?'Conferir resultados →':'Próximo ponto →'}</button></div></section></div>`);
    $('#point-sequence-context').onclick=()=>{state.view=t.group_name&&!pendingContexts(t).length?'groupOptions':'dynSetup';render()};
    if($('#point-sequence-prev'))$('#point-sequence-prev').onclick=()=>{keep(step-1);render()};
    $('#point-sequence-next').onclick=async()=>{
      if(!finished){try{points[step]=parse();keep(step+1);render()}catch(error){toast(error.message)}return}
      const button=$('#point-sequence-next');button.disabled=true;
      const measurements=Object.fromEntries(fields.map(f=>[f.key,points.slice(0,limit).map(p=>p[f.key])]));
      const row={id:crypto.randomUUID(),collector_id:currentSession().user.id,field_id:state.context.field_id,front_id:state.dynamicContext?.front_id||null,shift_id:state.dynamicContext?.shift_id||null,harvester_id:state.dynamicContext?.harvester_id||null,implement_id:state.dynamicContext?.implement_id||null,operation_code:`custom_${t.operation_key}`,operation_template_id:t.id,methodology_version:t.version,point_number:1,measured_at:new Date().toISOString(),context_values:state.dynamicContext||{},measurements,results};
      try{await queuePut(row);localStorage.removeItem(storageKey);state.view=t.group_name?'groupOptions':'operationPick';render();toast('Avaliação completa salva no aparelho.');syncQueue()}catch(error){button.disabled=false;toast(error.message)}
    };
  }
  function renderSampleSeriesForm(){
    const t=current(),field=t.input_fields.find(f=>f.type==='sample_series');
    if(!field||t.input_fields.length!==1)return toast('Confira os campos da operação.');
    const maximum=Number(field.options.count);
    const storageKey=`quality-samples:${currentSession().user.id}:${t.id}:${state.context.field_id}:${JSON.stringify(state.dynamicContext||{})}`;
    let saved;try{saved=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{saved=null}
    const samples=Array.isArray(saved?.samples)?saved.samples:[];
    const step=Math.min(Math.max(Number(saved?.step)||0,0),maximum);
    const finished=Boolean(saved?.finished)||step===maximum;
    const keep=(next,done=false)=>localStorage.setItem(storageKey,JSON.stringify({samples,step:next,finished:done}));
    const labels=[['comprimento_cm','Comprimento do tolete (cm)'],['brocas','Brocas encontradas'],['gemas_viaveis','Gemas viáveis'],['gemas_inviaveis','Gemas inviáveis']];
    const parseSample=()=>{const sample={};for(const [key,label] of labels){const raw=String($(`[name="${key}"]`)?.value||'').trim().replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(raw))throw new Error(`Informe ${label.toLowerCase()}.`);const value=Number(raw);if(key!=='comprimento_cm'&&!Number.isInteger(value))throw new Error(`${label} deve ser um número inteiro.`);sample[key]=value}return sample};
    const result=finished?(()=>{const measured=samples.slice(0,step),sum=key=>measured.reduce((total,s)=>total+Number(s[key]||0),0),viaveis=sum('gemas_viaveis'),inviaveis=sum('gemas_inviaveis'),total=viaveis+inviaveis;return {total_amostras:step,comprimento_medio_cm:sum('comprimento_cm')/step,media_brocas:sum('brocas')/(measured.filter(s=>Number(s.brocas)>0).length||1),total_brocas:sum('brocas'),gemas_viaveis:viaveis,gemas_inviaveis:inviaveis,total_gemas:total,percentual_gemas_viaveis:total?viaveis/total*100:0}})():null;
    const farm=state.farms.find(x=>x.id===state.context.farm_id)?.name||'';
    const plot=state.fields.find(x=>x.id===state.context.field_id)?.name||'';
    const summary=finished?`<div class="result-grid"><div><span>Comprimento médio</span><strong>${fmt2(result.comprimento_medio_cm)} cm</strong></div><div><span>Brocas encontradas</span><strong>${fmt(result.total_brocas)}</strong></div><div><span>Média nas amostras com brocas</span><strong>${fmt2(result.media_brocas)}</strong></div><div><span>Gemas viáveis</span><strong>${fmt(result.gemas_viaveis)}</strong></div><div><span>Gemas inviáveis</span><strong>${fmt(result.gemas_inviaveis)}</strong></div><div><span>Total de gemas</span><strong>${fmt(result.total_gemas)}</strong></div><div><span>Gemas viáveis</span><strong>${fmt2(result.percentual_gemas_viaveis)}%</strong></div></div>`:'';
    const inputs=!finished?`<div class="grid2">${labels.map(([key,label])=>`<label class="field"><span>${label}</span><input name="${key}" type="text" inputmode="decimal" value="${esc(samples[step]?.[key]??'')}" autocomplete="off" placeholder="Ex.: ${key==='comprimento_cm'?'35':'0'}"></label>`).join('')}</div>`:'';
    shell(t.name,'PASSO 03 DE 03',`<div class="narrow"><button class="back" id="sample-context">← Alterar contexto</button><div class="context"><span>${esc(farm)} · Talhão ${esc(plot)}</span><strong>${finished?'Conferência':`Amostra ${step+1} de até ${maximum}`}</strong></div><section class="card"><div class="section-num">QUALIDADE DE MUDAS</div><h2>${finished?'Confira a avaliação':`Amostra ${step+1}`}</h2><p class="muted">${finished?`${step} amostras registradas. Confira os resultados antes de salvar.`:'Preencha as quatro medições. Use 0 quando não houver brocas ou gemas de um tipo. Você pode concluir antes do limite.'}</p>${inputs}${summary}<div class="series-actions">${step>0?'<button class="secondary" id="sample-prev">← Anterior</button>':''}${!finished?'<button class="secondary" id="sample-finish">Concluir com as amostras medidas</button>':''}<button class="primary" id="sample-next">${finished?'Salvar avaliação':step===maximum-1?'Conferir resultados →':'Próxima amostra →'}</button></div></section></div>`);
    $('#sample-context').onclick=()=>{state.view=t.group_name&&!pendingContexts(t).length?'groupOptions':'dynSetup';render()};
    if($('#sample-prev'))$('#sample-prev').onclick=()=>{keep(step-1);render()};
    if($('#sample-finish'))$('#sample-finish').onclick=()=>{try{const raw=labels.map(([key])=>String($(`[name="${key}"]`)?.value||'').trim()),hasAny=raw.some(Boolean);if(hasAny)samples[step]=parseSample();const total=step+(hasAny?1:0);if(!total)throw new Error('Registre pelo menos uma amostra.');keep(total,true);render()}catch(err){toast(err.message)}};
    $('#sample-next').onclick=async()=>{
      if(!finished){try{samples[step]=parseSample();keep(step+1,step+1===maximum);render()}catch(err){toast(err.message)}return}
      const button=$('#sample-next');button.disabled=true;
      const row={id:crypto.randomUUID(),collector_id:currentSession().user.id,field_id:state.context.field_id,front_id:state.dynamicContext?.front_id||null,shift_id:state.dynamicContext?.shift_id||null,harvester_id:state.dynamicContext?.harvester_id||null,implement_id:state.dynamicContext?.implement_id||null,operation_code:`custom_${t.operation_key}`,operation_template_id:t.id,methodology_version:t.version,point_number:1,measured_at:new Date().toISOString(),context_values:state.dynamicContext||{},measurements:{[field.key]:samples.slice(0,step)},results:result};
      try{await queuePut(row);localStorage.removeItem(storageKey);state.view=t.group_name?'groupOptions':'operationPick';render();toast('Avaliação salva no aparelho.');syncQueue()}catch(err){button.disabled=false;toast(err.message)}
    };
  }
  function renderSeriesForm(){
    const t=current(),field=t.input_fields.find(f=>f.type==='series');
    if(!field||t.input_fields.length!==1)return toast('Confira os campos da operação.');
    const maximum=Number(field.options.count),threshold=Number(field.options.threshold),minimum=field.options.min==null?null:Number(field.options.min),range=minimum!=null;
    const storageKey=`quality-series:${currentSession().user.id}:${t.id}:${state.context.field_id}:${JSON.stringify(state.dynamicContext||{})}`;
    let saved;try{saved=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{saved=null}
    const values=Array.isArray(saved?.values)&&saved.values.length===maximum?saved.values:Array(maximum).fill('');
    const step=Math.min(Math.max(Number(saved?.step)||0,0),maximum);
    const finished=Boolean(saved?.finished)||step===maximum;
    const keep=(next,done=false)=>localStorage.setItem(storageKey,JSON.stringify({values,step:next,finished:done}));
    const farm=state.farms.find(x=>x.id===state.context.farm_id)?.name||'';
    const plot=state.fields.find(x=>x.id===state.context.field_id)?.name||'';
    const parseHeight=raw=>{const text=String(raw).trim().replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(text))throw new Error('Informe uma altura válida em cm.');return text};
    const summary=()=>{const numbers=values.slice(0,step).map(v=>Number(String(v).replace(',','.')));const below=range?numbers.filter(v=>v<minimum).length:0;const within=numbers.filter(v=>v<=threshold&&(!range||v>=minimum)).length;const above=numbers.filter(v=>v>threshold).length;return {numbers,below,within,above,mean:numbers.reduce((a,b)=>a+b,0)/step}};
    const result=finished?summary():null;
    const rangeCards=finished&&!range?`<div class="series-result"><span>Até ${fmt(threshold)} cm</span><strong>${result.within} ${result.within===1?'amostra':'amostras'}</strong><small>${fmt2(result.within/step*100)}% dos pontos medidos</small></div><div class="series-result"><span>Acima de ${fmt(threshold)} cm</span><strong>${result.above} ${result.above===1?'amostra':'amostras'}</strong><small>${fmt2(result.above/step*100)}% dos pontos medidos</small></div>`:'';
    shell(t.name,'PASSO 03 DE 03',`<div class="narrow"><button class="back" id="series-context">← Alterar contexto</button><div class="context"><span>${esc(farm)} · Talhão ${esc(plot)}</span><strong>${finished?'Conferência':`Ponto ${step+1} de até ${maximum}`}</strong></div><section class="card"><div class="section-num">SEQUÊNCIA DE PONTOS</div><h2>${finished?'Confira a avaliação':`Ponto ${step+1}`}</h2><p class="muted">${finished?`${step} medições registradas. Salve a avaliação completa.`:`Informe o valor em cm. ${range?`Faixa de referência: ${fmt(minimum)} a ${fmt(threshold)} cm.`:`Até ${fmt(threshold)} cm conta como amostra dentro do limite.`} Você pode concluir antes de ${maximum} pontos.`}</p>${finished?`<div class="result-grid ${range?'series-mean-only':''}"><div><span>${range?'Média do tamanho dos toletes':'Altura média'}</span><strong>${fmt2(result.mean)} cm</strong></div>${rangeCards}</div>`:`<label class="field"><span>${esc(field.label)} · ponto ${step+1}</span><input id="series-height" type="text" inputmode="decimal" value="${esc(values[step]||'')}" placeholder="Ex.: 30" autocomplete="off"></label>`}<div class="series-actions">${step>0?'<button class="secondary" id="series-prev">← Anterior</button>':''}${!finished?'<button class="secondary" id="series-finish">Concluir com os pontos medidos</button>':''}<button class="primary" id="series-next">${finished?'Salvar avaliação':step===maximum-1?'Conferir resultados →':'Próximo ponto →'}</button></div></section></div>`);
    $('#series-context').onclick=()=>{state.view=t.group_name&&!pendingContexts(t).length?'groupOptions':'dynSetup';render()};
    if($('#series-prev'))$('#series-prev').onclick=()=>{keep(step-1);render()};
    const input=$('#series-height');if(input)input.oninput=()=>{values[step]=input.value;keep(step)};
    if($('#series-finish'))$('#series-finish').onclick=()=>{try{const raw=String(input.value).trim();let total=step;if(raw){values[step]=parseHeight(raw);total++}if(!total)throw new Error('Registre pelo menos um ponto antes de concluir.');keep(total,true);render()}catch(err){toast(err.message);input.focus()}};
    $('#series-next').onclick=async()=>{
      if(!finished){try{values[step]=parseHeight(input.value);keep(step+1,step+1===maximum);render()}catch(err){toast(err.message);input.focus()}return}
      const button=$('#series-next');button.disabled=true;
      const results=range?{media_cm:result.mean,amostras_abaixo_faixa:result.below,amostras_dentro_faixa:result.within,amostras_acima_faixa:result.above,percentual_dentro_faixa:result.within/step*100,total_amostras:step,limite_min_cm:minimum,limite_max_cm:threshold}:{altura_media_cm:result.mean,amostras_ate_limite:result.within,amostras_acima_limite:result.above,percentual_ate_limite:result.within/step*100,percentual_acima_limite:result.above/step*100,total_amostras:step,limite_cm:threshold};
      const row={id:crypto.randomUUID(),collector_id:currentSession().user.id,field_id:state.context.field_id,front_id:state.dynamicContext?.front_id||null,shift_id:state.dynamicContext?.shift_id||null,harvester_id:state.dynamicContext?.harvester_id||null,implement_id:state.dynamicContext?.implement_id||null,operation_code:`custom_${t.operation_key}`,operation_template_id:t.id,methodology_version:t.version,point_number:1,measured_at:new Date().toISOString(),context_values:state.dynamicContext||{},measurements:{[field.key]:result.numbers},results};
      try{await queuePut(row);localStorage.removeItem(storageKey);state.view=t.group_name?'groupOptions':'operationPick';render();toast('Avaliação completa salva no aparelho.');syncQueue()}catch(err){button.disabled=false;toast(err.message)}
    };
  }
  return {renderPicker,renderGroupSetup,renderGroupOptions,addAdminButton,renderBuilder,renderSetup,renderForm,syncOrder};
}


