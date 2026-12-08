const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
let queue = [];
let running = false;
let pauseRequested = false;

function parseDuration(text){
  const p=String(text||'').trim().split(':').map(Number);
  if(!p.length||p.some(Number.isNaN)) return 0;
  return p.reduce((n,v)=>n*60+v,0);
}
function durationText(sec){
  if(!sec) return '—';
  const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60);
  return h?`${h}h ${m}m`:`${m}m`;
}
function statusLabel(x){
  return ({queued:'Pending',analyzing:'Analyzing…',analyzed:'Analyzed',failed:'Failed'})[x.status]||x.status||'Pending';
}
function statusClass(x){return `queue-status ${x.status||'queued'}`;}

async function refresh(){
  queue = await DB.refreshQueueStatuses();
  const inWatch = queue.filter(x=>x.inWatchLater).length;
  const pending = queue.filter(x=>x.status!=='analyzed').length;
  const analyzed = queue.filter(x=>x.status==='analyzed').length;
  const failed = queue.filter(x=>x.status==='failed').length;
  $('importedCount').textContent=inWatch;
  $('pendingCount').textContent=pending;
  $('analyzedCount').textContent=analyzed;
  $('failedCount').textContent=failed;
  const meta=await DB.queueMeta();
  if(meta.syncedAt){
    const sortText=meta.sortVerified?'Oldest-first verified':'⚠ Oldest-first could not be verified';
    const completeText=meta.complete===false?' • import may be incomplete':'';
    $('syncMeta').textContent=`Last sync: ${new Date(meta.syncedAt).toLocaleString()} • ${sortText}${completeText}`;
  } else $('syncMeta').textContent='Not synced yet.';
  render();
}

function render(){
  const ordered=[...queue].sort((a,b)=>{
    if(a.inWatchLater!==b.inWatchLater) return a.inWatchLater?-1:1;
    return (a.sourceOrder??Number.MAX_SAFE_INTEGER)-(b.sourceOrder??Number.MAX_SAFE_INTEGER);
  });
  $('queueList').innerHTML=ordered.map((x,i)=>`
    <div class="queue-item ${x.inWatchLater?'':'historical'}" data-id="${esc(x.videoId)}">
      <div class="queue-index">${x.inWatchLater?i+1:'—'}</div>
      <img class="queue-thumb" src="https://i.ytimg.com/vi/${esc(x.videoId)}/mqdefault.jpg" alt="">
      <div class="queue-main"><a class="queue-title" href="${esc(x.url)}" target="_blank">${esc(x.title||'Untitled')}</a>
        <div class="muted">${esc(x.channel||'')} ${x.duration?`• ${esc(x.duration)}`:''} ${!x.inWatchLater?'• no longer in Watch Later':''}</div>
        ${x.error?`<div class="queue-error">${esc(x.error)}</div>`:''}
      </div>
      <div class="${statusClass(x)}">${esc(statusLabel(x))}</div>
      <div class="queue-actions"><button class="btn secondary analyze-one" ${running||x.status==='analyzed'?'disabled':''}>${x.status==='failed'?'Retry':'Analyze'}</button><button class="btn danger remove-one" ${running?'disabled':''}>Remove</button></div>
    </div>`).join('') || '<div class="panel">Your queue is empty. Click <b>Sync Watch Later</b>.</div>';

  document.querySelectorAll('.analyze-one').forEach(btn=>btn.onclick=async()=>{
    const id=btn.closest('.queue-item').dataset.id;
    await analyzeItems(queue.filter(x=>x.videoId===id));
  });
  document.querySelectorAll('.remove-one').forEach(btn=>btn.onclick=async()=>{
    const id=btn.closest('.queue-item').dataset.id;
    await DB.removeQueue(id); await refresh();
  });
}

async function syncWatchLater(){
  if(running)return;
  $('sync').disabled=true;
  $('queueStatus').textContent='Opening Watch Later in the background and loading the playlist…';
  let progressHandler = msg => {
    if(msg?.type==='YT_BRAIN_WATCH_LATER_PROGRESS') $('queueStatus').textContent=`Reading Watch Later… ${msg.count} unique videos found so far.`;
  };
  chrome.runtime.onMessage.addListener(progressHandler);
  try{
    const result=await chrome.runtime.sendMessage({type:'YT_BRAIN_IMPORT_WATCH_LATER'});
    if(!result?.ok) throw new Error(result?.error||'Import failed.');
    await DB.syncWatchLater(result.items,result);
    const note=result.sortVerified?'oldest first':'order imported, but YouTube\'s oldest-first state could not be verified';
    $('queueStatus').textContent=`Synced ${result.items.length} Watch Later videos (${note}). Already analyzed videos were automatically skipped from the pending queue.`;
    await refresh();
  }catch(e){
    $('queueStatus').textContent='Sync error: '+e.message;
  }finally{
    chrome.runtime.onMessage.removeListener(progressHandler);
    $('sync').disabled=false;
  }
}

async function analyzeItems(items){
  if(running||!items.length)return;
  running=true; pauseRequested=false;
  $('start').disabled=true; $('sync').disabled=true; $('pause').disabled=false;
  render();
  const depth=$('depth').value;
  let done=0;
  const total=items.length;
  const seconds=items.reduce((n,x)=>n+parseDuration(x.duration),0);
  $('queueStatus').textContent=`Starting ${total} video${total===1?'':'s'}${seconds?` (${durationText(seconds)} of video)` : ''}.`;

  for(const item of items){
    if(pauseRequested) break;
    await DB.updateQueueItem(item.videoId,{status:'analyzing',error:''});
    await refresh();
    $('queueStatus').textContent=`Analyzing ${done+1}/${total}: ${item.title}`;
    try{
      const analysis=await Gemini.analyze(item.url,depth);
      await DB.save({videoId:item.videoId,url:item.url,title:item.title,analyzedAt:new Date().toISOString(),depth,analysis,schemaVersion:2,source:'watch_later'});
      await DB.markQueueAnalyzed(item.videoId);
      done++;
      $('progressBar').style.width=`${Math.round(done/total*100)}%`;
    }catch(e){
      await DB.updateQueueItem(item.videoId,{status:'failed',error:e.message});
      // A quota/rate-limit error is unlikely to improve by immediately hammering the next item.
      if(/429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(e.message)){
        pauseRequested=true;
        $('queueStatus').textContent=`Paused on API limit after ${done}/${total}. ${e.message}`;
      }
    }
    await refresh();
    if(!pauseRequested) await new Promise(r=>setTimeout(r,1800));
  }

  running=false;
  $('start').disabled=false; $('sync').disabled=false; $('pause').disabled=true;
  render();
  if(!/Paused on API limit/.test($('queueStatus').textContent)){
    $('queueStatus').textContent=pauseRequested?`Paused after ${done}/${total}.`:`Batch complete: ${done}/${total} analyzed successfully.`;
  }
}

$('sync').onclick=syncWatchLater;
$('start').onclick=async()=>{
  const pending=await DB.pendingQueue();
  const v=$('batchCount').value;
  const selected=v==='all'?pending:pending.slice(0,Number(v));
  if(!selected.length)return $('queueStatus').textContent='Nothing pending — your imported videos are already analyzed.';
  $('progressBar').style.width='0%';
  analyzeItems(selected);
};
$('pause').onclick=()=>{pauseRequested=true;$('queueStatus').textContent='Pause requested. The current Gemini request will finish first.';};
$('library').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('library.html')});
$('settings').onclick=()=>chrome.runtime.openOptionsPage();
refresh();
