'use strict';
/* =========================================================================
   Settings page: accounts & services (API keys), plus playback, audio,
   subtitles, appearance, window, and data & privacy.

   Everything outside "Accounts & services" is saved as soon as it changes,
   into state.prefs (defaults: DEFAULT_PREFS in app.js).
   ========================================================================= */

const LANGS = [
  ['eng', 'English'], ['jpn', 'Japanese'], ['spa', 'Spanish'], ['fre', 'French'], ['ger', 'German'],
  ['ita', 'Italian'], ['por', 'Portuguese'], ['kor', 'Korean'], ['chi', 'Chinese'], ['rus', 'Russian'], ['ara', 'Arabic'],
];
const ACCENTS = [['#e50914', 'Rider red'], ['#6c8cff', 'Blue'], ['#a970ff', 'Purple'], ['#3ecf8e', 'Green'], ['#ff9f43', 'Orange'], ['#ff5fa2', 'Pink']];
const SUB_COLORS = [['#ffffff', 'White'], ['#ffe14d', 'Yellow'], ['#7fe7ff', 'Cyan'], ['#9dff8a', 'Green']];

const SETTINGS_TABS = [
  ['accounts', 'Accounts & services'], ['playback', 'Playback'], ['audio', 'Audio'], ['subtitles', 'Subtitles'],
  ['appearance', 'Appearance'], ['window', 'Window'], ['data', 'Data & privacy'],
];

