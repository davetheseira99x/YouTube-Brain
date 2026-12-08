const $ = id => document.getElementById(id);
const key = $('key');

chrome.storage.local.get('geminiApiKey').then(x => {
  if(x.geminiApiKey) key.value = x.geminiApiKey;
});

$('show').onclick = () => key.type = key.type === 'password' ? 'text' : 'password';
$('saveKey').onclick = async () => {
  const v = key.value.trim();
  if(!v) return $('keyMsg').textContent = 'Paste a key first.';
  await chrome.storage.local.set({geminiApiKey:v});
  $('keyMsg').textContent = 'API key saved locally.';
};

const controls = ['readerFont','readerSize','readerLineHeight','readerWidth','readerSpacing'];

function valuesFromForm(){
  return {
    readerFont: $('readerFont').value,
    readerSize: Number($('readerSize').value),
    readerLineHeight: Number($('readerLineHeight').value),
    readerWidth: Number($('readerWidth').value),
    readerSpacing: Number($('readerSpacing').value)
  };
}

function updateLabels(){
  $('readerSizeValue').textContent = `${$('readerSize').value}px`;
  $('readerLineHeightValue').textContent = `${Number($('readerLineHeight').value).toFixed(2)}×`;
  $('readerWidthValue').textContent = `${$('readerWidth').value}px`;
  $('readerSpacingValue').textContent = `${$('readerSpacing').value}px`;
}

function preview(){
  const p = valuesFromForm();
  Prefs.apply(p);
  updateLabels();
}

async function loadPrefs(){
  const p = await Prefs.get();
  $('readerFont').value = p.readerFont;
  $('readerSize').value = p.readerSize;
  $('readerLineHeight').value = p.readerLineHeight;
  $('readerWidth').value = p.readerWidth;
  $('readerSpacing').value = p.readerSpacing;
  preview();
}

controls.forEach(id => $(id).addEventListener('input', preview));

const presets = {
  compact: {readerFont:'system', readerSize:15, readerLineHeight:1.45, readerWidth:1000, readerSpacing:12},
  comfortable: {readerFont:'system', readerSize:17, readerLineHeight:1.65, readerWidth:900, readerSpacing:18},
  large: {readerFont:'georgia', readerSize:20, readerLineHeight:1.75, readerWidth:820, readerSpacing:22}
};

document.querySelectorAll('.preset').forEach(btn => {
  btn.onclick = () => {
    const p = presets[btn.dataset.preset];
    Object.entries(p).forEach(([k,v]) => $(k).value = v);
    preview();
  };
});

$('saveReading').onclick = async () => {
  const saved = await Prefs.save(valuesFromForm());
  Prefs.apply(saved);
  $('readingMsg').textContent = 'Reading appearance saved.';
};

loadPrefs();
