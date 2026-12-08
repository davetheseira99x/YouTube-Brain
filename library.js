const $=id=>document.getElementById(id);let all=[];let activeSearch='';let activeSignal='';
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const arr=x=>Array.isArray(x)?x:[];
function blob(x){return JSON.stringify(x).toLowerCase()}
function normalizeSignals(a){
  if(arr(a.knowledge_signals).length) return a.knowledge_signals;
  // Compatibility for v0.1.x analyses.
  return [
    ...arr(a.key_points).map(x=>({type:'🔥 Critical insight',content:x.point,timestamp:x.timestamp,importance:x.importance||7})),
    ...arr(a.business_opportunities).map(x=>({type:'💰 Money opportunity',content:x.idea||x.opportunity,timestamp:x.timestamp,importance:8})),
    ...arr(a.mental_models).map(x=>({type:'🧠 Mental model',content:`${x.name||''}${x.explanation?' — '+x.explanation:''}`,timestamp:x.timestamp,importance:7})),
    ...arr(a.tools_resources_people).map(x=>({type:'⚙️ Tool/technology',content:`${x.name||''}${x.context?' — '+x.context:''}`,timestamp:x.timestamp,importance:6})),
    ...arr(a.frameworks).map(x=>({type:'📈 Business strategy',content:`${x.name||''}${x.explanation?' — '+x.explanation:''}`,timestamp:x.timestamp,importance:7})),
    ...arr(a.quotes).map(x=>({type:'💬 Exact quote',content:x.text,timestamp:x.timestamp,importance:6})),
    ...arr(a.warnings_and_mistakes).map(x=>({type:'⚠️ Warning/mistake',content:x.item,timestamp:x.timestamp,importance:7})),
    ...arr(a.action_items).map(x=>({type:'✅ Action item',content:x.action,timestamp:x.timestamp,importance:7}))
  ].filter(x=>x.content);
}
async function init(){all=await DB.all();renderStats();applyFilters();openFromHash();}
function renderStats(){
  $('count').textContent=all.length;
  $('insights').textContent=all.reduce((n,x)=>n+arr(x.analysis?.most_important_ideas||x.analysis?.key_points).length,0);
  $('signals').textContent=all.reduce((n,x)=>n+normalizeSignals(x.analysis||{}).length,0);
}
function matches(x){
  if(activeSearch && !blob(x).includes(activeSearch)) return false;
  if(activeSignal && !normalizeSignals(x.analysis||{}).some(s=>s.type===activeSignal)) return false;
  return true;
}
function applyFilters(){render(all.filter(matches));}
function render(list){
  $('cards').innerHTML=list.map(x=>{
    const a=x.analysis||{}; const signals=normalizeSignals(a); const top=signals.filter(s=>s.type!=='🗑️ Filler/common knowledge').slice(0,3);
    return `<div class="card" data-id="${esc(x.videoId)}"><h3 class="video-card-title">${esc(x.title||'Untitled')}</h3><div class="muted">${new Date(x.analyzedAt).toLocaleString()}</div><div style="margin-top:8px">${arr(a.tags).slice(0,4).map(t=>`<span class="badge">${esc(t)}</span>`).join('')}</div><p class="small">${esc((a.executive_summary||'').slice(0,220))}</p>${top.map(s=>`<div class="mini-signal">${esc(s.type)} ${esc(s.content).slice(0,110)}</div>`).join('')}</div>`
  }).join('')||'<div class="panel">No matching videos yet.</div>';
  document.querySelectorAll('.card').forEach(c=>c.onclick=()=>show(c.dataset.id));
}
function list(title,items,fn){if(!items?.length)return'';return `<section class="analysis-section"><h2>${title}</h2>${items.map(fn).join('')}</section>`}
function bullets(items){if(!items?.length)return'';return `<ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`}
function show(id){
  const x=all.find(v=>v.videoId===id); if(!x)return; const a=x.analysis||{}; const signals=normalizeSignals(a);
  const ideas=arr(a.most_important_ideas).length?a.most_important_ideas:arr(a.key_points).map(q=>({idea:q.point,why_it_matters:'',timestamp:q.timestamp,importance:q.importance}));
  const advice=arr(a.key_advice).length?a.key_advice:arr(a.advice).map(q=>({advice:q.advice,context:q.why_it_matters,timestamp:q.timestamp}));
  const quotes=arr(a.exact_quotes).length?a.exact_quotes:arr(a.quotes);
  const opps=arr(a.business_opportunities).map(q=>({opportunity:q.opportunity||q.idea,application:q.application||q.why,timestamp:q.timestamp}));
  const tools=arr(a.tactics_tools_methods).length?a.tactics_tools_methods:arr(a.tools_resources_people);
  const actions=arr(a.action_items_for_me).length?a.action_items_for_me:arr(a.action_items).map(q=>({action:q.action,first_step:'',timestamp:q.timestamp}));
  const notes=arr(a.detailed_notes);
  const ai=a.ai_reasoning_analysis||{};

  $('detail').classList.remove('hidden');
  $('detail').innerHTML=`
    <div class="row detail-actions"><button class="btn secondary" id="close">← Back</button><a href="${esc(x.url)}" target="_blank">Open video</a><button class="btn danger" id="del">Delete</button></div>
    <h1 class="section video-heading">${esc(x.title)}</h1>
    <div class="muted">Analyzed ${new Date(x.analyzedAt).toLocaleString()} • ${esc(x.depth||'deep')} mode</div>

    <section class="analysis-section"><h2>🎯 EXECUTIVE SUMMARY</h2><p>${esc(a.executive_summary||'')}</p></section>
    ${list('🔥 MOST IMPORTANT IDEAS',ideas,q=>`<div class="item"><div class="rankline"><b>${esc(q.idea)}</b>${q.importance?`<span class="importance">${esc(q.importance)}/10</span>`:''}</div>${q.why_it_matters?`<div>${esc(q.why_it_matters)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('💡 KEY ADVICE & RECOMMENDATIONS',advice,q=>`<div class="item"><b>${esc(q.advice)}</b>${q.context?`<div>${esc(q.context)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('💬 EXACT QUOTES WORTH SAVING',quotes,q=>`<div class="item quote">“${esc(q.text)}” <span class="muted">${esc(q.timestamp||'')} ${q.speaker?`• ${esc(q.speaker)}`:''}</span></div>`)}
    ${list('💰 BUSINESS / COMMERCIAL OPPORTUNITIES',opps,q=>`<div class="item"><b>${esc(q.opportunity)}</b>${q.application?`<div>${esc(q.application)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('⚙️ TACTICS / TOOLS / METHODS',tools,q=>`<div class="item"><b>${esc(q.name)}</b>${q.type?` <span class="badge">${esc(q.type)}</span>`:''}${q.context?`<div>${esc(q.context)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('⚠️ THINGS MOST PEOPLE WOULD MISS',arr(a.things_most_people_miss),q=>`<div class="item"><b>${esc(q.insight)}</b>${q.why_it_matters?`<div>${esc(q.why_it_matters)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list("🚀 WHAT'S ACTUALLY NEW",arr(a.whats_actually_new),q=>`<div class="item"><b>${esc(q.item)}</b>${q.novelty?`<div>${esc(q.novelty)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('✅ ACTION ITEMS FOR ME',actions,q=>`<div class="item"><b>☐ ${esc(q.action)}</b>${q.first_step?`<div>First step: ${esc(q.first_step)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('📝 DETAILED NOTES',notes,q=>`<div class="item"><b>${esc(q.heading)}</b><div>${esc(q.notes)}</div><span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${list('🗑️ LOW-VALUE / FILLER CONTENT',arr(a.low_value_filler),q=>`<div class="item"><b>${esc(q.item)}</b>${q.reason?`<div>${esc(q.reason)}</div>`:''}<span class="muted">${esc(q.timestamp||'')}</span></div>`)}
    ${Object.keys(ai).length?`<section class="analysis-section"><h2>🧠 AI REASONING & ANALYSIS</h2>${ai.overall_assessment?`<p>${esc(ai.overall_assessment)}</p>`:''}${ai.logical_weaknesses?.length?`<h3>Logical weaknesses</h3>${bullets(ai.logical_weaknesses)}`:''}${ai.survivorship_or_selection_bias?.length?`<h3>Survivorship / selection bias</h3>${bullets(ai.survivorship_or_selection_bias)}`:''}${ai.practical_viability?`<h3>Practical viability</h3><p>${esc(ai.practical_viability)}</p>`:''}${ai.automation_and_digital_leverage?`<h3>Automation & digital leverage</h3><p>${esc(ai.automation_and_digital_leverage)}</p>`:''}${ai.important_caveats?.length?`<h3>Important caveats</h3>${bullets(ai.important_caveats)}`:''}</section>`:''}

    <section class="analysis-section signal-section"><h2>🧠 KNOWLEDGE SIGNALS</h2><div class="signal-grid">${signals.sort((a,b)=>(b.importance||0)-(a.importance||0)).map(s=>`<div class="signal signal-${signalClass(s.type)}"><div class="signal-head"><span class="signal-type">${esc(s.type)}</span>${s.importance?`<span class="importance">${esc(s.importance)}/10</span>`:''}</div><div>${esc(s.content)}</div><span class="muted">${esc(s.timestamp||'')}</span></div>`).join('')}</div></section>`;

  $('cards').classList.add('hidden'); $('detail').scrollIntoView();
  $('close').onclick=()=>{$('detail').classList.add('hidden');$('cards').classList.remove('hidden');history.replaceState(null,'',location.pathname)};
  $('del').onclick=async()=>{await DB.remove(id);all=await DB.all();renderStats();$('detail').classList.add('hidden');$('cards').classList.remove('hidden');applyFilters();};
}
function signalClass(type){return ({'🔥 Critical insight':'critical','💰 Money opportunity':'money','🧠 Mental model':'mental','⚙️ Tool/technology':'tool','📈 Business strategy':'strategy','💬 Exact quote':'quote-signal','⚠️ Warning/mistake':'warning','✅ Action item':'action','🗑️ Filler/common knowledge':'filler'})[type]||'generic'}
function openFromHash(){
  if(!location.hash)return; const target=decodeURIComponent(location.hash.slice(1)); const x=all.find(v=>v.url===target||v.videoId===target); if(x)show(x.videoId);
}
$('search').oninput=e=>{activeSearch=e.target.value.toLowerCase().trim();applyFilters()};
$('signalFilter').onchange=e=>{activeSignal=e.target.value;applyFilters()};
$('queue').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('queue.html')});
$('settings').onclick=()=>chrome.runtime.openOptionsPage();
init();