const FIELDS = {
  playback: [
    { key: 'autoplayNext', type: 'toggle', label: 'Play the next episode automatically', hint: 'When an episode ends, the next one starts.' },
    { key: 'resume', type: 'toggle', label: 'Resume where you left off', hint: 'When off, videos always start from the beginning.' },
    { key: 'skipSeconds', type: 'select', label: 'Skip back / forward by', options: [[5, '5 seconds'], [10, '10 seconds'], [15, '15 seconds'], [30, '30 seconds']] },
    { key: 'defaultSpeed', type: 'select', label: 'Default playback speed', options: [[0.75, '0.75x'], [1, 'Normal (1x)'], [1.25, '1.25x'], [1.5, '1.5x']] },
    { key: 'hideControlsAfter', type: 'select', label: 'Hide player controls after', options: [[2, '2 seconds'], [3, '3 seconds'], [5, '5 seconds'], [8, '8 seconds']] },
    { key: 'fullscreenPlayer', type: 'toggle', label: 'Play videos in full screen', hint: 'Press F to switch, Esc to leave full screen.' },
  ],
  audio: [
    { key: 'audioLang', type: 'select', label: 'Preferred audio language', options: [['', "The file's default"], ...LANGS],
      hint: "If a video has this language it plays in it. Switching away from the file's default track makes Jellyfin convert the video, so it takes a moment longer to start." },
    { key: 'volume', type: 'range', label: 'Starting volume', min: 0, max: 100, step: 5, unit: '%' },
    { key: 'rememberVolume', type: 'toggle', label: 'Remember the last volume I used', hint: 'When off, every video starts at the volume above.' },
  ],
  subtitles: [
    { key: 'subsMode', type: 'select', label: 'Subtitles', options: [['auto', "Automatic (the file's default track)"], ['always', 'Always on, in my language'], ['off', 'Off unless I turn them on']] },
    { key: 'subsLang', type: 'select', label: 'Subtitle language', options: LANGS },
    { key: 'subsSize', type: 'select', label: 'Text size', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']] },
    { key: 'subsColor', type: 'swatch', label: 'Text colour', options: SUB_COLORS },
    { key: 'subsBackground', type: 'toggle', label: 'Dark box behind the text', hint: 'Easier to read over bright scenes.' },
    { key: 'subsPosition', type: 'select', label: 'Position on screen', options: [['low', 'Low'], ['middle', 'Raised'], ['high', 'High']] },
  ],
  appearance: [
    { key: 'accent', type: 'swatch', label: 'Accent colour', options: ACCENTS },
    { key: 'theme', type: 'select', label: 'Theme', options: [['rider', 'Kamen Rider (black & red)'], ['dark', 'Dark'], ['black', 'Black (best for OLED screens)'], ['slate', 'Slate (softer dark)']] },
    { key: 'posterSize', type: 'select', label: 'Poster size', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']] },
    { key: 'homeRows', type: 'rows', label: 'Home page rows', hint: 'Turn rows on or off, and use the arrows to change their order.' },
  ],
  window: [
    { key: 'startPage', type: 'select', label: 'Open on', options: [['home', 'Home'], ['watchlist', 'My List'], ['server', 'My Server'], ['services', 'Services']] },
    { key: 'startMaximized', type: 'toggle', label: 'Start maximized' },
    { key: 'rememberWindow', type: 'toggle', label: 'Remember window size', hint: 'Reopens at the size you last used.' },
  ],
};

/* ---- applying prefs ------------------------------------------------------- */
function applyAppearance() {
  const p = state.prefs;
  const root = document.documentElement.style;
  root.setProperty('--accent', p.accent);
  document.body.dataset.theme = p.theme;
  root.setProperty('--poster-min', { s: '118px', m: '150px', l: '196px' }[p.posterSize] || '150px');
  root.setProperty('--sub-size', { s: 'clamp(16px, 2.2vw, 34px)', m: 'clamp(20px, 3vw, 46px)', l: 'clamp(24px, 3.8vw, 58px)', xl: 'clamp(28px, 4.6vw, 72px)' }[p.subsSize]);
  root.setProperty('--sub-color', p.subsColor);
  root.setProperty('--sub-bg', p.subsBackground ? 'rgba(0, 0, 0, .75)' : 'transparent');
  root.setProperty('--sub-bottom', { low: '8%', middle: '16%', high: '26%' }[p.subsPosition] || '8%');
}

function setPref(key, value) {
  state.prefs[key] = value;
  applyAppearance();
  saveStateSoon();
  if (typeof onPrefChanged === 'function') onPrefChanged(key); // player.js
}

/* ---- page ------------------------------------------------------------------ */
let settingsTab = 'accounts';
function renderSettings() {
  view.innerHTML = `<h1>Settings</h1>
    <div class="tabs settings-tabs">${SETTINGS_TABS.filter(([id]) => !(REMOTE && id === 'window')).map(([id, label]) =>
      `<button class="btn" data-stab="${id}" aria-pressed="${id === settingsTab}">${label}</button>`).join('')}</div>
    <div id="settings-body"></div>`;
  renderSettingsTab();
}

function renderSettingsTab() {
  const body = $('#settings-body');
  if (settingsTab === 'accounts') {
    body.innerHTML = accountsHtml();
    if (hasHost) bridge('drm_browser').then(name => {
      const note = $('#drm-note');
      if (note) note.insertAdjacentHTML('beforeend', name ? ` App windows will use <b>${esc(name)}</b>.`
        : ' <b>No Chrome-type browser was found</b>, so they will open in your web browser instead. Installing Google Chrome, Brave or Edge fixes this.');
    }).catch(() => {});
  }
  else if (settingsTab === 'data') body.innerHTML = dataHtml();
  else {
    body.innerHTML = `<div class="panel">${FIELDS[settingsTab].map(fieldHtml).join('')}</div>`
      + (settingsTab === 'subtitles' ? `<div class="subs-preview"><div class="subs-sample"><span>This is how subtitles will look.<br>They update as you change these settings.</span></div></div>` : '')
      + (settingsTab === 'window' ? '<p class="muted">Window settings take effect the next time you open Kamen Rider Hub.</p>' : '')
      + '<p class="muted saved-note">Changes save automatically.</p>';
  }
}

function fieldHtml(f) {
  const v = state.prefs[f.key];
  const text = `<span class="setting-text"><b>${esc(f.label)}</b>${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</span>`;
  switch (f.type) {
    case 'toggle':
      return `<label class="setting">${text}<input type="checkbox" class="switch" data-pref="${f.key}" ${v ? 'checked' : ''}></label>`;
    case 'select':
      return `<div class="setting">${text}<select data-pref="${f.key}">${f.options.map(([val, label]) =>
        `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div>`;
    case 'range':
      return `<div class="setting">${text}<span class="range"><input type="range" data-pref="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}">
        <output>${v}${f.unit || ''}</output></span></div>`;
    case 'swatch':
      return `<div class="setting">${text}<span class="swatches">${f.options.map(([val, label]) =>
        `<button class="swatch" data-swatch="${f.key}" data-value="${esc(val)}" title="${esc(label)}" aria-pressed="${val === v}" style="background:${esc(val)}"></button>`).join('')}</span></div>`;
    case 'rows':
      return `<div class="setting setting-block">${text}<ol class="row-list">${v.map((r, i) => `<li>
          <label><input type="checkbox" data-row-on="${r.id}" ${r.on ? 'checked' : ''}> ${esc(HOME_ROWS[r.id])}</label>
          <span><button class="btn small" data-row-move="${r.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
          <button class="btn small" data-row-move="${r.id}" data-dir="1" ${i === v.length - 1 ? 'disabled' : ''} title="Move down">↓</button></span>
        </li>`).join('')}</ol></div>`;
  }
  return '';
}

function accountsHtml() {
  const s = state.settings;
  return `
  <div class="panel">
    <h3>TMDB — search & "where to watch"</h3>
    <p class="muted">Free key from <a href="https://www.themoviedb.org/settings/api">themoviedb.org/settings/api</a>. Paste either the API key or the API Read Access Token.</p>
    <div class="field"><label>TMDB key or token</label><input id="set-tmdb" type="password" value="${esc(s.tmdbKey)}"></div>
    <div class="field"><label>Your country (2-letter code — availability differs by country)</label><input id="set-region" maxlength="2" value="${esc(s.region)}" style="width:80px;text-transform:uppercase"></div>
  </div>
  <div class="panel">
    <h3>Jellyfin — your own server</h3>
    <p class="muted">In Jellyfin web: Dashboard → API Keys → + to create one.</p>
    <div class="field"><label>Server address</label><input id="set-jfurl" placeholder="http://localhost:8096" value="${esc(s.jfUrl)}"></div>
    <div class="field"><label>API key</label><input id="set-jfkey" type="password" value="${esc(s.jfKey)}"></div>
    <button class="btn" id="test-jf">Test connection</button> <span id="jf-status" class="muted"></span>
  </div>
  <div class="panel">
    <h3>My services</h3>
    <p class="muted">Tick the ones you subscribe to. "Open" buttons search that service for the title — edit the link if a service changes its site.</p>
    <div class="svc-edit svc-head"><span></span><span>Service</span><span>Opens in</span><span>Search link</span></div>
    ${state.services.map(v => `<div class="svc-edit">
        <input type="checkbox" data-svc-on="${esc(v.id)}" ${v.enabled ? 'checked' : ''}>
        <b>${esc(v.name)}</b>
        <select data-svc-open="${esc(v.id)}">${Object.entries(OPEN_MODES).filter(([m]) => m !== 'desktop' || v.apps).map(([m, label]) =>
          `<option value="${m}" ${v.open === m ? 'selected' : ''} ${v.drm && m === 'app' ? 'disabled' : ''}>${m === 'desktop' ? `${esc(v.apps[0].name)} app` : label}${v.drm && m === 'app' ? ' (not possible)' : ''}</option>`).join('')}</select>
        <input type="text" data-svc-search="${esc(v.id)}" value="${esc(v.search)}">
      </div>`).join('')}
    <p class="muted" id="drm-note">Netflix, Disney+, HBO Max, Prime Video, Hulu and Apple TV+ protect their videos with copy protection (DRM)
    that Kamen Rider Hub's built-in viewer can't play, so they can't open inside Kamen Rider Hub. "Its own app window" opens them through a Chrome-type browser
    with no tabs or address bar, using the logins you already have there.</p>
  </div>
  <button class="btn primary" id="save-settings">Save settings</button>`;
}

function readSettingsForm() {
  const s = state.settings;
  let newUrl = $('#set-jfurl').value.trim().replace(/\/+$/, '');
  if (!newUrl && $('#set-jfkey').value.trim()) newUrl = 'http://localhost:8096';
  if (newUrl && !/^https?:\/\//i.test(newUrl)) newUrl = 'http://' + newUrl;
  $('#set-jfurl').value = newUrl;
  if (newUrl !== s.jfUrl) s.jfUserId = '';
  s.tmdbKey = $('#set-tmdb').value.trim();
  s.region = ($('#set-region').value.trim() || 'US').toUpperCase();
  s.jfUrl = newUrl;
  s.jfKey = $('#set-jfkey').value.trim();
  state.services.forEach(v => {
    v.enabled = document.querySelector(`[data-svc-on="${v.id}"]`).checked;
    v.search = document.querySelector(`[data-svc-search="${v.id}"]`).value.trim() || v.search;
    v.open = document.querySelector(`[data-svc-open="${v.id}"]`).value || v.open;
  });
  providerCache.clear();
}

/* ---- data & privacy -------------------------------------------------------- */
function dataHtml() {
  return `
  <div class="panel">
    <h3>Backup</h3>
    <p class="muted">Save your list, services and settings to a file, or restore them from one — handy before reinstalling or when moving to a new computer.</p>
    <label class="setting"><span class="setting-text"><b>Include API keys in the backup</b><small>Only turn this on if you'll keep the file private.</small></span><input type="checkbox" class="switch" id="bk-keys"></label>
    ${REMOTE ? '<p class="muted">Backups are made on the laptop (Kamen Rider Hub → Settings → Data & privacy).</p>' : '<div class="actions"><button class="btn" data-act="export">Export backup…</button><button class="btn" data-act="import">Import backup…</button></div>'}
  </div>
  <div class="panel">
    <h3>Clear data</h3>
    <div class="actions">
      <button class="btn" data-act="clear-list">Clear My List (${state.watchlist.length} title${state.watchlist.length === 1 ? '' : 's'})</button>
      <button class="btn" data-act="unhide-resume">Show hidden Continue Watching items (${Object.keys(state.prefs.hiddenResume || {}).length})</button>
      <button class="btn" data-act="unhide-watched">Show hidden Recently Watched items (${Object.keys(state.prefs.hiddenWatched || {}).length})</button>
      <button class="btn" data-act="unhide-nextup">Show hidden Next Up items (${Object.keys(state.prefs.hiddenNextUp || {}).length})</button>
      <button class="btn" data-act="reset-prefs">Reset settings to defaults</button>
      <button class="btn" data-act="forget-keys">Forget API keys</button>
    </div>
    <p class="muted">Your watch progress lives on your Jellyfin server, so none of these touch it.</p>
  </div>
  <div class="panel">
    <h3>Privacy</h3>
    <p class="muted">Kamen Rider Hub keeps everything on this computer, in <code>~/.config/mediahub/</code> (only your user account can read it).
    It only talks to TMDB (to search and look up where titles stream) and your own Jellyfin server. Nothing else is collected or sent anywhere.</p>
  </div>
  <p class="muted attribution-note">Catalog data from TMDB. Streaming availability from JustWatch.
  This app uses the TMDB API but is not endorsed or certified by TMDB.</p>`;
}

async function exportBackup() {
  const withKeys = $('#bk-keys')?.checked;
  const settings = { ...state.settings };
  if (!withKeys) { delete settings.tmdbKey; delete settings.jfKey; delete settings.jfUserId; }
  const backup = { app: 'mediahub', version: 1, exportedAt: new Date().toISOString(), settings, services: state.services, watchlist: state.watchlist, prefs: state.prefs };
  const name = `mediahub-backup-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    const path = await bridge('save_file', { name, content: JSON.stringify(backup, null, 2) });
    if (path) toast(`Backup saved to ${path}`);
  } catch (e) { toast('Could not save the backup: ' + e.message); }
}

async function importBackup() {
  let file;
  try { file = await bridge('open_file', {}); } catch (e) { return toast('Could not open the file: ' + e.message); }
  if (!file) return;
  let b;
  try { b = JSON.parse(file.content); } catch { return toast("That file isn't a Kamen Rider Hub backup."); }
  if (b?.app !== 'mediahub') return toast("That file isn't a Kamen Rider Hub backup.");
  if (!confirm(`Replace your list (${state.watchlist.length} titles) and settings with the backup from ${(b.exportedAt || '').slice(0, 10) || 'that file'}?`)) return;
  state.settings = { ...state.settings, ...(b.settings || {}) }; // keeps your current keys if the backup has none
  if (Array.isArray(b.watchlist)) state.watchlist = b.watchlist;
  if (Array.isArray(b.services)) {
    const byId = Object.fromEntries(b.services.map(s => [s.id, s]));
    state.services = state.services.map(s => {
      const open = byId[s.id]?.open;
      return { ...s, enabled: byId[s.id]?.enabled ?? s.enabled, search: byId[s.id]?.search || s.search, open: OPEN_MODES[open] && !(s.drm && open === 'app') ? open : s.open };
    });
  }
  state.prefs = mergePrefs(b.prefs);
  providerCache.clear();
  await saveState();
  applyAppearance();
  renderSettings();
  toast('Backup restored');
}

const DATA_ACTIONS = {
  export: exportBackup,
  import: importBackup,
  'clear-list': () => {
    if (!state.watchlist.length) return toast('My List is already empty');
    if (!confirm(`Remove all ${state.watchlist.length} titles from My List? This can't be undone (unless you have a backup).`)) return;
    state.watchlist = [];
    saveState(); renderSettingsTab(); toast('My List cleared');
  },
  'unhide-resume': () => {
    const n = Object.keys(state.prefs.hiddenResume || {}).length;
    if (!n) return toast('Nothing is hidden');
    state.prefs.hiddenResume = {};
    saveState(); renderSettingsTab(); toast(`${n} item${n === 1 ? '' : 's'} back in Continue Watching`);
  },
  'unhide-watched': () => {
    const n = Object.keys(state.prefs.hiddenWatched || {}).length;
    if (!n) return toast('Nothing is hidden');
    state.prefs.hiddenWatched = {};
    saveState(); renderSettingsTab(); toast(`${n} item${n === 1 ? '' : 's'} back in Recently Watched`);
  },
  'unhide-nextup': () => {
    const n = Object.keys(state.prefs.hiddenNextUp || {}).length;
    if (!n) return toast('Nothing is hidden');
    state.prefs.hiddenNextUp = {};
    saveState(); renderSettingsTab(); toast(`${n} item${n === 1 ? '' : 's'} back in Next Up`);
  },
  'reset-prefs': () => {
    if (!confirm('Reset playback, audio, subtitle, appearance and window settings to their defaults? Your API keys and list are kept.')) return;
    state.prefs = mergePrefs({});
    saveState(); applyAppearance(); renderSettingsTab(); toast('Settings reset');
  },
  'forget-keys': () => {
    if (!confirm('Remove your TMDB key and Jellyfin API key from this computer? Search and your server stop working until you add them again.')) return;
    Object.assign(state.settings, { tmdbKey: '', jfKey: '', jfUserId: '' });
    providerCache.clear();
    saveState(); renderSettingsTab(); toast('API keys removed');
  },
};

/* ---- events ----------------------------------------------------------------- */
function prefValueFrom(el) {
  const key = el.dataset.pref;
  if (el.type === 'checkbox') return el.checked;
  return typeof DEFAULT_PREFS[key] === 'number' ? Number(el.value) : el.value;
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.matches('[data-pref]')) setPref(el.dataset.pref, prefValueFrom(el));
  if (el.matches('[data-row-on]')) {
    const row = state.prefs.homeRows.find(r => r.id === el.dataset.rowOn);
    if (row) { row.on = el.checked; setPref('homeRows', state.prefs.homeRows); }
  }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.matches('input[type=range][data-pref]')) {
    el.parentElement.querySelector('output').textContent = el.value + '%';
    setPref(el.dataset.pref, Number(el.value));
  }
});
document.addEventListener('click', e => {
  const t = e.target;
  const tab = t.closest('[data-stab]');
  if (tab) {
    settingsTab = tab.dataset.stab;
    document.querySelectorAll('[data-stab]').forEach(b => b.setAttribute('aria-pressed', b === tab));
    return renderSettingsTab();
  }
  const sw = t.closest('[data-swatch]');
  if (sw) {
    setPref(sw.dataset.swatch, sw.dataset.value);
    sw.parentElement.querySelectorAll('.swatch').forEach(b => b.setAttribute('aria-pressed', b === sw));
    return;
  }
  const mv = t.closest('[data-row-move]');
  if (mv) {
    const rows = state.prefs.homeRows;
    const i = rows.findIndex(r => r.id === mv.dataset.rowMove);
    const j = i + Number(mv.dataset.dir);
    if (i < 0 || j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    setPref('homeRows', rows);
    return renderSettingsTab();
  }
  const act = t.closest('[data-act]');
  if (act && DATA_ACTIONS[act.dataset.act]) return DATA_ACTIONS[act.dataset.act]();
});
