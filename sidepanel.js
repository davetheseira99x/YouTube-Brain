const $=id=>document.getElementById(id); let current={};
function videoId(url){try{let u=new URL(url);if(u.hostname.includes('youtu.be'))return u.pathname.slice(1);return u.searchParams.get('v')}catch{return null}}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function cleanYouTubeTitle(title){return String(title||'').replace(/\s*[-–—]\s*YouTube\s*$/i,'').trim()}
async function getYouTubeVideoTitle(tab){
  if(!tab?.id) return cleanYouTubeTitle(tab?.title||'');
  try{
    const [{result}]=await chrome.scripting.executeScript({
      target:{tabId:tab.id},
      func:()=>{
        const meta=document.querySelector('meta[property="og:title"]')?.content?.trim();
        if(meta) return meta;
        const candidates=[
          'ytd-watch-metadata h1 yt-formatted-string',
          'h1.ytd-watch-metadata yt-formatted-string',
          '#title h1 yt-formatted-string',
          'h1.title yt-formatted-string'
        ];
        for(const selector of candidates){
          const text=document.querySelector(selector)?.textContent?.trim();
          if(text) return text;
        }
        return document.title.replace(/\s*[-–—]\s*YouTube\s*$/i,'').trim();
      }
    });
    return cleanYouTubeTitle(result||tab.title||'');
  }catch{
    return cleanYouTubeTitle(tab.title||'');
  }
}
async function detect(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const url=tab?.url||'';
  const ok=/youtube\.com\/watch|youtu\.be\//.test(url);
  const title=ok?await getYouTubeVideoTitle(tab):cleanYouTubeTitle(tab?.title||'');
  current={url,title};
  $('videoTitle').textContent=title||'No active page';
  $('videoUrl').textContent=url;
  $('analyze').disabled=!ok;
  if(!ok)$('status').textContent='Open a public YouTube video for single-video analysis, or use Watch Later below.';
  await refreshQueueCount();
}
async function refreshQueueCount(){const pending=await DB.pendingQueue();$('pendingCount').textContent=pending.length;const meta=await DB.queueMeta();$('watchLaterStatus').textContent=meta.syncedAt?`Last sync ${new Date(meta.syncedAt).toLocaleString()}`:'Not synced yet.';}
function render(a){
  const signals=(a.knowledge_signals||[]).filter(x=>x.type!=='🗑️ Filler/common knowledge').slice(0,12);
  $('result').classList.remove('hidden');
  $('result').innerHTML=`
    <h2>🎯 Executive Summary</h2>
    <p>${esc(a.executive_summary||'')}</p>
    ${signals.length?`<div class="section"><h3>Knowledge signals</h3>${signals.map(x=>`<div class="signal"><span class="signal-type">${esc(x.type)}</span><div>${esc(x.content)}</div><span class="muted">${esc(x.timestamp||'')} ${x.importance?`• ${esc(x.importance)}/10`:''}</span></div>`).join('')}</div>`:''}
    <div class="section"><button class="btn secondary" id="openFull">Open full analysis in Library</button></div>`;
  $('openFull').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('library.html')+'#'+encodeURIComponent(current.url)});
}
$('analyze').onclick=async()=>{try{$('analyze').disabled=true;$('status').innerHTML='<span class="spinner"></span> Gemini is analyzing speech + visuals. Keep this panel open.';const a=await Gemini.analyze(current.url,$('depth').value);const item={videoId:videoId(current.url)||crypto.randomUUID(),url:current.url,title:current.title,analyzedAt:new Date().toISOString(),depth:$('depth').value,analysis:a,schemaVersion:2};await DB.save(item);$('status').textContent='Saved to your local YouTube Brain library.';render(a);await refreshQueueCount()}catch(e){$('status').textContent='Error: '+e.message}finally{$('analyze').disabled=false}};
$('syncWatchLater').onclick=async()=>{const btn=$('syncWatchLater');btn.disabled=true;$('watchLaterStatus').textContent='Opening Watch Later in the background…';const listener=msg=>{if(msg?.type==='YT_BRAIN_WATCH_LATER_PROGRESS')$('watchLaterStatus').textContent=`Reading Watch Later… ${msg.count} videos found.`};chrome.runtime.onMessage.addListener(listener);try{const result=await chrome.runtime.sendMessage({type:'YT_BRAIN_IMPORT_WATCH_LATER'});if(!result?.ok)throw new Error(result?.error||'Import failed');await DB.syncWatchLater(result.items,result);$('watchLaterStatus').textContent=`Synced ${result.items.length} videos${result.sortVerified?' • oldest first':' • ⚠ sort order not verified'}.`;await refreshQueueCount()}catch(e){$('watchLaterStatus').textContent='Sync error: '+e.message}finally{chrome.runtime.onMessage.removeListener(listener);btn.disabled=false}};
$('library').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('library.html')});$('queue').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('queue.html')});$('settings').onclick=()=>chrome.runtime.openOptionsPage();detect();
