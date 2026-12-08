const DB = {
  cleanTitle(title){ return String(title||'').replace(/\s*[-–—]\s*YouTube\s*$/i,'').trim(); },
  async all(){
    const { ytBrainLibrary=[] } = await chrome.storage.local.get('ytBrainLibrary');
    let changed=false;
    const cleaned=ytBrainLibrary.map(x=>{
      const title=this.cleanTitle(x.title);
      if(title!==x.title){changed=true;return {...x,title};}
      return x;
    });
    if(changed) await chrome.storage.local.set({ytBrainLibrary:cleaned});
    return cleaned;
  },
  async save(item){
    item={...item,title:this.cleanTitle(item.title)||'Untitled'};
    const list=await this.all();
    const i=list.findIndex(x=>x.videoId===item.videoId);
    if(i>=0) list[i]=item; else list.unshift(item);
    await chrome.storage.local.set({ytBrainLibrary:list});
    await this.markQueueAnalyzed(item.videoId).catch(()=>{});
    return item;
  },
  async remove(videoId){ const list=(await this.all()).filter(x=>x.videoId!==videoId); await chrome.storage.local.set({ytBrainLibrary:list}); await this.refreshQueueStatuses(); },
  async get(videoId){ return (await this.all()).find(x=>x.videoId===videoId); },

  async queue(){ const { ytBrainQueue=[] } = await chrome.storage.local.get('ytBrainQueue'); return ytBrainQueue; },
  async queueMeta(){ const { ytBrainQueueMeta={} } = await chrome.storage.local.get('ytBrainQueueMeta'); return ytBrainQueueMeta; },
  async saveQueue(list){ await chrome.storage.local.set({ytBrainQueue:list}); return list; },

  async syncWatchLater(items, meta={}){
    const now = new Date().toISOString();
    const [existing, library] = await Promise.all([this.queue(), this.all()]);
    const libraryIds = new Set(library.map(x=>x.videoId));
    const importedIds = new Set(items.map(x=>x.videoId));
    const existingMap = new Map(existing.map(x=>[x.videoId,x]));

    const synced = items.map((item,index)=>{
      const old = existingMap.get(item.videoId) || {};
      return {
        ...old,
        ...item,
        sourceOrder:index,
        inWatchLater:true,
        firstSeenAt:old.firstSeenAt || now,
        lastSeenAt:now,
        status:libraryIds.has(item.videoId) ? 'analyzed' : (old.status==='failed' ? 'failed' : 'queued'),
        error:libraryIds.has(item.videoId) ? '' : (old.error || '')
      };
    });

    // Keep previously imported pending items even if they were removed from Watch Later, so a sync can never silently lose them.
    const historical = existing
      .filter(x=>!importedIds.has(x.videoId))
      .map(x=>({
        ...x,
        inWatchLater:false,
        status:libraryIds.has(x.videoId) ? 'analyzed' : (x.status==='analyzing' ? 'queued' : (x.status || 'queued'))
      }));

    const merged = [...synced, ...historical];
    await chrome.storage.local.set({
      ytBrainQueue:merged,
      ytBrainQueueMeta:{
        syncedAt:now,
        sortVerified:!!meta.sortVerified,
        sortMethod:meta.sortMethod || '',
        complete:meta.complete !== false,
        importedCount:items.length
      }
    });
    return merged;
  },

  async refreshQueueStatuses(){
    const [queue, library] = await Promise.all([this.queue(), this.all()]);
    const libraryIds = new Set(library.map(x=>x.videoId));
    const next = queue.map(x=>({
      ...x,
      status:libraryIds.has(x.videoId) ? 'analyzed' : (x.status==='analyzing' ? 'queued' : (x.status || 'queued')),
      error:libraryIds.has(x.videoId) ? '' : (x.error || '')
    }));
    await this.saveQueue(next);
    return next;
  },

  async updateQueueItem(videoId, patch){
    const list=await this.queue();
    const i=list.findIndex(x=>x.videoId===videoId);
    if(i<0) return null;
    list[i]={...list[i],...patch};
    await this.saveQueue(list);
    return list[i];
  },
  async markQueueAnalyzed(videoId){ return this.updateQueueItem(videoId,{status:'analyzed',error:'',analyzedAt:new Date().toISOString()}); },
  async removeQueue(videoId){ const list=(await this.queue()).filter(x=>x.videoId!==videoId); await this.saveQueue(list); },
  async pendingQueue(){
    const list=await this.refreshQueueStatuses();
    return list.filter(x=>x.status!=='analyzed').sort((a,b)=>{
      if(a.inWatchLater!==b.inWatchLater) return a.inWatchLater ? -1 : 1;
      return (a.sourceOrder??Number.MAX_SAFE_INTEGER)-(b.sourceOrder??Number.MAX_SAFE_INTEGER);
    });
  }
};
