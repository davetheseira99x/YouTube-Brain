const Prefs = {
  defaults: {
    readerFont: 'system',
    readerSize: 17,
    readerLineHeight: 1.65,
    readerWidth: 900,
    readerSpacing: 18
  },
  fonts: {
    system: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    georgia: 'Georgia, Cambria, Times New Roman, serif',
    verdana: 'Verdana, Geneva, sans-serif',
    arial: 'Arial, Helvetica, sans-serif',
    times: 'Times New Roman, Times, serif'
  },
  async get(){
    const { ytBrainPrefs = {} } = await chrome.storage.local.get('ytBrainPrefs');
    return {...this.defaults, ...ytBrainPrefs};
  },
  async save(next){
    const current = await this.get();
    const merged = {...current, ...next};
    await chrome.storage.local.set({ytBrainPrefs: merged});
    return merged;
  },
  apply(prefs){
    const p = {...this.defaults, ...(prefs || {})};
    const root = document.documentElement;
    root.style.setProperty('--reader-font', this.fonts[p.readerFont] || this.fonts.system);
    root.style.setProperty('--reader-size', `${Number(p.readerSize) || 17}px`);
    root.style.setProperty('--reader-line-height', String(Number(p.readerLineHeight) || 1.65));
    root.style.setProperty('--reader-width', `${Number(p.readerWidth) || 900}px`);
    root.style.setProperty('--reader-spacing', `${Number(p.readerSpacing) || 18}px`);
  },
  async init(){
    const p = await this.get();
    this.apply(p);
    return p;
  }
};
Prefs.init();
