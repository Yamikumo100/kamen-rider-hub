'use strict';

/* =========================================================================
   Bridge to the Python host (mediahub.py). Falls back to localStorage +
   window.fetch when opened in a normal browser, so the UI can be previewed.
   ========================================================================= */
// Windows version (mediahub_windows.py): Edge WebView2 through pywebview, which answers on window.pywebview.api
const isPyWebview = new URLSearchParams(location.search).get('host') === 'pywebview';
const pyReady = isPyWebview && new Promise(resolve => {
  if (window.pywebview?.api?.bridge) resolve();
  else window.addEventListener('pywebviewready', () => resolve(), { once: true });
});
const hasHost = isPyWebview || !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge);
// On the TV, Kamen Rider Hub is served by the laptop (tv_server.py) and shown inside TvLauncher
const REMOTE = window.MH_REMOTE || null;                 // { jfUrl } set by tv_server.py
// Which device is this? MediaHubTV = TvLauncher on the Google TV; MediaHubPhone = the Android phone app.
// (A phone browser opening the TV server's address also gets the phone layout.)
const isPhone = !!window.MediaHubPhone || (!!REMOTE && !window.MediaHubTV && matchMedia('(pointer: coarse)').matches);
// (the Windows app has a TV mode too: ?mode=tv, switched with the button at the bottom of the menu)
const isTV = !!window.MediaHubTV || (!!REMOTE && !isPhone) || (isPyWebview && new URLSearchParams(location.search).get('mode') === 'tv');
const NATIVE = window.MediaHubTV || window.MediaHubPhone || null;   // the Android side, if any
// Moving a highlight with arrows / OK / Back: always on the TV, and anywhere a game controller is in use (gamepad.js)
const padNav = () => isTV || document.body.classList.contains('pad');
const bridge = (() => {
  let n = 0;
  const pending = new Map();
  window.__bridgeReply = (id, ok, data) => {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    ok ? p.resolve(data) : p.reject(new Error(data));
  };
  return async (cmd, args = {}) => {
    if (REMOTE) {                                          // TV: ask the laptop
      const r = await fetch('/api/bridge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cmd, args }) });
      const res = await r.json().catch(() => ({ ok: false, data: `Kamen Rider Hub server error ${r.status}` }));
      if (!res.ok) throw new Error(res.data || res.error || 'Kamen Rider Hub server error');
      return res.data;
    }
    if (isPyWebview) {
      await pyReady;
      const res = await window.pywebview.api.bridge(JSON.stringify({ cmd, args }));
      if (!res || !res.ok) throw new Error(res ? res.data : 'Kamen Rider Hub: no answer');
      return res.data;
    }
    if (!hasHost) {
      if (cmd === 'log') return;
      if (cmd === 'save_file') { // browser preview: download instead of a save dialog
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([args.content], { type: 'application/json' })), download: args.name });
        a.click();
        return args.name;
      }
      if (cmd === 'open_file') return new Promise(resolve => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
        input.onchange = async () => resolve(input.files[0] ? { name: input.files[0].name, content: await input.files[0].text() } : null);
        input.click();
      });
      if (cmd === 'load_state') return JSON.parse(localStorage.getItem('mediahub') || 'null');
      if (cmd === 'save_state') return localStorage.setItem('mediahub', JSON.stringify(args.state));
      if (cmd === 'open_url') return window.open(args.url, '_blank');
      if (cmd === 'http_get' || cmd === 'http_request') {
        const body = args.json != null ? JSON.stringify(args.json) : undefined;
        const headers = { ...args.headers, ...(body ? { 'Content-Type': 'application/json' } : {}) };
        const r = await fetch(args.url, { method: args.method || 'GET', headers, body });
        return { status: r.status, body: await r.text() };
      }
    }
    return new Promise((resolve, reject) => {
      const id = ++n;
      pending.set(id, { resolve, reject });
      window.webkit.messageHandlers.bridge.postMessage(JSON.stringify({ id, cmd, args }));
    });
  };
})();

// Windows: links to other sites open in your browser, not inside Kamen Rider Hub
// (on Linux mediahub.py does this itself; on window, so the page's own link handlers go first)
if (isPyWebview) window.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented) return;
  const url = new URL(a.getAttribute('href'), location.href);
  if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return;
  e.preventDefault();
  bridge('open_url', { url: url.href });
});

// Windows: the TV mode / PC mode switch, at the bottom of the menu
if (isPyWebview) window.addEventListener('DOMContentLoaded', () => {
  const b = Object.assign(document.createElement('button'), { id: 'mode-switch', className: 'mode-switch', type: 'button' });
  b.innerHTML = isTV ? '🖥️ PC mode' : '📺 TV mode';
  b.title = isTV ? 'Back to the normal PC layout' : 'Full screen, big layout for a TV, works with a controller';
  b.onclick = () => { b.disabled = true; bridge('set_mode', { tv: !isTV }).catch(e => { b.disabled = false; toast('Could not switch: ' + e.message); }); };
  document.querySelector('nav')?.appendChild(b);
});

// Windows: a video going full screen takes the whole window with it (else the title bar stays)
if (isPyWebview) for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
  document.addEventListener(ev, () => bridge('window_fullscreen', { on: !!(document.fullscreenElement || document.webkitFullscreenElement) }).catch(() => {}));

// Send warnings and errors to the terminal that started the app (helps debugging)
if (hasHost) {
  const send = (level, parts) => bridge('log', { level, msg: parts.map(p => (p instanceof Error ? p.stack || p.message : typeof p === 'string' ? p : JSON.stringify(p))).join(' ') }).catch(() => {});
  for (const level of ['warn', 'error', 'info']) {
    const orig = console[level].bind(console);
    console[level] = (...a) => { orig(...a); send(level, a); };
  }
  window.addEventListener('error', e => send('error', [`${e.message} @ ${e.filename}:${e.lineno}`]));
  window.addEventListener('unhandledrejection', e => send('error', ['unhandled:', e.reason]));
}

/* =========================================================================
   State
   ========================================================================= */
// drm: copy-protected video that only Chrome-type browsers can play, so these
// open in their own Chrome app window; the others can open inside Kamen Rider Hub.
// {q} is replaced by the title. Search URLs are editable in Settings, since
// services change their sites now and then.
const DEFAULT_SERVICES = [
  { id: 'netflix', drm: true, name: 'Netflix',      color: '#e50914', home: 'https://www.netflix.com/browse',        search: 'https://www.netflix.com/search?q={q}',                 match: ['netflix'] },
  { id: 'disney', drm: true,  name: 'Disney+',      color: '#0e3b9c', home: 'https://www.disneyplus.com/home',       search: 'https://www.disneyplus.com/search?q={q}',              match: ['disney'] },
  { id: 'max', drm: true,     name: 'HBO Max',      color: '#5822b4', home: 'https://play.hbomax.com/',              search: 'https://play.hbomax.com/search?q={q}',                 match: ['max', 'hbo'] },
  { id: 'prime', drm: true,   name: 'Prime Video',  color: '#1399ff', home: 'https://www.amazon.com/gp/video/storefront', search: 'https://www.amazon.com/s?k={q}&i=instant-video', match: ['prime video', 'amazon video'] },
  { id: 'hulu', drm: true,    name: 'Hulu',         color: '#1ce783', home: 'https://www.hulu.com/hub/home',         search: 'https://www.hulu.com/search?q={q}',                    match: ['hulu'] },
  { id: 'appletv', drm: true, name: 'Apple TV+',    color: '#333333', home: 'https://tv.apple.com/',                 search: 'https://tv.apple.com/search?term={q}',                 match: ['apple tv'] },
  { id: 'youtube', apps: [{ id: 'rocks.shy.VacuumTube.desktop', name: 'VacuumTube' }], name: 'YouTube',      color: '#ff0033', home: 'https://www.youtube.com/',              search: 'https://www.youtube.com/results?search_query={q}',     match: ['youtube'] },
  { id: 'twitch',  name: 'Twitch',       color: '#9146ff', home: 'https://www.twitch.tv/',                search: 'https://www.twitch.tv/search?term={q}',                match: ['twitch'] },
];

// Home page rows, in default order
const HOME_ROWS = {
  resume: 'Continue Watching', nextup: 'Next Up', watching: 'Watching on your services', want: 'Up next on your list',
  recent: 'Recently added to your server', watched: 'Recently Watched', recs: 'Recommended for you', trending: 'Trending this week',
};
// Everything on the Settings page except accounts (see settings.js)
const DEFAULT_PREFS = {
  // playback
  autoplayNext: true, resume: true, skipSeconds: 10, defaultSpeed: 1, hideControlsAfter: 3, fullscreenPlayer: false,
  // audio
  audioLang: '', volume: 100, rememberVolume: true,
  // subtitles
  subsMode: 'auto', subsLang: 'eng', subsSize: 'm', subsColor: '#ffffff', subsBackground: false, subsPosition: 'low',
  // appearance
  accent: '#e50914', theme: 'rider', posterSize: 'm', homeRows: Object.keys(HOME_ROWS).map(id => ({ id, on: true })),
  // window (read by mediahub.py at start-up)
  startPage: 'home', startMaximized: false, rememberWindow: true,
  // Recently Watched items you've hidden: { [jellyfin id]: time hidden }. They come back if watched again.
  hiddenWatched: {},
  // Continue Watching items you've removed (same idea; your place in them is kept)
  hiddenResume: {},
  hiddenNextUp: {},   // Next Up episodes you removed (back once you watch more of that show)
};

// How a service opens: inside Kamen Rider Hub, its own app window (Chrome), the default
// browser, or a desktop app you have installed for it (e.g. VacuumTube for YouTube)
const OPEN_MODES = { app: 'Inside Kamen Rider Hub', window: 'Its own app window', browser: 'My web browser', desktop: 'Installed app' };
const defaultOpenMode = s => (s.apps ? 'desktop' : s.drm ? 'window' : 'app');

let state = {
  settings: { tmdbKey: '', region: 'US', jfUrl: '', jfKey: '', jfUserId: '' },
  prefs: structuredClone(DEFAULT_PREFS),
  services: DEFAULT_SERVICES.map(s => ({ ...s, enabled: true, open: defaultOpenMode(s) })),
  watchlist: [], // {key, tmdbId, type, title, year, poster, status: want|watching|done, addedAt}
  cache: {},     // last Trending / recommendations, shown when you're offline
  yt: {},        // where you are in the shows that stream on YouTube (youtube.js)
};
const providerCache = new Map(); // "movie:123" -> providers for region

async function loadState() {
  const saved = await bridge('load_state');
  if (!saved) return;
  state.settings = { ...state.settings, ...saved.settings };
  state.watchlist = saved.watchlist || [];
  state.cache = saved.cache || {};
  state.yt = saved.yt || {};
  state.prefs = mergePrefs(saved.prefs);
  // merge saved service prefs onto defaults (keeps new defaults, keeps user edits)
  const savedById = Object.fromEntries((saved.services || []).map(s => [s.id, s]));
  state.services = DEFAULT_SERVICES.map(d => ({ ...d, enabled: true, ...(savedById[d.id] || {}), match: d.match, drm: !!d.drm, home: d.home, apps: d.apps }));
  state.services.forEach(s => {
    if (!OPEN_MODES[s.open] || (s.drm && s.open === 'app') || (s.open === 'desktop' && !s.apps)) s.open = defaultOpenMode(s);
  });
  if (!saved.prefs?.riderStyle) {          // one-time switch: the Kamen Rider look (black & rider red)
    state.prefs.theme = 'rider';
    state.prefs.accent = '#e50914';
    state.prefs.riderStyle = true;
  }
  if (!saved.prefs?.youtubeVacuumTube) { // one-time switch: YouTube now opens in VacuumTube
    const yt = state.services.find(s => s.id === 'youtube');
    if (yt) yt.open = 'desktop';
    state.prefs.youtubeVacuumTube = true;
  }
}
const saveState = () => bridge('save_state', { state }).catch(e => toast('Could not save: ' + e.message));
let saveTimer;
const saveStateSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveState, 400); };

// Saved prefs on top of defaults; keeps the saved row order and adds any new rows
function mergePrefs(saved = {}) {
  const prefs = { ...structuredClone(DEFAULT_PREFS), ...saved };
  const rows = (saved.homeRows || []).filter(r => HOME_ROWS[r.id]);
  for (const id of Object.keys(HOME_ROWS)) if (!rows.some(r => r.id === id)) rows.push({ id, on: true });
  prefs.homeRows = rows;
  return prefs;
}

/* =========================================================================
   Helpers
   ========================================================================= */
const $ = sel => document.querySelector(sel);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const openUrl = url => bridge('open_url', { url });
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}
async function pool(items, limit, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) { try { await fn(queue.shift()); } catch { /* ignore one failure */ } }
  }));
}
const tmdbImg = (path, size = 'w342') => path ? `https://image.tmdb.org/t/p/${size}${path}` : '';
const yearOf = d => (d || '').slice(0, 4);

/* =========================================================================
   TMDB (catalog + "where to watch")
   ========================================================================= */
const hasTmdb = () => !!state.settings.tmdbKey.trim();

/* ---- Offline: your own server keeps working; only TMDB needs the internet ---- */
let offline = false;
class OfflineError extends Error {}
const isNetError = e => /Network error|Temporary failure|Name or service|timed out|Errno|Failed to fetch|NetworkError/i.test(e?.message || '');
const offlineMsg = "Needs internet — you're offline right now";
let onlineTimer;
function setOffline(v) {
  if (offline === v) return;
  offline = v;
  $('#offline-banner')?.classList.toggle('hidden', !v);
  clearInterval(onlineTimer);
  if (v) {
    onlineTimer = setInterval(async () => {                    // check every 20 s for the internet coming back
      if (await bridge('net_status').catch(() => false)) setOffline(false);
    }, 20000);
  } else {
    toast("You're back online");
    if (!playerOpen() && ['home', 'watchlist'].includes(currentView)) show(currentView);
  }
}

async function tmdb(path, params = {}) {
  const key = state.settings.tmdbKey.trim();
  if (!key) throw new Error('Add your TMDB key in Settings');
  const u = new URL('https://api.themoviedb.org/3' + path);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  const headers = { accept: 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // v4 read token
  else u.searchParams.set('api_key', key);                             // v3 key
  if (offline) throw new OfflineError(offlineMsg);
  let r;
  try { r = await bridge('http_get', { url: u.toString(), headers }); }
  catch (e) { if (isNetError(e)) { setOffline(true); throw new OfflineError(offlineMsg); } throw e; }
  if (r.status === 401) throw new Error('TMDB rejected the key — check it in Settings');
  if (r.status !== 200) throw new Error(`TMDB error ${r.status}`);
  return JSON.parse(r.body);
}
// Normalise a TMDB result into our item shape
const fromTmdb = (r, type = r.media_type) => ({
  key: `${type}:${r.id}`, tmdbId: r.id, type,
  title: r.title || r.name, year: yearOf(r.release_date || r.first_air_date),
  poster: r.poster_path || '', backdrop: r.backdrop_path || '', overview: r.overview || '',
});

function serviceForProvider(name) {
  const n = name.toLowerCase();
  return state.services.find(s => s.match.some(m => new RegExp(`\\b${m}\\b`).test(n)));
}
async function getProviders(item) {
  if (providerCache.has(item.key)) return providerCache.get(item.key);
  const data = await tmdb(`/${item.type}/${item.tmdbId}/watch/providers`);
  const p = data.results?.[state.settings.region] || {};
  providerCache.set(item.key, p);
  return p;
}
// Which of *my enabled* services stream this (subscription / free / ads)
function myStreamingServices(p) {
  const out = new Map();
  for (const prov of [...(p.flatrate || []), ...(p.free || []), ...(p.ads || [])]) {
    const s = serviceForProvider(prov.provider_name);
    if (s && s.enabled) out.set(s.id, s);
  }
  return [...out.values()];
}
const launchOn = (svc, title) => { lastLaunchTitle = title; return openService(svc, svc.search.replace('{q}', encodeURIComponent(title))); };

// The title being searched for, from a service search URL (for the VacuumTube hint)
let lastLaunchTitle = '';
const itemTitleFor = () => lastLaunchTitle;

// Open a service page the way chosen in Settings → Accounts & services
async function openService(svc, url) {
  if (NATIVE) {                                            // TV / phone: open the service's own app
    const ok = NATIVE.openService(svc.id, url, lastLaunchTitle || '');
    toast(ok ? `Opening ${svc.name}…` : `${svc.name} isn't installed on this ${isTV ? 'TV' : 'phone'}`);
    return;
  }
  const mode = svc.drm && svc.open === 'app' ? 'window' : svc.open || defaultOpenMode(svc);
  if (!hasHost || mode === 'browser') { toast(`Opening ${svc.name} in your browser…`); return openUrl(url); }
  if (mode === 'desktop' && svc.apps) {
    try {
      const name = await bridge('launch_desktop_app', { id: svc.apps[0].id });
      const searching = url !== svc.home && itemTitleFor(url);
      toast(searching ? `Opening ${name} — search for “${searching}” there` : `Opening ${name}…`);
      return;
    } catch {
      toast(`${svc.apps[0].name} isn't installed, so ${svc.name} opens inside Kamen Rider Hub`);
      return bridge('open_in_app', { id: svc.id, name: svc.name, url }).catch(e => toast(e.message));
    }
  }
  if (mode === 'app') return bridge('open_in_app', { id: svc.id, name: svc.name, url }).catch(e => toast(e.message));
  try {
    const browser = await bridge('open_app_window', { url });
    toast(`Opening ${svc.name} in its own window (${browser})…`);
  } catch {
    toast(`Couldn't find Chrome, Brave or Edge, so ${svc.name} opens in your browser`);
    openUrl(url);
  }
}

/* =========================================================================
   Jellyfin (self-hosted — can play inside the app)
   ========================================================================= */
const hasJf = () => !!(state.settings.jfUrl && state.settings.jfKey);
// On the TV, Jellyfin is reached at the laptop's address instead of localhost
const jfBase = () => ((REMOTE && REMOTE.jfUrl) || state.settings.jfUrl).replace(/\/+$/, '');
const jfAuth = () => ({
  Authorization: `MediaBrowser Client="MediaHub", Device="Linux Desktop", DeviceId="mediahub-desktop", Version="0.1.0", Token="${state.settings.jfKey}"`,
});
async function jf(path, params = {}) {
  if (!state.settings.jfUrl) throw new Error('Enter your server address, e.g. http://localhost:8096');
  if (!state.settings.jfKey) throw new Error('Paste your Jellyfin API key');
  const u = new URL(jfBase() + path);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await bridge('http_get', { url: u.toString(), headers: { accept: 'application/json', ...jfAuth() } });
  if (r.status === 401) throw new Error('Jellyfin rejected the API key');
  if (r.status !== 200) throw new Error(`Jellyfin error ${r.status}`);
  return JSON.parse(r.body);
}
async function jfUserId() {
  if (state.settings.jfUserId) return state.settings.jfUserId;
  const users = await jf('/Users');
  const admin = users.find(u => u.Policy?.IsAdministrator) || users[0];
  if (!admin) throw new Error('No users on the Jellyfin server yet');
  state.settings.jfUserId = admin.Id;
  saveState();
  return admin.Id;
}
const jfKeyParam = () => `ApiKey=${encodeURIComponent(state.settings.jfKey)}&api_key=${encodeURIComponent(state.settings.jfKey)}`;
// The tag is the picture's version: when a picture changes on the server, its link
// changes too, so the app never shows an old saved copy.
const jfImg = (id, h = 360, tag = '') => `${jfBase()}/Items/${id}/Images/Primary?maxHeight=${h}&quality=90${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`;
const imgTag = it => it?.ImageTags?.Primary || '';
async function jfItems(params) {
  const userId = await jfUserId();
  const res = await jf('/Items', { userId, Recursive: 'true', Fields: 'Overview,ProductionYear', ...params });
  return res.Items || [];
}
const jfSearch = (q, types = 'Movie,Series,Episode') => jfItems({ searchTerm: q, IncludeItemTypes: types, Limit: 30 });

/* =========================================================================
   Cards
   ========================================================================= */
function tmdbCard(item, { chip } = {}) {
  const img = item.poster ? `<img loading="lazy" src="${esc(tmdbImg(item.poster))}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ph',textContent:this.closest('.card').querySelector('.title').textContent}))">` : `<span class="ph">${esc(item.title)}</span>`;
  return `<div class="card" data-key="${esc(item.key)}">
    <div class="poster">${img}${chip ? `<span class="chip">${esc(chip)}</span>` : ''}</div>
    <div class="title" title="${esc(item.title)}">${esc(item.title)}</div>
    <div class="meta">${esc(item.year)} · ${item.type === 'tv' ? 'Series' : 'Movie'}</div>
    <div class="badges" data-badges="${esc(item.key)}"></div>
  </div>`;
}
function jfCard(it) {
  const sub = it.Type === 'Episode' ? `${it.SeriesName || ''} · S${it.ParentIndexNumber ?? '?'}E${it.IndexNumber ?? '?'}`
    : it.Type === 'BoxSet' ? `Collection · ${it.ChildCount || it.parts || ''} part${(it.ChildCount || it.parts) === 1 ? '' : 's'}`
    : `${it.ProductionYear || ''} · ${it.Type === 'Series' ? 'Series' : 'Movie'}`;
  return `<div class="card" data-jf="${esc(it.Id)}" data-jftype="${esc(it.Type)}" data-jfname="${esc(it.Name)}">
    <div class="poster"><img loading="lazy" src="${esc(it.coverId ? jfImg(it.coverId, 360, it.coverTag) : jfImg(it.Id, 360, imgTag(it)))}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ph',textContent:this.closest('.card').dataset.jfname}))"></div>
    <div class="title" title="${esc(it.Name)}">${esc(it.Name)}</div>
    <div class="meta">${esc(sub)}</div>
    <div class="badges"><span class="badge server">▶ My server</span></div>
  </div>`;
}
// Items shown on screen, so card clicks can find them
const itemsOnScreen = new Map();
function remember(items) { items.forEach(i => itemsOnScreen.set(i.key, i)); return items; }

// Fill in "on Netflix / on Hulu" badges after cards render
async function fillBadges(items) {
  if (!hasTmdb()) return;
  await pool(items, 6, async item => {
    const p = await getProviders(item);
    const el = document.querySelector(`[data-badges="${CSS.escape(item.key)}"]`);
    if (!el) return;
    const mine = myStreamingServices(p);
    el.innerHTML = mine.length
      ? mine.map(s => `<span class="badge svc" style="background:${esc(s.color)}">${esc(s.name)}</span>`).join('')
      : (p.rent || p.buy ? '<span class="badge">Rent / buy</span>' : '<span class="badge">Not streaming</span>');
  });
}

/* =========================================================================
   Views
   ========================================================================= */
/* ---- motion: pictures fade in, pages glide in (style.css has the rest) */
const FADE_IMG = '.card .poster img, .episode img, .provider img';
// A picture that's still loading waits hidden ('wait'), then fades in ('in') once it arrives. Pictures are
// visible by default, so one that's already loaded (or anything this misses) just shows.
new MutationObserver(list => {
  for (const m of list) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    for (const img of n.matches(FADE_IMG) ? [n] : n.querySelectorAll(FADE_IMG)) if (!img.complete) img.classList.add('wait');
  }
}).observe(document.body, { childList: true, subtree: true });
const arrived = e => {
  const img = e.target;
  if (!img.classList?.contains('wait')) return;
  img.classList.replace('wait', 'in');
  setTimeout(() => img.classList.remove('in'), 450);       // (never left mid-fade if animations are paused)
};
document.addEventListener('load', arrived, true);
document.addEventListener('error', arrived, true);
let glideTimer;
function glideIn(el) {
  el.classList.remove('glide-in');
  void el.offsetWidth;                                     // (restart the animation)
  el.classList.add('glide-in');
  // (and take it off again afterwards, so the page can never be left mid-fade if animations are paused)
  clearTimeout(glideTimer);
  glideTimer = setTimeout(() => el.classList.remove('glide-in'), 400);
}
let currentView = 'home';
function setNav(name) {
  currentView = name;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
}
function show(name) {
  if (name !== currentView) { view.scrollTop = 0; glideIn(view); }   // (a new page starts at the top)
  setNav(name);
  ({ home: renderHome, watchlist: renderWatchlist, server: renderServer, history: renderHistory, services: renderServices, settings: renderSettings }[name])();
}

function setupCallout() {
  return `<div class="callout">
    <h3 style="margin-top:0">Welcome! Two quick setup steps</h3>
    <p>1. Get a free TMDB key so Kamen Rider Hub can search every service:
      <a href="https://www.themoviedb.org/settings/api">themoviedb.org/settings/api</a> (make a free account → API → copy the "API Read Access Token").</p>
    <p>2. Optional: connect your Jellyfin server to play your own movies here.</p>
    <button class="btn primary" data-go="settings">Open Settings</button>
  </div>`;
}

// Specials have no season/episode number (or season 0)
const isSpecial = it => it.ParentIndexNumber == null || it.ParentIndexNumber === 0 || it.IndexNumber == null;

// Wide card for an episode/movie on your server, with a red progress bar
function jfWideCard(it, opts = {}) {
  const ud = it.UserData || {};
  const pct = ud.PlayedPercentage || 0;
  const isEp = it.Type === 'Episode';
  const title = isEp ? it.SeriesName : it.Name;
  const label = isEp ? `${isSpecial(it) ? 'Special' : `S${it.ParentIndexNumber}:E${it.IndexNumber}`} · ${it.Name}` : (it.ProductionYear || '');
  const minsLeft = it.RunTimeTicks && ud.PlaybackPositionTicks ? Math.max(1, Math.round((it.RunTimeTicks - ud.PlaybackPositionTicks) / 6e8)) : 0;
  return `<div class="card wide" data-jf="${esc(it.Id)}" data-jftype="${esc(it.Type)}" data-jfname="${esc(isEp ? `${it.SeriesName} — ${it.Name}` : it.Name)}">
    <div class="poster"><img loading="lazy" src="${esc(jfImg(it.Id, 300, imgTag(it)))}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ph',textContent:this.closest('.card').dataset.jfname}))">
      <span class="play-hover">▶</span>
      ${opts.removable ? `<span class="card-actions">
        ${opts.removable === 'resume' ? `<button class="card-btn" data-restart="${esc(it.Id)}" title="Restart from the beginning">↺</button>` : ''}
        <button class="card-btn card-x" data-hide="${opts.removable}" data-hide-id="${esc(it.Id)}" title="Remove from ${HIDE_LISTS[opts.removable].label}">✕</button>
      </span>` : ''}
      ${pct ? `<div class="pbar"><i style="width:${Math.min(100, pct).toFixed(1)}%"></i></div>` : ''}
    </div>
    <div class="title" title="${esc(title)}">${esc(title)}</div>
    <div class="meta">${esc(label)}${minsLeft && pct ? ` · ${minsLeft} min left` : ''}</div>
  </div>`;
}

// A Home section that fills itself in, and hides itself if there's nothing to show.
// Home is drawn again after every video. Rows show what they had last time straight
// away (no "Loading…" flash, no jumping), and a row is only redrawn if it changed.
const homeCards = {}, homeSecHtml = {};                                     // section id -> its cards last time ('' = nothing)
const homeSecArgs = {};
// Grey cards in the shape of the real ones while a row loads (so nothing jumps when they arrive)
const skeletons = (wide = false, n = wide ? 4 : 6) =>
  Array.from({ length: n }, (_, i) => `<div class="skel${wide ? ' wide' : ''}" style="animation-delay:${i * 90}ms" aria-hidden="true"><div class="skel-poster"></div><div class="skel-line"></div><div class="skel-line short"></div></div>`).join('');
function homeSection(id, heading, wide = false) {
  homeSecArgs[id] = { heading, wide };
  return homeSectionHtml(id);
}
function homeSectionHtml(id) {
  const { heading, wide } = homeSecArgs[id], cards = homeCards[id];
  return `<section id="${id}"${cards === '' ? ' hidden' : ''}><h2>${heading}</h2><div class="row${wide ? ' wide-row' : ''}">${cards || skeletons(wide)}</div></section>`;
}
function fillSection(id, promise, render) {
  promise.then(items => {
    const sec = $('#' + id);
    if (!sec) return;
    const cards = items.map(render).join('');
    const same = cards === homeCards[id] && !sec.querySelector('.row > .spinner, .row > .skel, .row > .empty');
    homeCards[id] = cards;
    homeSecHtml[id] = homeSectionHtml(id);
    sec.hidden = !items.length;
    if (!same && items.length) swapKeepingFocus(sec.querySelector('.row'), cards);
  }).catch(e => {
    const sec = $('#' + id);
    if (!sec) return;
    if (e instanceof OfflineError) { if (!homeCards[id]) sec.hidden = true; return; }   // the offline banner explains it
    if (homeCards[id]) return;                                    // (keep showing what it had)
    sec.querySelector('.row').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  });
}

// ---- keeping your place (the highlight on the TV / with a controller) when things are redrawn
const cardSel = el => {
  for (const a of ['jf', 'key', 'ytPlay', 'ytShow']) if (el?.dataset?.[a])
    return `[data-${a.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(el.dataset[a])}"]`;
  return null;
};
let lastPlace = null;                                     // the last card you were on: {sec, sel, i}
document.addEventListener('focusin', e => notePlace(e.target));
function notePlace(el) {
  const c = el?.closest?.('#view .card, #view .tv-hero button');
  if (!c) return;
  const sec = c.closest('section');
  lastPlace = { sec: sec?.id, sel: cardSel(c), i: sec ? [...sec.querySelectorAll('.card, .tv-hero button')].indexOf(c) : -1 };
}
const focusLost = () => !document.activeElement || document.activeElement === document.body || !document.activeElement.offsetParent;
// Put the highlight back where you were (the same card, else the one in the same place)
function refocusPage(root = view) {
  if (!padNav() || !focusLost() || !playerClosed() || !$('#modal').classList.contains('hidden') || !lastPlace) return;
  const sec = lastPlace.sec ? root.querySelector('#' + CSS.escape(lastPlace.sec)) || (root.id === lastPlace.sec ? root : null) : null;
  const box = sec || root;
  const cards = [...box.querySelectorAll('.card, .tv-hero button')];
  const el = (lastPlace.sel && box.querySelector(lastPlace.sel)) || cards[Math.min(Math.max(lastPlace.i, 0), cards.length - 1)];
  if (el && !el.closest('[hidden]')) focusOn(el);
}
const focusOn = el => {
  if (!el.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.tabIndex = 0;   // (just drawn: not marked yet)
  (window.mhFocus || (x => x.focus({ preventScroll: true })))(el);
};
const playerClosed = () => !(typeof playerOpen === 'function' && playerOpen()) && !(typeof ytNow !== 'undefined' && ytNow);
// Replace what's in a row, keeping the highlight and how far it was scrolled sideways
function swapKeepingFocus(box, html) {
  const a = document.activeElement;
  const inside = a && box.contains(a);
  const sel = inside ? cardSel(a.closest('.card')) : null;
  const i = inside ? [...box.querySelectorAll('.card')].indexOf(a.closest('.card')) : -1;
  const left = box.scrollLeft;
  box.innerHTML = html;
  box.scrollLeft = left;
  if (inside) {
    const cards = [...box.querySelectorAll('.card')];
    const el = (sel && box.querySelector(sel)) || cards[Math.min(Math.max(i, 0), cards.length - 1)];
    if (el) { if (!el.hasAttribute('tabindex')) el.tabIndex = 0; el.focus({ preventScroll: true }); }
  } else refocusPage(box.closest('section') || box);
}
async function jfResume() {
  const userId = await jfUserId();
  const params = { userId, Limit: 24, MediaTypes: 'Video', Fields: 'ProductionYear', EnableUserData: 'true' };
  let items;
  try { items = (await jf('/UserItems/Resume', params)).Items || []; }
  catch { items = (await jf(`/Users/${userId}/Items/Resume`, params)).Items || []; } // older servers
  return items.filter(it => !isHidden('resume', it)).slice(0, 12);
}
async function jfNextUp() {
  const userId = await jfUserId();
  return ((await jf('/Shows/NextUp', { userId, Limit: 12, EnableUserData: 'true' })).Items || [])
    .filter(it => !it.UserData?.PlaybackPositionTicks && !isSpecial(it)); // in-progress ones are in Continue Watching; skip unnumbered specials
}
// Items removed from Continue Watching / Recently Watched. They stay hidden until
// you watch them again (Jellyfin's watch history and your place are never changed).
const HIDE_LISTS = {
  watched: { pref: 'hiddenWatched', label: 'Recently Watched', section: 'sec-watched' },
  resume: { pref: 'hiddenResume', label: 'Continue Watching', section: 'sec-resume' },
  nextup: { pref: 'hiddenNextUp', label: 'Next Up', section: 'sec-nextup' },
};
// Next Up without the episodes you removed (Home and the TV's feature panel)
const jfNextUpVisible = () => jfNextUp().then(items => items.filter(it => !isHidden('nextup', it)));
const isHidden = (kind, it) => {
  const at = state.prefs[HIDE_LISTS[kind].pref]?.[it.Id];
  return !!at && !(it.UserData?.LastPlayedDate && Date.parse(it.UserData.LastPlayedDate) > at);
};
const isHiddenWatched = it => isHidden('watched', it);
const jfRecentlyWatchedVisible = () => jfRecentlyWatched().then(items => items.filter(it => !isHiddenWatched(it)));
function hideItems(kind, ids) {
  const { pref, label, section } = HIDE_LISTS[kind];
  const now = Date.now();
  state.prefs[pref] = { ...(state.prefs[pref] || {}) };
  ids.forEach(id => { state.prefs[pref][id] = now; });
  saveState();
  ids.forEach(id => document.querySelectorAll(`[data-hide="${kind}"][data-hide-id="${CSS.escape(id)}"]`).forEach(b => b.closest('.card')?.remove()));
  const sec = $('#' + section);
  if (sec) {                                              // (so the next redraw of Home doesn't bring them back for a moment)
    if (!sec.querySelector('.card')) sec.hidden = true;
    homeCards[section] = sec.querySelector('.card') ? sec.querySelector('.row').innerHTML : '';
    if (homeSecArgs[section]) homeSecHtml[section] = homeSectionHtml(section);
  }
  refocusPage();                                          // (onto the card that took its place)
  toast(ids.length === 1 ? `Removed from ${label}` : `Cleared ${ids.length} from ${label}`);
}
const hideWatched = ids => hideItems('watched', ids);
const jfRecentlyWatched = () => jfItems({
  Filters: 'IsPlayed', SortBy: 'DatePlayed', SortOrder: 'Descending', IncludeItemTypes: 'Episode,Movie', Limit: 12, EnableUserData: 'true',
});

async function renderHome() {
  const watching = state.watchlist.filter(w => w.status === 'watching');
  const want = state.watchlist.filter(w => w.status === 'want');
  const listRow = (id, heading, items) => items.length
    ? `<section id="${id}"><h2>${heading}</h2><div class="row">${remember(items).map(i => tmdbCard(i)).join('')}</div></section>` : '';
  const rows = {
    resume: () => hasJf() && homeSection('sec-resume', `${HOME_ROWS.resume} <button class="link-btn" data-clear="resume" title="Hide everything in this row (your place in each is kept)">Clear all</button>`, true),
    nextup: () => hasJf() && homeSection('sec-nextup', `${HOME_ROWS.nextup} <button class="link-btn" data-clear="nextup" title="Hide everything in this row (each comes back once you watch more of that show)">Clear all</button>`, true),
    watching: () => listRow('sec-watching', HOME_ROWS.watching, watching),
    want: () => listRow('sec-want', HOME_ROWS.want, want.slice(0, 12)),
    recent: () => hasJf() && homeSection('sec-recent', HOME_ROWS.recent),
    watched: () => hasJf() && homeSection('sec-watched', `${HOME_ROWS.watched} <button class="link-btn" data-clear="watched" title="Hide everything in this row (your watch history isn't changed)">Clear all</button>`, true),
    recs: () => (hasJf() || hasTmdb()) && homeSection('sec-recs', HOME_ROWS.recs),
    trending: () => hasTmdb() && homeSection('sec-trending', HOME_ROWS.trending),
  };
  const on = state.prefs.homeRows.filter(r => r.on).map(r => r.id);
  const parts = on.map(id => [`sec-${id}`, rows[id]() || '']);
  const layout = JSON.stringify([hasTmdb(), parts.map(([id, h]) => h && id)]);
  if ($('#home-title') && view.dataset.homeLayout === layout) {
    // Home is already showing (you're back from a video): redraw only the rows that changed
    const changed = [];
    for (const [id, h] of parts) {
      if (!h || homeSecHtml[id] === h) continue;
      const old = $('#' + id);
      homeSecHtml[id] = h;
      if (!old) continue;
      const t = document.createElement('template'); t.innerHTML = h;
      old.replaceWith(t.content.firstElementChild);
      changed.push(id);
    }
    refocusPage();
    fillBadges([...(changed.includes('sec-watching') ? watching : []), ...(changed.includes('sec-want') ? want.slice(0, 12) : [])]);
  } else {
    let html = '<h1 id="home-title">Home</h1>';
    if (!hasTmdb()) html += setupCallout();
    html += parts.map(([id, h]) => { homeSecHtml[id] = h; return h; }).join('');
    if (!on.length) html += '<div class="empty">All Home rows are turned off. Turn some back on in Settings → Appearance.</div>';
    view.innerHTML = html;
    view.dataset.homeLayout = layout;
    refocusPage();
    fillBadges([...(on.includes('watching') ? watching : []), ...(on.includes('want') ? want.slice(0, 12) : [])]);
  }

  if (hasJf()) {
    // (with the YouTube shows' episodes mixed in, most recent first)
    if (on.includes('resume')) fillSection('sec-resume', Promise.all([jfResume(), ytResumeItems().catch(() => [])]).then(([a, b]) => ytMerge(a, b)),
      it => it.yt ? ytWideCard(it) : jfWideCard(it, { removable: 'resume' }));
    if (on.includes('nextup')) fillSection('sec-nextup', Promise.all([jfNextUpVisible(), ytNextUpItems({ forNextUp: true }).catch(() => [])]).then(([a, b]) => [...b, ...a]),
      it => it.yt ? ytWideCard(it, { removable: 'nextup' }) : jfWideCard(it, { removable: 'nextup' }));
    if (on.includes('recent')) fillSection('sec-recent', jfItems({ SortBy: 'DateCreated', SortOrder: 'Descending', IncludeItemTypes: 'Movie,Series', Limit: 12 }), jfCard);
    if (on.includes('watched')) fillSection('sec-watched', jfRecentlyWatchedVisible(), it => jfWideCard(it, { removable: 'watched' }));
  }
  if (on.includes('recs') && (hasJf() || hasTmdb())) {
    // Same picks as My List → Want to watch (saved copy when offline)
    const recs = (recCache && !recCache.error ? Promise.resolve(recCache) : buildRecommendations().then(r => (recCache = r)))
      .then(r => {
        if (r.picks?.length && !offline) { state.cache.recs = { at: Date.now(), picks: r.picks }; saveStateSoon(); }
        const picks = r.picks?.length ? r.picks : remember(state.cache.recs?.picks || []);
        return picks.slice(0, 20);
      })
      .catch(e => { if (state.cache.recs?.picks?.length) return remember(state.cache.recs.picks).slice(0, 20); throw e; });
    fillSection('sec-recs', recs, i => tmdbCard(i));
    recs.then(fillBadges).catch(() => {});
  }
  if (hasTmdb() && on.includes('trending')) {
    const trending = tmdb('/trending/all/week')
      .then(d => {
        const items = d.results.filter(r => r.media_type === 'movie' || r.media_type === 'tv').map(r => fromTmdb(r));
        state.cache.trending = { at: Date.now(), items }; saveStateSoon();
        return remember(items);
      })
      .catch(e => {
        if (!(e instanceof OfflineError) || !state.cache.trending?.items?.length) throw e;
        setTimeout(() => $('#sec-trending h2')?.insertAdjacentHTML('beforeend', ` <small>saved from ${new Date(state.cache.trending.at).toLocaleDateString()}</small>`));
        return remember(state.cache.trending.items);
      });
    fillSection('sec-trending', trending, i => tmdbCard(i));
    trending.then(fillBadges).catch(() => {});
  }
}

async function renderSearch(q) {
  setNav('');
  view.innerHTML = `<h1>Results for “${esc(q)}”</h1>
    ${hasJf() ? '<h2>On your server <small>plays right here</small></h2><div class="row" id="sr-jf">${skeletons()}</div>' : ''}
    <h2>Movies & shows <small>badges show which of your services stream it</small></h2>
    <div class="row" id="sr-tmdb">${hasTmdb() ? skeletons() : ''}</div>`;
  if (!hasTmdb()) $('#sr-tmdb').outerHTML = setupCallout();

  if (hasJf()) {
    jfSearch(q).then(items => {
      const el = $('#sr-jf'); if (el) el.innerHTML = items.length ? items.map(jfCard).join('') : '<div class="empty">Nothing matching on your server.</div>';
    }).catch(e => { const el = $('#sr-jf'); if (el) el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
  }
  if (hasTmdb()) {
    try {
      const d = await tmdb('/search/multi', { query: q, include_adult: 'false' });
      const items = remember(d.results.filter(r => r.media_type === 'movie' || r.media_type === 'tv').map(r => fromTmdb(r)));
      const el = $('#sr-tmdb');
      if (!el) return;
      el.innerHTML = items.length ? items.map(i => tmdbCard(i)).join('') : '<div class="empty">No matches.</div>';
      fillBadges(items);
    } catch (e) {
      const el = $('#sr-tmdb');
      if (el) el.innerHTML = `<div class="empty">${e instanceof OfflineError
        ? "Searching streaming services needs the internet — you're offline. Anything on your own server is shown above."
        : esc(e.message)}</div>`;
    }
  }
}

let listTab = 'watching';

// Shows/movies you're watching on your own server: anything part-watched, then
// the next episode of each show you've started (one card per show)
async function jfWatching() {
  const [resume, nextUp] = await Promise.all([jfResume(), jfNextUp().catch(() => [])]);
  const seen = new Set();
  return [...resume, ...nextUp].filter(it => {
    const key = it.SeriesId || it.Id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Finished on your server: movies you've watched, and shows whose last regular
// episode you've watched (specials don't count, so they can't hold a show back)
async function jfFinished() {
  const userId = await jfUserId();
  const [movies, series] = await Promise.all([
    jfItems({ IncludeItemTypes: 'Movie', Filters: 'IsPlayed', SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 100 }),
    jfItems({ IncludeItemTypes: 'Series', SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 200 }),
  ]);
  const started = series.filter(s => s.UserData?.Played || (s.UserData?.PlayedPercentage || 0) > 0);
  const done = await Promise.all(started.map(async s => {
    if (s.UserData?.Played) return s;
    const eps = (await jf(`/Shows/${s.Id}/Episodes`, { userId }).catch(() => ({}))).Items || [];
    const regular = eps.filter(e => !isSpecial(e));
    return regular.length && regular[regular.length - 1].UserData?.Played ? s : null;
  }));
  return [...done.filter(Boolean), ...movies];
}

// Recommendations for you, blended from everything you've watched or saved:
// shows in progress, finished, recently watched (server) and your list.
async function tasteSeeds() {
  const seeds = new Map(); // key -> {name, jfId, tmdbId, type, weight}
  const add = (key, seed) => { const cur = seeds.get(key); if (cur) cur.weight += seed.weight; else seeds.set(key, seed); };
  if (hasJf()) {
    const [watching, finished, recent] = await Promise.all([
      jfWatching().catch(() => []), jfFinished().catch(() => []), jfRecentlyWatched().catch(() => []),
    ]);
    const weights = new Map();
    for (const it of watching) weights.set(it.SeriesId || it.Id, (weights.get(it.SeriesId || it.Id) || 0) + 3);
    for (const it of finished) weights.set(it.Id, (weights.get(it.Id) || 0) + 2);
    for (const it of recent.filter(it => !isHiddenWatched(it))) weights.set(it.SeriesId || it.Id, (weights.get(it.SeriesId || it.Id) || 0) + 1);
    const ids = [...weights.keys()].slice(0, 20);
    if (ids.length) {
      const userId = await jfUserId();
      const full = (await jf('/Items', { userId, ids: ids.join(','), Fields: 'ProviderIds' })).Items || [];
      for (const it of full) {
        const type = it.Type === 'Movie' ? 'movie' : 'tv';
        add(it.ProviderIds?.Tmdb ? `${type}:${it.ProviderIds.Tmdb}` : `jf:${it.Id}`,
          { name: it.Name, jfId: it.Id, tmdbId: it.ProviderIds?.Tmdb, type, weight: weights.get(it.Id) || 1 });
      }
    }
  }
  const listWeight = { watching: 3, done: 2, want: 1 };
  for (const w of state.watchlist) add(w.key, { name: w.title, tmdbId: w.tmdbId, type: w.type, weight: listWeight[w.status] || 1 });
  return [...seeds.values()].sort((x, y) => y.weight - x.weight).slice(0, 8);
}

async function buildRecommendations() {
  const seeds = await tasteSeeds();
  if (!seeds.length) return { seeds, mine: [], picks: [] };
  const seedKeys = new Set(seeds.filter(s => s.tmdbId).map(s => `${s.type}:${s.tmdbId}`));
  const listed = new Set(state.watchlist.map(w => w.key));
  const scores = new Map(); // key -> {item, score}
  const score = (item, points) => {
    if (seedKeys.has(item.key) || listed.has(item.key) || !item.poster) return;
    const cur = scores.get(item.key);
    if (cur) cur.score += points; else scores.set(item.key, { item, score: points });
  };

  // 1) "More like this" for each title, weighted by how much you watch it
  const genres = new Map();
  await Promise.all(seeds.filter(s => s.tmdbId && hasTmdb()).map(async seed => {
    const [recs, details] = await Promise.all([
      tmdb(`/${seed.type}/${seed.tmdbId}/recommendations`).catch(() => ({ results: [] })),
      tmdb(`/${seed.type}/${seed.tmdbId}`).catch(() => ({})),
    ]);
    (recs.results || []).forEach((r, rank) => score(fromTmdb(r, r.media_type || seed.type), seed.weight * (20 - Math.min(rank, 19))));
    for (const g of details.genres || []) genres.set(g.name, (genres.get(g.name) || 0) + seed.weight);
  }));

  // 2) Popular, well-rated shows AND movies in your favourite genres, so you get more than one show's worth
  if (hasTmdb() && genres.size) {
    const top = [...genres.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([name]) => name);
    const [tvGenres, movieGenres] = await Promise.all([tmdb('/genre/tv/list'), tmdb('/genre/movie/list')].map(p => p.catch(() => ({ genres: [] }))));
    const idsFor = list => list.genres.filter(g => top.some(t => t.split(' & ').some(part => g.name.includes(part)))).map(g => g.id);
    const discover = async (type, ids) => ids.length
      ? (await tmdb(`/discover/${type}`, { with_genres: ids.join('|'), sort_by: 'popularity.desc', 'vote_count.gte': 100, include_adult: 'false' }).catch(() => ({ results: [] }))).results || []
      : [];
    const [tv, movies] = await Promise.all([discover('tv', idsFor(tvGenres)), discover('movie', idsFor(movieGenres))]);
    [...tv.map(r => fromTmdb(r, 'tv')), ...movies.map(r => fromTmdb(r, 'movie'))].forEach((it, i) => score(it, 6 - (i % 20) * 0.25));
  }

  // 3) Similar titles already on your server that you haven't watched
  const mine = new Map();
  await Promise.all(seeds.filter(s => s.jfId).map(async seed => {
    const userId = await jfUserId();
    const r = await jf(`/Items/${seed.jfId}/Similar`, { userId, Limit: 12 }).catch(() => ({ Items: [] }));
    for (const it of r.Items || []) if (!it.UserData?.Played && !mine.has(it.Id)) mine.set(it.Id, it);
  }));
  const onServer = new Set([...mine.values()].map(it => it.Name.toLowerCase()));

  const picks = [...scores.values()]
    .filter(({ item }) => !onServer.has(item.title.toLowerCase()))
    .sort((x, y) => y.score - x.score)
    .slice(0, 48)
    .map(({ item }) => item);
  return { seeds, mine: [...mine.values()], picks: remember(picks) };
}

let recFilter = 'all';
let recCache = null; // reuse while switching filters
async function renderRecommendations(fresh = true) {
  const box = $('#wl-recs');
  if (!box || (!hasJf() && !hasTmdb())) return;
  if (fresh || !recCache) {
    box.innerHTML = '<div class="spinner">Finding things you\'ll like…</div>';
    recCache = await buildRecommendations().catch(e => ({ error: e.message }));
    if (!recCache.error && recCache.picks?.length && !offline) {
      state.cache.recs = { at: Date.now(), picks: recCache.picks }; saveStateSoon();
    } else if (offline && !recCache.picks?.length && state.cache.recs?.picks?.length) {
      recCache = { ...recCache, error: undefined, picks: remember(state.cache.recs.picks), savedAt: state.cache.recs.at };
    }
  }
  if (!$('#wl-recs')) return;
  const { seeds = [], mine = [], picks = [], error, savedAt } = recCache;
  if (error) return void (box.innerHTML = `<div class="empty">${esc(error)}</div>`);
  if (!seeds.length) return void (box.innerHTML = '<div class="empty">Watch or add a few things and recommendations will show up here.</div>');
  const shown = picks.filter(i => recFilter === 'all' || i.type === recFilter);
  const basedOn = seeds.slice(0, 4).map(s => esc(s.name)).join(', ') + (seeds.length > 4 ? ` and ${seeds.length - 4} more` : '');
  box.innerHTML = `
    ${mine.length ? `<h2>On your server <small>like what you watch, ready to play</small></h2><div class="row">${mine.map(jfCard).join('')}</div>` : ''}
    <h2>Recommended for you <small>${savedAt ? `saved from ${new Date(savedAt).toLocaleDateString()} (you're offline)` : `based on ${basedOn}`}</small></h2>
    <div class="tabs rec-filter">${[['all', 'All'], ['tv', 'Shows'], ['movie', 'Movies']].map(([k, l]) =>
      `<button class="btn small" data-rec-filter="${k}" aria-pressed="${recFilter === k}">${l}</button>`).join('')}</div>
    ${shown.length ? `<div class="row">${shown.map(i => tmdbCard(i)).join('')}</div>`
      : `<div class="empty">${offline ? "Recommendations need the internet — they'll come back when you reconnect." : 'Nothing in this group yet.'}</div>`}`;
  fillBadges(shown);
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-rec-filter]');
  if (f) { recFilter = f.dataset.recFilter; renderRecommendations(false); }
});

function renderWatchlist() {
  const labels = { watching: 'Watching', want: 'Want to watch', done: 'Finished' };
  const items = state.watchlist.filter(w => w.status === listTab);
  const count = k => state.watchlist.filter(w => w.status === k).length;
  const showServer = listTab === 'watching' && hasJf();
  const showRecs = listTab === 'want' && (hasJf() || hasTmdb());
  const showFinished = listTab === 'done' && hasJf();
  const emptyText = { watching: '', want: '', done: '<div class="empty">Nothing finished yet.</div>' };
  view.innerHTML = `<h1>My List</h1>
    <div class="tabs">${Object.entries(labels).map(([k, l]) =>
      `<button class="btn" data-tab="${k}" aria-pressed="${k === listTab}"><span>${l} (<span data-count="${k}">${count(k)}</span>)</span></button>`).join('')}</div>
    ${showServer ? homeSection('wl-server', 'Keep watching <small>on your server and YouTube</small>', true) : ''}
    ${showFinished ? homeSection('wl-finished', 'On your server') : ''}
    ${items.length ? `${showServer || showFinished ? '<h2>On your services</h2>' : showRecs ? '<h2>Saved to your list</h2>' : ''}<div class="row">${remember(items).map(i => tmdbCard(i)).join('')}</div>`
      : showServer || showRecs || showFinished ? '' : emptyText[listTab] || '<div class="empty">Nothing here yet. Search for a title and add it to your list.</div>'}
    ${showRecs ? '<div id="wl-recs"></div>' : ''}
    <div id="wl-empty"></div>`;
  fillBadges(items);
  refocusPage();                                          // (back from a video: the highlight goes back where it was)

  if (showRecs) renderRecommendations();
  // Server shows count towards the tab numbers, whichever tab is open
  const setCount = (k, extra) => { const c = document.querySelector(`[data-count="${k}"]`); if (c) c.textContent = count(k) + extra; };
  // (plus the YouTube shows you're following, e.g. MY-TH — see youtube.js)
  const watchingOnServer = hasJf() ? Promise.all([jfWatching(), ytWatchingItems().catch(() => [])]).then(([a, b]) => ytMerge(a, b)) : null;
  const finishedOnServer = hasJf() ? jfFinished() : null;
  watchingOnServer?.then(list => setCount('watching', list.length)).catch(() => {});
  finishedOnServer?.then(list => setCount('done', list.length)).catch(() => {});

  if (showFinished) {
    const finished = finishedOnServer;
    fillSection('wl-finished', finished, jfCard);
    finished.then(list => {
      if (!list.length && !items.length && $('#wl-empty')) $('#wl-empty').innerHTML = '<div class="empty">Nothing finished yet. Shows land here once you watch their last episode.</div>';
    }).catch(() => {});
  }
  if (showServer) {
    const server = watchingOnServer;
    fillSection('wl-server', server, it => it.yt ? ytWideCard(it) : jfWideCard(it));
    server.then(list => {
      if (!list.length && !items.length && $('#wl-empty')) $('#wl-empty').innerHTML = '<div class="empty">Nothing here yet. Play something on your server, or search for a title and add it to your list.</div>';
    }).catch(() => {});
  }
}

// Ask Jellyfin to rescan your folders, showing progress on the button until it's done
let scanning = false;
async function refreshLibrary() {
  if (scanning) return;
  scanning = true;
  const label = text => { const b = $('#jf-refresh'); if (b) { b.textContent = text; b.disabled = scanning; } };
  try {
    const r = await bridge('http_request', { method: 'POST', url: jfBase() + '/Library/Refresh', headers: jfAuth() });
    if (r.status >= 300) throw new Error(`Jellyfin said ${r.status}`);
    label('Scanning…');
    toast('Scanning your library…');
    // Follow the "Scan Media Library" task until it finishes (up to 10 minutes)
    for (let i = 0; i < 300; i++) {
      await new Promise(res => setTimeout(res, 2000));
      const tasks = await jf('/ScheduledTasks', { isHidden: 'false' }).catch(() => []);
      const task = tasks.find(t => t.Key === 'RefreshLibrary');
      if (!task || task.State !== 'Running') break;
      label(`Scanning… ${Math.round(task.CurrentProgressPercentage || 0)}%`);
    }
    toast('Library refreshed');
    if (currentView === 'server') renderServer();
  } catch (e) {
    toast('Could not refresh: ' + e.message);
  } finally {
    scanning = false;
    label('↻ Refresh library');
  }
}

async function jfMoviesWithCollections() {
  const userId = await jfUserId();
  const [movies, sets] = await Promise.all([
    jfItems({ IncludeItemTypes: 'Movie', SortBy: 'SortName', Limit: 500 }),
    jfItems({ IncludeItemTypes: 'BoxSet', SortBy: 'SortName', Limit: 200 }).catch(() => []),
  ]);
  const inASet = new Set();
  await Promise.all(sets.map(async set => {
    const kids = (await jf('/Items', { userId, ParentId: set.Id }).catch(() => ({}))).Items || [];
    set.parts = kids.length;
    // Collections have no picture of their own: borrow the first part's
    if (!set.ImageTags?.Primary && kids.length) {
      const first = [...kids].sort((a, b) => (a.SortName || a.Name).localeCompare(b.SortName || b.Name, undefined, { numeric: true }))[0];
      set.coverId = first.Id;
      set.coverTag = imgTag(first);
    }
    kids.forEach(k => inASet.add(k.Id));
  }));
  return [...sets.filter(s => s.parts), ...movies.filter(m => !inASet.has(m.Id))]
    .sort((a, b) => (a.SortName || a.Name).localeCompare(b.SortName || b.Name));
}

async function renderServer() {
  if (!hasJf()) {
    view.innerHTML = `<h1>My Server</h1><div class="callout">
      <h3 style="margin-top:0">Your own streaming service</h3>
      <p>Install Jellyfin (free, open source) to stream your own movies and shows to this app, your phone and your TV.
      See <b>SETUP-JELLYFIN.md</b> in the app folder for step-by-step instructions, then add your server in Settings.</p>
      <button class="btn primary" data-go="settings">Open Settings</button></div>`;
    return;
  }
  view.innerHTML = `<h1>My Server</h1>
    <div class="tabs srv-franchises" id="srv-franchises"></div>
    <div class="actions server-bar">
      <label class="series-pick">Series <select id="srv-series" aria-label="Show one series"><option value="">All</option></select></label>
      <button class="btn primary" id="jf-refresh" title="Look for new, changed or deleted files in your Shows and Movies folders">↻ Refresh library</button>
      ${isPhone ? '' : `<a class="btn" href="${esc(jfBase())}/web/">Open Jellyfin web (manage libraries)</a>`}
    </div>
    ${isTV ? '<div class="tabs srv-series-chips" id="srv-series-chips" role="group" aria-label="Series"></div>' : ''}
    <div id="srv-empty"></div>
    <h2>Shows</h2><div class="row" id="jf-shows">${skeletons()}</div>
    <h2>Movies</h2><div class="row" id="jf-movies">${skeletons()}</div>`;
  const [shows, movies] = await Promise.all([
    jfItems({ IncludeItemTypes: 'Series', SortBy: 'SortName', Limit: 300 }).catch(e => e),
    jfMoviesWithCollections().catch(e => e),
  ]);
  if (currentView !== 'server') return;
  const ytShows = Object.entries(YT_SHOWS).map(([id, y]) => ({ Name: y.name, ProductionYear: y.year, ytShow: id, seriesKey: y.series, franchise: y.franchise || 'rider', Type: 'Series' }));
  const showsAll = Array.isArray(shows) ? [...shows, ...ytShows] : ytShows;
  const moviesAll = Array.isArray(movies) ? movies : [];
  const everything = [...showsAll, ...moviesAll];

  // ---- franchise buttons (Kamen Rider / Super Sentai / Ultraman, plus "Other" if anything doesn't fit)
  const count = id => everything.filter(it => franchiseOf(it).includes(id)).length;
  const tabs = SERVER_FRANCHISES.filter(f => f.id !== 'other' || count('other'));
  let fr = tabs.some(f => f.id === state.prefs.serverFranchise) ? state.prefs.serverFranchise : 'rider';
  const drawTabs = () => { $('#srv-franchises').innerHTML = tabs.map(f =>
    `<button class="btn" data-srv-fr="${f.id}" aria-pressed="${f.id === fr}">${esc(f.name)} <small>${count(f.id)}</small></button>`).join(''); };

  const pick = $('#srv-series');
  let current = '', series = [];
  const draw = () => {
    const inFr = it => franchiseOf(it).includes(fr);
    const frShows = showsAll.filter(inFr), frMovies = moviesAll.filter(inFr);
    const label = SERVER_FRANCHISES.find(f => f.id === fr).name;
    $('#srv-empty').innerHTML = frShows.length || frMovies.length ? ''
      : `<div class="empty srv-none">No ${esc(label)} on your server yet. Add some to your Shows or Movies folders and they'll appear here.</div>`;
    pick.closest('.series-pick').style.display = series.length ? '' : 'none';
    const keep = it => !current || (current === CROSSOVERS ? isCrossover(it, series) : seriesOf(it, series).includes(current));
    const fillRow = (id, items, card) => {
      const el = $(id);
      if (!el) return;
      if (!Array.isArray(items)) return void (el.innerHTML = `<div class="empty">${esc(items.message)}</div>`);
      const list = items.filter(keep);
      el.classList.toggle('grid', !!current);              // one series: a grid, not long sideways rows
      const what = current === CROSSOVERS ? 'crossover' : current;
      el.innerHTML = list.length ? list.map(card).join('') : `<div class="empty">No ${esc(what)} ${id === '#jf-movies' ? 'movies' : 'shows'} on your server.</div>`;
      const hide = !list.length;                                        // (nothing of that kind: no section for it)
      el.style.display = el.previousElementSibling.style.display = hide ? 'none' : '';
    };
    // Shows: the main series first (oldest first), then spin-offs A–Z
    const isMain = it => !!it.ytShow || (fr === 'rider' ? /^Kamen Rider [\w-]+$/i.test(it.Name) : !SPINOFF.test(it.Name));
    const showList = frShows.sort((a, b) =>
      (isMain(b) - isMain(a)) || (isMain(a) ? (a.ProductionYear || 0) - (b.ProductionYear || 0) : 0)
      || (a.SortName || a.Name).localeCompare(b.SortName || b.Name));
    fillRow('#jf-shows', Array.isArray(shows) ? showList : shows, it => it.ytShow ? ytShowCard(it.ytShow) : jfCard(it));
    fillRow('#jf-movies', Array.isArray(movies) ? frMovies : movies, jfCard);
  };
  const setFranchise = id => {
    fr = id; state.prefs.serverFranchise = id;
    series = seriesFor(fr, everything.filter(it => franchiseOf(it).includes(fr)));
    current = (state.prefs.serverSeries === CROSSOVERS && fr === 'rider') || series.some(x => x.key === state.prefs.serverSeries) ? state.prefs.serverSeries : '';
    pick.innerHTML = `<option value="">All series</option>${fr === 'rider' ? `<option value="${CROSSOVERS}">Crossovers (team-ups)</option>` : ''}`
      + series.map(x => `<option value="${esc(x.key)}">${esc(x.label)}</option>`).join('');
    pick.value = current;
    drawTabs(); drawChips(); draw();
  };
  // On the TV: the series as a set of buttons (a dropdown is fiddly with a remote)
  const chips = $('#srv-series-chips');
  const drawChips = () => {
    if (!chips) return;
    const opts = [...pick.options].map(o => ({ v: o.value, l: o.value === CROSSOVERS ? 'Crossovers'
      : o.value ? o.textContent.replace(/^Kamen Rider (?=\S)/, '') : 'All series' }));
    chips.style.display = series.length ? '' : 'none';
    chips.innerHTML = opts.map(o => `<button class="btn srv-chip" data-srv-series="${esc(o.v)}" aria-pressed="${o.v === current}">${esc(o.l)}</button>`).join('');
  };
  if (chips) chips.onclick = e => {
    const b = e.target.closest('[data-srv-series]');
    if (!b) return;
    pick.value = b.dataset.srvSeries; pick.onchange();
    chips.querySelectorAll('[data-srv-series]').forEach(x => x.setAttribute('aria-pressed', x === b));
  };
  pick.onchange = () => { current = pick.value; state.prefs.serverSeries = current; saveStateSoon(); draw(); };
  $('#srv-franchises').onclick = e => {
    const b = e.target.closest('[data-srv-fr]');
    if (!b) return;
    state.prefs.serverSeries = ''; saveStateSoon();
    setFranchise(b.dataset.srvFr);
    if (isTV) $(`[data-srv-fr="${b.dataset.srvFr}"]`)?.focus({ preventScroll: true });
  };
  setFranchise(fr);
}

// ---- franchises on My Server: Kamen Rider, Super Sentai, Ultraman (team-ups count for each)
const SERVER_FRANCHISES = [
  { id: 'rider', name: 'Kamen Rider' }, { id: 'sentai', name: 'Super Sentai' },
  { id: 'ultra', name: 'Ultraman' }, { id: 'other', name: 'Other' },
];
const SENTAI_NAMES = /sentai|power rangers|\bbioman\b|battle fever|j\.?a\.?k\.?q/i;
const SPINOFF = /gaiden|spin-?off|special|returns|vs\.?|movie/i;
function franchiseOf(it) {
  if (it.franchise) return [it.franchise];
  const name = it.Name || '', out = [];
  if (/kamen rider|masked rider/i.test(name) || Object.keys(SERIES_ALIASES).some(k => name.includes(k))) out.push('rider');
  if (SENTAI_NAMES.test(name)) out.push('sentai');
  if (/\bultra(man|seven|\s*q\b)/i.test(name)) out.push('ultra');
  return out.length ? out : ['other'];
}
// The series in a franchise, oldest first, for the dropdown
function seriesFor(fr, items) {
  if (fr === 'rider') {
    // A series is listed as soon as anything of it is on your server: its show, or a film / spin-off named
    // "Kamen Rider <Name>..." (so a series whose film arrives first still shows up)
    const found = new Map();
    for (const it of items) {
      const m = it.seriesKey ? [null, it.seriesKey]                 // (a YouTube show that says which series it is)
        : /^Kamen Rider ([A-Za-z][\w-]*|\d{3,})(?=$|:| -| the movie| saga| spin-off| &)/i.exec(it.Name || '');
      if (!m) continue;
      const k = m[1].toLowerCase(), year = it.ProductionYear || 9999;
      const main = !!it.ytShow || /^Kamen Rider [\w-]+$/i.test(it.Name);   // the show's own spelling wins
      const cur = found.get(k);
      if (!cur) found.set(k, { key: m[1], year, main });
      else { cur.year = Math.min(cur.year, year); if (main && !cur.main) Object.assign(cur, { key: m[1], main }); }
    }
    // ...and every known series (the History tab's list) named anywhere in a title, so a series you only
    // have in a team-up film ("Gaim & Wizard", "Den-O & Decade") is listed too
    for (const s of knownSeries('rider')) {
      const k = s.key.toLowerCase();
      if (found.has(k)) { found.get(k).year = Math.min(found.get(k).year, s.year); continue; }
      const re = new RegExp(`(Kamen Rider|Rider|&|×| x |vs\\.?)\\s+${reEsc(s.key)}(?![\\w-]| RX| Kamen)`, 'i');   // (not "Black" in "Black RX", not "X" in "Kamen Rider x Kamen Rider")
      if (items.some(it => re.test(it.Name || ''))) found.set(k, { key: s.key, year: s.year, main: false });
    }
    return [...found.values()].sort((a, b) => a.year - b.year).map(x => ({ ...x, label: `Kamen Rider ${x.key}` }));
  }
  // Super Sentai / Ultraman: each main show is a series; its movies and spin-offs are matched by its
  // distinctive name ("Go-onger", "Tiga")
  const out = items.filter(it => it.Type === 'Series' && !SPINOFF.test(it.Name || ''))
    .map(it => ({ key: seriesToken(it.Name), label: it.Name, year: it.ProductionYear || 9999 }));
  // ...plus every known series named in any title (a team-up film like "Ninninger vs. Kamen Rider Drive")
  for (const s of knownSeries(fr))
    if (s.key.length >= 4 && items.some(it => new RegExp(`(^|[^\\w-])${reEsc(s.key)}([^\\w-]|$)`, 'i').test(it.Name || '')))
      out.push(s);
  return out.filter((x, i, a) => x.key && a.findIndex(y => y.key.toLowerCase() === x.key.toLowerCase()) === i)
    .sort((a, b) => a.year - b.year);
}
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
// Every series the History tab knows for a franchise, as {key, label, year}
function knownSeries(fr) {
  const f = typeof FRANCHISES !== 'undefined' && FRANCHISES.find(x => x.id === fr);
  if (!f) return [];
  return f.eras.filter(e => e.id !== 'west' && e.id !== 'netflix').flatMap(e => e.series)
    .filter(s => s.type !== 'movie')
    .map(s => ({ key: fr === 'rider' ? s.name.replace(/^Kamen Rider:?\s*/i, '') : seriesToken(s.name), label: s.name, year: s.year }))
    .filter(s => s.key && !/^(kamen rider|ultraman)$/i.test(s.key))
    .sort((a, b) => b.key.length - a.key.length);          // (longest first: "Black RX" before "Black")
}
const seriesToken = name => {
  const n = (name || '').replace(/\s*\(\d{4}\)\s*$/, '').split(':')[0].trim();
  if (/^ultraman\s+\S/i.test(n)) return n.replace(/^ultraman\s+/i, '');
  if (/sentai/i.test(n)) return n.split(/\s+/).pop();
  return n;
};

// Which Kamen Rider series a show or movie belongs to (crossovers count for each), by its name
const SERIES_ALIASES = {                 // names that don't say which series they're from
  'Sword of Logos': 'Saber', 'Momotaros': 'Kiva', 'Kamen Rider 4': 'Drive', 'Kamen Rider #3': 'Drive',
  'Super Hero Wars GP': 'Drive', 'Heisei Rider vs. Showa Rider': 'Gaim', 'Imagin Anime': 'Den-O', 'Faiz': '555',
  'Beyond Generations': ['Saber', 'Revice'],                       // (a team-up: in both, and in Crossovers)
};
// Crossovers: riders from different series together (two or more of your series in the name,
// or a team-up title: "×", "&", "vs", Movie Wars, Super Hero Wars, Taisen, NEO Generations...)
const CROSSOVERS = '__crossovers';
const CROSSOVER_NAMES = /( × | x |&| vs\.? |Movie Wars|Super Hero|Taisen|NEO Generations|Kamen Rider 4$|Kamen Rider #3)/i;
const isCrossover = (it, series) => seriesOf(it, series).length > 1
  || (CROSSOVER_NAMES.test(it.Name || '') && !NOT_CROSSOVERS.test(it.Name || ''));
// (Gaiden "X VS Y" = riders of one series; "Live & Evil & Demons" = Revice's own riders)
const NOT_CROSSOVERS = /Gaiden|Live & Evil/i;
function seriesOf(it, series) {
  const name = it.Name || '';
  if (it.seriesKey) return [it.seriesKey];
  const out = series.filter(x => new RegExp(`(^|[^\\w-])${x.key.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}([^\\w-]|$)`, 'i').test(name)).map(x => x.key);
  for (const [k, v] of Object.entries(SERIES_ALIASES)) if (name.includes(k)) for (const x of [].concat(v)) if (!out.includes(x)) out.push(x);
  return out;
}

function renderServices() {
  const on = state.services.filter(s => s.enabled);
  const where = s => NATIVE ? `Opens the ${s.name} app`
    : s.open === 'desktop' && s.apps ? `Opens in ${s.apps[0].name}`
    : ({ app: 'Opens in Kamen Rider Hub', window: 'Opens in its own window', browser: 'Opens in your browser' }[s.drm && s.open === 'app' ? 'window' : s.open]);
  view.innerHTML = `<h1>Services</h1>
    <p class="muted">Netflix and the other paid services use copy protection that only Chrome-type browsers support, so they open in
    their own app window. Change how each service opens in Settings → Accounts & services.</p>
    <div class="tiles">
      ${on.map(s => `<button class="tile" style="background:${esc(s.color)}" data-open-svc="${esc(s.id)}">${esc(s.name)}<small>${where(s)}</small></button>`).join('')}
      ${hasJf() ? `<button class="tile" style="background:#00a4dc" data-go="server">My Server<small>Plays in Kamen Rider Hub</small></button>` : ''}
    </div>`;
}

/* =========================================================================
   Detail modal
   ========================================================================= */
const modal = $('#modal'), modalBody = $('#modal-body');
const openModal = html => { modalBody.innerHTML = html; modal.classList.remove('hidden'); modal.querySelector('.modal-card').scrollTop = 0; };
const closeModal = () => modal.classList.add('hidden');

function listButtons(item) {
  const cur = state.watchlist.find(w => w.key === item.key)?.status;
  const opts = { want: '+ Want to watch', watching: '▶ Watching', done: '✓ Finished' };
  return Object.entries(opts).map(([k, l]) => `<button class="btn" data-status="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')
    + (cur ? '<button class="btn" data-status="remove">Remove from list</button>' : '');
}

async function openDetail(key) {
  const base = itemsOnScreen.get(key);
  if (!base) return;
  openModal('<div class="spinner" style="padding:40px">Loading…</div>');
  try {
    const d = await tmdb(`/${base.type}/${base.tmdbId}`, { append_to_response: 'watch/providers' });
    const item = { ...fromTmdb(d, base.type) };
    itemsOnScreen.set(item.key, item);
    const p = d['watch/providers']?.results?.[state.settings.region] || {};
    providerCache.set(item.key, p);
    const runtime = base.type === 'movie' ? (d.runtime ? `${d.runtime} min` : '') : (d.number_of_seasons ? `${d.number_of_seasons} season${d.number_of_seasons > 1 ? 's' : ''}` : '');
    const facts = [item.year, runtime, (d.genres || []).map(g => g.name).join(', '), d.vote_average ? `★ ${d.vote_average.toFixed(1)}` : ''].filter(Boolean).join(' · ');

    const provRow = (list) => {
      const seen = new Set();
      return (list || []).filter(x => !seen.has(x.provider_id) && seen.add(x.provider_id)).map(prov => {
        const svc = serviceForProvider(prov.provider_name);
        const mine = svc && svc.enabled;
        return `<div class="provider ${mine ? 'mine' : 'other'}" ${mine ? `data-launch="${esc(svc.id)}" title="Open in ${esc(svc.name)}"` : 'title="Not one of your services"'}>
          <img src="${esc(tmdbImg(prov.logo_path, 'w92'))}" alt="">${esc(prov.provider_name)}${mine ? ' ↗' : ''}</div>`;
      }).join('');
    };
    const streaming = [...(p.flatrate || []), ...(p.free || []), ...(p.ads || [])];
    const sections = [
      streaming.length ? `<h2>Stream</h2><div class="providers">${provRow(streaming)}</div>` : '',
      p.rent?.length ? `<h2>Rent</h2><div class="providers">${provRow(p.rent)}</div>` : '',
      p.buy?.length ? `<h2>Buy</h2><div class="providers">${provRow(p.buy)}</div>` : '',
    ].join('') || `<p class="muted">Not available to stream in ${esc(state.settings.region)} right now.</p>`;

    openModal(`
      <div class="detail-hero" style="background-image:url('${esc(tmdbImg(item.backdrop, 'w1280'))}')"></div>
      <div class="detail-body">
        <div>${item.poster ? `<img class="poster" src="${esc(tmdbImg(item.poster))}" alt="">` : ''}</div>
        <div>
          <h1>${esc(item.title)}</h1>
          <div class="muted">${esc(facts)}</div>
          <div class="actions" id="list-actions" data-key="${esc(item.key)}">${listButtons(item)}</div>
          <div id="jf-match"></div>
          <p>${esc(item.overview)}</p>
          ${sections}
          ${p.link ? `<p class="muted" style="margin-top:18px">Availability by JustWatch · <a href="${esc(p.link)}">more options</a></p>` : ''}
        </div>
      </div>`);

    if (base.type === 'tv') {
      const seasons = (d.seasons || []).filter(x => x.season_number > 0);
      if (seasons.length > 1) $('#modal-body .detail-body > div:last-child').insertAdjacentHTML('beforeend', seasonCards(item.tmdbId, seasons));
      addSeriesFilms(item.tmdbId, item.title);   // (its movies & specials, below)
    }
    // Is it on my own server too?
    if (hasJf()) {
      const want = item.title.toLowerCase();
      jfSearch(item.title, base.type === 'tv' ? 'Series' : 'Movie').then(found => {
        const hit = found.find(f => f.Name.toLowerCase() === want && (!item.year || !f.ProductionYear || String(f.ProductionYear) === item.year)) || null;
        const el = $('#jf-match');
        if (hit && el) el.innerHTML = `<div class="actions"><button class="btn good" data-jf="${esc(hit.Id)}" data-jftype="${esc(hit.Type)}" data-jfname="${esc(hit.Name)}">▶ Play on my server</button></div>`;
      }).catch(() => {});
    }
  } catch (e) {
    openModal(`<div style="padding:30px"><h2>${esc(base.title)}</h2><p>${esc(e.message)}</p></div>`);
  }
}

function setStatus(key, status) {
  const item = itemsOnScreen.get(key);
  const i = state.watchlist.findIndex(w => w.key === key);
  if (status === 'remove') { if (i >= 0) state.watchlist.splice(i, 1); toast('Removed from your list'); }
  else if (i >= 0) state.watchlist[i].status = status;
  else state.watchlist.unshift({ key, tmdbId: item.tmdbId, type: item.type, title: item.title, year: item.year, poster: item.poster, status, addedAt: Date.now() });
  if (status !== 'remove') toast({ want: 'Added to Want to watch', watching: 'Moved to Watching', done: 'Marked as finished' }[status]);
  saveState();
  const box = $('#list-actions');
  if (box && item) box.innerHTML = listButtons(item);
  if (currentView === 'watchlist' || currentView === 'home') show(currentView);
}

/* ---- Jellyfin series → episode picker */
// A collection's parts, in order, to pick one to play
async function openCollection(id, name) {
  openModal(`<div style="padding:24px 26px"><h1>${esc(name)}</h1><div class="spinner">Loading…</div></div>`);
  try {
    const userId = await jfUserId();
    const parts = ((await jf('/Items', { userId, ParentId: id, Fields: 'Overview' })).Items || [])
      .sort((a, b) => (a.SortName || a.Name).localeCompare(b.SortName || b.Name, undefined, { numeric: true }));
    openModal(`<div style="padding:24px 26px"><h1>${esc(name)}</h1>
      <p class="muted">${parts.length} part${parts.length === 1 ? '' : 's'}</p>
      <div class="episodes">${parts.map((m, i) => {
        const mins = m.RunTimeTicks ? Math.round(m.RunTimeTicks / 6e8) : 0;
        const pct = m.UserData?.PlayedPercentage || 0;
        return `<div class="episode" data-jf="${esc(m.Id)}" data-jftype="Movie" data-jfname="${esc(m.Name)}">
          <img loading="lazy" src="${esc(jfImg(m.Id, 200, imgTag(m)))}" alt="" onerror="this.style.visibility='hidden'">
          <div><b>${i + 1}. ${esc(m.Name)}</b>${m.UserData?.Played ? ' <span class="badge">✓ Watched</span>' : ''}
          <div class="muted" style="font-size:12px">${mins ? `${mins} min` : ''}${pct && !m.UserData?.Played ? ` · ${Math.round(pct)}% watched` : ''}</div></div>
        </div>`;
      }).join('') || '<p class="muted">This collection is empty.</p>'}</div></div>`);
  } catch (e) {
    openModal(`<div style="padding:30px"><p>${esc(e.message)}</p></div>`);
  }
}

// Extras keep their download file names ("[T-N]Kamen_Rider_Gaim_Yuta-Cafe_01[5A4B40FE]"):
// drop the group tag, checksum and show name so it reads "Yuta-Cafe 01"
const EXTRA_TYPES = { DeletedScene: 'Deleted scene', BehindTheScenes: 'Behind the scenes', Interview: 'Interview',
  Scene: 'Scene', Sample: 'Sample', Clip: 'Clip', Trailer: 'Trailer', Featurette: 'Featurette', Short: 'Short' };
function extraName(raw, show) {
  let n = (raw || '').replace(/^\[[^\]]*\]\s*/, '').replace(/\[[0-9A-Fa-f]{8}\]?.*$/, '').replace(/_/g, ' ').trim();
  const prefix = show.toLowerCase().replace(/[^a-z0-9]/g, '');
  const words = n.split(' ');
  for (let i = words.length - 1; i > 0; i--) {               // longest leading run of words that spells the show name
    if (words.slice(0, i).join('').toLowerCase().replace(/[^a-z0-9]/g, '') === prefix) { n = words.slice(i).join(' '); break; }
  }
  return n.replace(/\s+/g, ' ').trim() || raw;
}
function extraRuntime(it) {
  const m = Math.round((it.RunTimeTicks || 0) / 6e8);
  return m ? `${m} min` : '';
}

// The big header used on show pages (same look as a title's details page): background, poster,
// title, year · seasons · genres · rating, the My List buttons and the description, from TMDB.
// `poster` (your own poster) and `title` override TMDB's; without a TMDB match it's just the title.
// ---- A movie's page (from your server): description, Play / Resume, version choice, My List buttons
async function openMovie(id, name) {
  openModal(`<div style="padding:24px 26px"><h1>${esc(name)}</h1><div class="spinner">Loading…</div></div>`);
  try {
    const userId = await jfUserId();
    const it = (await jf('/Items', { userId, ids: id, Fields: 'MediaSources,ProviderIds,Overview,Genres,CommunityRating,Taglines', EnableUserData: 'true' })).Items?.[0];
    if (!it) throw new Error('That movie is no longer on your server');
    const tmdbId = it.ProviderIds?.Tmdb;
    const d = tmdbId && hasTmdb() ? await tmdb(`/movie/${tmdbId}`).catch(() => null) : null;
    const item = d ? remember([{ ...fromTmdb(d, 'movie'), title: it.Name }])[0] : null;
    const mins = Math.round((it.RunTimeTicks || 0) / 6e8);
    const runtime = mins ? (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`) : '';
    const genres = (it.Genres?.length ? it.Genres : (d?.genres || []).map(g => g.name)).slice(0, 4).join(', ');
    const rating = d?.vote_average ? `★ ${d.vote_average.toFixed(1)}` : it.CommunityRating ? `★ ${it.CommunityRating.toFixed(1)}` : '';
    const facts = [it.ProductionYear, runtime, genres, rating].filter(Boolean).join(' · ');
    const ud = it.UserData || {};
    const left = ud.PlaybackPositionTicks && it.RunTimeTicks ? Math.max(1, Math.round((it.RunTimeTicks - ud.PlaybackPositionTicks) / 6e8)) : 0;
    const resuming = !!left && !ud.Played;
    const sources = it.MediaSources || [];
    const versionName = m => (m.Name || '').replace(it.Name, '').replace(/^[\s\-–:]+/, '').replace(/\s*\(\d{4}\)\s*-?\s*/, '').trim() || m.Name || 'Version';
    const bg = it.BackdropImageTags?.length ? `${jfBase()}/Items/${id}/Images/Backdrop?maxWidth=1280` : d?.backdrop_path ? tmdbImg(d.backdrop_path, 'w1280') : '';
    openModal(`
      <div class="detail-hero" style="background-image:url('${esc(bg)}')"></div>
      <div class="detail-body">
        <div><img class="poster" src="${esc(jfImg(id, 450, imgTag(it)))}" alt=""></div>
        <div>
          <h1>${esc(it.Name)}</h1>
          <div class="muted">${esc(facts)}</div>
          ${it.Taglines?.[0] ? `<p class="movie-tagline">${esc(it.Taglines[0])}</p>` : ''}
          <div class="actions movie-actions">
            <button class="btn primary" data-movie-play="${esc(id)}">▶ ${resuming ? `Resume · ${left} min left` : 'Play'}</button>
            ${resuming ? `<button class="btn" data-movie-play="${esc(id)}" data-from-start="1">↺ Start over</button>` : ''}
            ${sources.length > 1 ? `<label class="series-pick movie-version">Version <select id="movie-version">${sources.map(m =>
              `<option value="${esc(m.Id)}">${esc(versionName(m))}</option>`).join('')}</select></label>` : ''}
            ${ud.Played ? '<span class="badge server">✓ Watched</span>' : ''}
          </div>
          ${item ? `<div class="actions" id="list-actions" data-key="${esc(item.key)}">${listButtons(item)}</div>` : ''}
          <p>${esc(it.Overview || d?.overview || '')}</p>
        </div>
      </div>`);
    $('#modal-body').dataset.movieName = it.Name;
  } catch (e) {
    openModal(`<div style="padding:30px"><h2>${esc(name)}</h2><p>${esc(e.message)}</p></div>`);
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-movie-play]');
  if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const version = $('#movie-version')?.value;
  play(b.dataset.moviePlay, $('#modal-body').dataset.movieName || '', { fromStart: !!b.dataset.fromStart, mediaSourceId: version });
}, true);

// ---- Seasons of a show (details pages): each opens its episode list
function seasonCards(showId, seasons) {
  return `<h2>Seasons <small>${seasons.length}</small></h2><div class="row">${seasons.map(x => `
    <div class="card" data-season="${esc(showId)}:${x.season_number}" data-season-name="${esc(x.name)}">
      <div class="poster">${x.poster_path ? `<img loading="lazy" src="${esc(tmdbImg(x.poster_path))}" alt="">` : `<span class="ph">${esc(x.name)}</span>`}</div>
      <div class="title">${esc(x.name)}</div>
      <div class="meta">${esc([(x.air_date || '').slice(0, 4), x.episode_count ? `${x.episode_count} episodes` : ''].filter(Boolean).join(' · '))}</div>
    </div>`).join('')}</div>`;
}
// A page for one or more seasons of a TMDB show (e.g. a Power Rangers team: Samurai + Super Samurai):
// the first season's poster and description, then each season's episodes, and where to stream the show
async function openSeasons(showId, numbers, title) {
  openModal(`<div style="padding:24px 26px"><h1>${esc(title)}</h1><div class="spinner">Loading…</div></div>`);
  try {
    const [show, ...seasons] = await Promise.all([
      tmdb(`/tv/${showId}`, { append_to_response: 'watch/providers' }),
      ...numbers.map(n => tmdb(`/tv/${showId}/season/${n}`).catch(() => null)),
    ]);
    const first = seasons.find(Boolean) || {};
    const eps = seasons.reduce((n, x) => n + (x?.episodes?.length || 0), 0);
    const ys = seasons.map(x => (x?.air_date || '').slice(0, 4)).filter(Boolean).sort();
    const years = ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0] : `${ys[0]}–${ys[ys.length - 1]}`) : '';
    const facts = [years, `${numbers.length} season${numbers.length > 1 ? 's' : ''}`, eps ? `${eps} episodes` : '', `part of ${show.name}`].filter(Boolean).join(' · ');
    const p = show['watch/providers']?.results?.[state.settings.region] || {};
    const streaming = [...(p.flatrate || []), ...(p.free || []), ...(p.ads || [])].filter((x, i, a) => a.findIndex(y => y.provider_id === x.provider_id) === i);
    const showItem = remember([fromTmdb(show, 'tv')])[0];
    openModal(`
      <div class="detail-hero" style="background-image:url('${esc(tmdbImg(show.backdrop_path, 'w1280'))}')"></div>
      <div class="detail-body">
        <div>${first.poster_path ? `<img class="poster" src="${esc(tmdbImg(first.poster_path))}" alt="">` : ''}</div>
        <div>
          <h1>${esc(title)}</h1>
          <div class="muted">${esc(facts)}</div>
          <p>${esc(first.overview || show.overview || '')}</p>
          ${streaming.length ? `<h2>Stream</h2><div class="providers">${streaming.map(prov => {
            const svc = serviceForProvider(prov.provider_name), mine = svc && svc.enabled;
            return `<div class="provider ${mine ? 'mine' : 'other'}" ${mine ? `data-launch="${esc(svc.id)}"` : ''}><img src="${esc(tmdbImg(prov.logo_path, 'w92'))}" alt="">${esc(prov.provider_name)}${mine ? ' ↗' : ''}</div>`;
          }).join('')}</div>` : ''}
          <div class="actions" id="list-actions" data-key="${esc(showItem.key)}" style="display:none"></div>
        </div>
      </div>
      <div class="show-episodes">${seasons.filter(Boolean).map(x => `<h2>${esc(x.name)} <small>${esc((x.air_date || '').slice(0, 4))}</small></h2>
        <div class="episodes">${(x.episodes || []).map(e => `<div class="episode tmdb-ep">
          ${e.still_path ? `<img loading="lazy" src="${esc(tmdbImg(e.still_path, 'w300'))}" alt="">` : '<div class="yt-gone-img"></div>'}
          <div><b>${e.episode_number}. ${esc(e.name)}</b><div class="muted" style="font-size:12px">${esc((e.overview || '').slice(0, 160))}</div></div>
        </div>`).join('')}</div>`).join('')}</div>`);
    addSeriesFilms(showId, title, numbers);   // (its timeline, movies & specials)
  } catch (e) {
    openModal(`<div style="padding:30px"><h2>${esc(title)}</h2><p>${esc(e.message)}</p></div>`);
  }
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-season], [data-seasons]');
  if (!c) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (c.dataset.seasons) {                                     // a History card: "showId:1,2,3"
    const [id, list] = c.dataset.seasons.split(':');
    return openSeasons(id, list.split(',').map(Number), c.dataset.seasonsName);
  }
  const [id, n] = c.dataset.season.split(':');
  openSeasons(id, [Number(n)], c.dataset.seasonName);
}, true);

// ---- "Movies & specials" at the bottom of a series page: its films, V-Cinema, team-up films and
// TV specials, from TMDB, oldest first. Ones on your server play; the rest open their details page.
const FRANCHISE_WORDS = /kamen rider|masked rider|sentai|ranger|ultra/i;
function seriesKeyword(name) {
  const n = (name || '').replace(/\s*\(\d{4}\)\s*$/, '').split(':')[0].trim();
  if (/^kamen rider\s+\S/i.test(n)) return n.replace(/^kamen rider\s+/i, '');      // "Kuuga", "Den-O", "555"
  if (/^ultraman\s+\S/i.test(n)) return n.replace(/^ultraman\s+/i, '');            // "Tiga"
  if (/sentai/i.test(n)) return n.split(/\s+/).pop();                               // "Go-onger"
  return '';                                                                        // (too general to search)
}
async function seriesFilms(tmdbId, name) {
  const key = seriesKeyword(name);
  if (!hasTmdb() || !tmdbId) return { films: [], specials: [] };
  const words = key ? new RegExp(`(^|[^\\w-])${key.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}([^\\w-]|$)`, 'i') : null;
  const queries = [name, key && key.length >= 3 ? key : null].filter(Boolean);
  const [found, season0, mine] = await Promise.all([
    Promise.all(queries.flatMap(q => [1, 2].map(page => tmdb('/search/movie', { query: q, page }).then(r => r.results || []).catch(() => [])))),
    tmdb(`/tv/${tmdbId}/season/0`).catch(() => null),
    hasJf() ? jfItems({ IncludeItemTypes: 'Movie', Fields: 'ProviderIds', Limit: 500 }).catch(() => []) : [],
  ]);
  const seen = new Set();
  const films = found.flat().filter(m => {
    const t0 = (m.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seen.has(m.id) || seen.has(t0)) return false; seen.add(m.id); seen.add(t0);   // (TMDB has some twice)
    const t = `${m.title} ${m.original_title || ''}`;
    return words ? words.test(m.title) && FRANCHISE_WORDS.test(t) : m.title.toLowerCase().startsWith(name.toLowerCase());
  }).sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'));
  const onServer = new Map(mine.filter(m => m.ProviderIds?.Tmdb).map(m => [String(m.ProviderIds.Tmdb), m]));
  const specials = (season0?.episodes || []).map(e => ({ name: e.name, date: e.air_date, overview: e.overview }));
  return { films: films.map(m => ({ m, jf: onServer.get(String(m.id)) })), specials };
}
// TMDB lists multi-part specials one part at a time ("The Mystery Episode 1"…"Episode 5"): one entry each,
// first date to last. Parts TMDB never named ("Episode 18") are left out.
function specialGroups(specials) {
  const groups = new Map();
  for (const sp of specials) {
    if (!sp.date || /^(episode|special|part)\s*\d+$/i.test(sp.name.trim())) continue;
    if (/\bCMs?\b|commercial|\bPV\b|trailer|teaser|\bpanel\b|convention|comic-con|morphicon/i.test(sp.name)) continue;   // (adverts, promos)
    const title = sp.name.replace(/\s*#\s*\d+\b.*$/, '').replace(/[\s,:–-]*(?:episode|ep\.?|part|page|chapter|vol\.?)\s*\d+\s*$/i, '').trim() || sp.name;
    const g = groups.get(title) || { title, date: sp.date, end: sp.date, count: 0 };
    g.count++; if (sp.date < g.date) g.date = sp.date; if (sp.date > g.end) g.end = sp.date;
    groups.set(title, g);
  }
  return [...groups.values()];
}
// ---- "Timeline" on a series page: the show's run in order, with every film and special placed where
// it came out (e.g. "came out between episodes 44 and 45: best watched there"), then what followed it.
async function seriesTimeline(tmdbId, name, only) {
  if (!hasTmdb() || !tmdbId) return null;
  const show = await tmdb(`/tv/${tmdbId}`);
  const nums = only?.length ? only : (show.seasons || []).filter(x => x.season_number > 0 && x.episode_count).map(x => x.season_number).slice(0, 8);
  const seasons = (await Promise.all(nums.map(n => tmdb(`/tv/${tmdbId}/season/${n}`).catch(() => null)))).filter(Boolean);
  const multi = seasons.length > 1;
  const shows = hasJf() ? await jfItems({ IncludeItemTypes: 'Series', Limit: 300 }).catch(() => []) : [];
  const norm = t => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const eps = seasons.flatMap(x => (x.episodes || []).filter(e => e.air_date).map(e => ({
    date: e.air_date, label: multi ? `S${x.season_number} E${e.episode_number}` : `episode ${e.episode_number}`, name: e.name, season: x })));
  if (!eps.length) return null;
  eps.sort((a, b) => a.date.localeCompare(b.date));
  const first = eps[0], last = eps[eps.length - 1];
  const day = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const where = date => {
    if (date < first.date) return { when: 'before', note: 'Came out before the series started' };
    if (date > last.date) return { when: 'after', note: 'Came out after the finale: watch it once you have finished the series' };
    let i = 0;
    while (i + 1 < eps.length && eps[i + 1].date <= date) i++;
    const next = eps[i + 1];
    return { when: 'during', at: eps[i], note: next ? `Came out between ${eps[i].label} and ${next.label}: best watched after ${eps[i].label}` : `Came out alongside ${eps[i].label}` };
  };
  return (films, specials) => {
    if (only?.length) {
      const lo = String(Number(first.date.slice(0, 4)) - 1) + first.date.slice(4), hi = String(Number(last.date.slice(0, 4)) + 1) + last.date.slice(4);
      const near = d => d && d >= lo && d <= hi;
      films = films.filter(f => near(f.m.release_date)); specials = specials.filter(sp => near(sp.date));
    }
    const ev = [
      { date: first.date, kind: 'start', title: `${only?.length ? name : show.name} premieres`, note: `${first.label}: “${first.name}”` },
      ...(multi ? seasons.slice(1).filter(x => x.air_date).map(x => ({ date: x.air_date, kind: 'season', title: `${x.name} begins`, note: `${x.episodes?.length || ''} episodes` })) : []),
      { date: last.date, kind: 'end', title: last.date > new Date().toISOString().slice(0, 10) ? 'Final episode (scheduled)' : 'Final episode', note: `${last.label}: “${last.name}” · ${eps.length} episodes in all` },
      ...films.filter(f => f.m.release_date).map(({ m, jf }) => {
        const w = where(m.release_date);
        const item = jf ? null : remember([fromTmdb(m, 'movie')])[0];
        return { date: m.release_date, kind: 'film', title: m.title, note: w.note, poster: m.poster_path,
          attrs: jf ? `data-tl-movie="${esc(jf.Id)}" data-tl-name="${esc(jf.Name)}"` : `data-key="${esc(item.key)}"`, mine: !!jf };
      }),
      ...specialGroups(specials).map(g => {
        const jfShow = shows.find(x => norm(x.Name) === norm(g.title));
        const jfFilm = !jfShow && films.find(f => f.jf && norm(f.jf.Name) === norm(g.title))?.jf;
        const a = where(g.date), b = where(g.end);
        const note = g.count < 2 ? `TV special · ${a.note}`
          : a.when === 'during' && b.when === 'during' ? `${g.count} parts, out alongside ${a.at === b.at ? a.at.label : multi ? `${a.at.label}–${b.at.label}` : `episodes ${a.at.label.replace('episode ', '')}–${b.at.label.replace('episode ', '')}`}: watch them with those episodes`
          : `${g.count} parts · ${a.note}`;
        return { date: g.date, kind: 'special', title: g.title, note, mine: !!(jfShow || jfFilm),
          attrs: jfShow ? `data-jf="${esc(jfShow.Id)}" data-jftype="Series" data-jfname="${esc(jfShow.Name)}"`
            : jfFilm ? `data-tl-movie="${esc(jfFilm.Id)}" data-tl-name="${esc(jfFilm.Name)}"` : '' };
      }),
    ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'start' ? -1 : b.kind === 'start' ? 1 : 0));
    const icon = { start: '▶', season: '◆', end: '■', film: '🎬', special: '📺' };
    return `<h2>Timeline <small>in release order</small></h2>
      <ol class="timeline">${ev.map(x => {
        const tag = x.attrs ? 'button' : 'div';
        return `<li class="tl-${x.kind}"><span class="tl-dot">${icon[x.kind]}</span>
          <${tag} class="tl-item" ${x.attrs || ''}>
            ${x.poster ? `<img loading="lazy" src="${esc(tmdbImg(x.poster, 'w92'))}" alt="">` : ''}
            <div><div class="tl-date">${esc(day(x.date))}</div>
              <b>${esc(x.title)}</b>${x.mine ? ' <span class="badge server">▶ My server</span>' : ''}
              <div class="muted">${esc(x.note)}</div></div>
          </${tag}></li>`;
      }).join('')}</ol>`;
  };
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tl-movie]');
  if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  openMovie(b.dataset.tlMovie, b.dataset.tlName);
}, true);

async function addSeriesFilms(tmdbId, name, only) {
  const box = document.createElement('div');
  box.className = 'series-films';
  box.innerHTML = '<h2>Movies & specials</h2><div class="spinner">Looking up films and specials…</div>';
  const host = $('#modal-body .show-episodes') || $('#modal-body .detail-body > div:last-child') || $('#modal-body');
  host.appendChild(box);
  const [{ films, specials }, tl] = await Promise.all([seriesFilms(tmdbId, name), seriesTimeline(tmdbId, name, only).catch(() => null)]);
  if (!box.isConnected) return;
  if (tl) box.insertAdjacentElement('beforebegin', Object.assign(document.createElement('div'), { className: 'series-timeline', innerHTML: tl(films, specials) }));
  if (tl) specials.length = 0;                 // (the timeline already lists them, in order)
  if (!films.length && !specials.length) return void box.remove();
  const cards = films.map(({ m, jf }) => {
    if (jf) return jfCard(jf);
    const item = remember([fromTmdb(m, 'movie')])[0];
    return tmdbCard(item);
  }).join('');
  box.innerHTML = `${films.length ? `<h2>Movies & specials <small>${films.length}</small></h2><div class="row">${cards}</div>` : ''}
    ${specials.length ? `<h2>TV specials <small>${specials.length}</small></h2><ul class="tv-specials">${specials.map(sp =>
      `<li><b>${esc(sp.name)}</b>${sp.date ? ` <span class="muted">${esc(sp.date.slice(0, 4))}</span>` : ''}${sp.overview ? `<div class="muted">${esc(sp.overview.slice(0, 180))}${sp.overview.length > 180 ? '…' : ''}</div>` : ''}</li>`).join('')}</ul>` : ''}`;
}

async function showHeader({ tmdbId, title, poster, backdrop, year }) {
  let d = null;
  if (tmdbId && hasTmdb()) d = await tmdb(`/tv/${tmdbId}`).catch(() => null);
  if (!d) return `<div class="detail-body detail-plain"><div>${poster ? `<img class="poster" src="${esc(poster)}" alt="">` : ''}</div>
    <div><h1>${esc(title)}</h1>${year ? `<div class="muted">${esc(year)}</div>` : ''}</div></div>`;
  const item = remember([{ ...fromTmdb(d, 'tv'), title }])[0];
  const seasons = d.number_of_seasons ? `${d.number_of_seasons} season${d.number_of_seasons > 1 ? 's' : ''}` : '';
  const facts = [item.year || year, seasons, (d.genres || []).map(g => g.name).join(', '), d.vote_average ? `★ ${d.vote_average.toFixed(1)}` : ''].filter(Boolean).join(' · ');
  const bg = backdrop || (item.backdrop ? tmdbImg(item.backdrop, 'w1280') : '');
  const img = poster || (item.poster ? tmdbImg(item.poster) : '');
  return `<div class="detail-hero" style="background-image:url('${esc(bg)}')"></div>
    <div class="detail-body">
      <div>${img ? `<img class="poster" src="${esc(img)}" alt="">` : ''}</div>
      <div>
        <h1>${esc(title)}</h1>
        <div class="muted">${esc(facts)}</div>
        <div class="actions" id="list-actions" data-key="${esc(item.key)}">${listButtons(item)}</div>
        <p>${esc(item.overview)}</p>
      </div>
    </div>`;
}

async function openSeries(id, name) {
  openModal(`<div style="padding:24px 26px"><h1>${esc(name)}</h1><div class="spinner">Loading episodes…</div></div>`);
  try {
    const userId = await jfUserId();
    const [res, extras, show] = await Promise.all([
      jf(`/Shows/${id}/Episodes`, { userId, Fields: 'Overview' }),
      jf(`/Users/${userId}/Items/${id}/SpecialFeatures`).catch(() => []),  // the show's extras folder
      jf('/Items', { userId, ids: id, Fields: 'ProviderIds,ProductionYear' }).then(r => r.Items?.[0]).catch(() => null),
    ]);
    const header = await showHeader({
      tmdbId: show?.ProviderIds?.Tmdb, title: name, year: show?.ProductionYear,
      poster: jfImg(id, 450, show ? imgTag(show) : undefined),               // (your own poster)
      backdrop: show?.BackdropImageTags?.length ? `${jfBase()}/Items/${id}/Images/Backdrop?maxWidth=1280` : '',
    });
    const filmsFor = show?.ProviderIds?.Tmdb;
    const eps = res.Items || [];
    const bySeason = {};
    eps.forEach(e => (bySeason[e.SeasonName || 'Season ?'] ||= []).push(e));
    const extraRows = (extras || []).map(x => ({ ...x, Name: extraName(x.Name, name) }))
      .sort((a, b) => a.Name.localeCompare(b.Name, undefined, { numeric: true }));
    openModal(`${header}<div class="show-episodes">
      ${Object.entries(bySeason).map(([season, list]) => `<h2>${esc(season)}</h2><div class="episodes">
        ${list.map(e => `<div class="episode" data-jf="${esc(e.Id)}" data-jftype="Episode" data-jfname="${esc(`${name} — ${e.Name}`)}">
          <img loading="lazy" src="${esc(jfImg(e.Id, 200, imgTag(e)))}" alt="" onerror="this.style.visibility='hidden'">
          <div><b>${e.IndexNumber ?? ''}. ${esc(e.Name)}</b><div class="muted" style="font-size:12px">${esc((e.Overview || '').slice(0, 160))}</div></div>
        </div>`).join('')}</div>`).join('') || '<p class="muted">No episodes found.</p>'}
      ${extraRows.length ? `<h2>Extras</h2><div class="episodes">
        ${extraRows.map(x => `<div class="episode" data-jf="${esc(x.Id)}" data-jftype="Extra" data-jfname="${esc(`${name} — ${x.Name}`)}">
          <img loading="lazy" src="${esc(jfImg(x.Id, 200, imgTag(x)))}" alt="" onerror="this.style.visibility='hidden'">
          <div><b>${esc(x.Name)}</b><div class="muted" style="font-size:12px">${esc([EXTRA_TYPES[x.ExtraType], extraRuntime(x)].filter(Boolean).join(' · '))}</div></div>
        </div>`).join('')}</div>` : ''}</div>`);
    if (filmsFor) addSeriesFilms(filmsFor, name);
  } catch (e) {
    openModal(`<div style="padding:30px"><p>${esc(e.message)}</p></div>`);
  }
}

/* =========================================================================
   Events
   ========================================================================= */
document.addEventListener('click', e => {
  const t = e.target;
  const nav = t.closest('nav button[data-view]');
  if (nav) return show(nav.dataset.view);
  const go = t.closest('[data-go]');
  if (go) { closeModal(); return show(go.dataset.go); }

  const restartBtn = t.closest('[data-restart]');
  if (restartBtn) {
    e.stopPropagation();
    const card = restartBtn.closest('[data-jf]');
    return play(restartBtn.dataset.restart, card?.dataset.jfname || '', { fromStart: true });
  }
  const hideBtn = t.closest('[data-hide]');
  if (hideBtn) { e.stopPropagation(); return hideItems(hideBtn.dataset.hide, [hideBtn.dataset.hideId]); }
  const clearBtn = t.closest('[data-clear]');
  if (clearBtn) {
    const kind = clearBtn.dataset.clear, { label, section } = HIDE_LISTS[kind];
    const ids = [...document.querySelectorAll(`#${section} [data-hide="${kind}"]`)].map(b => b.dataset.hideId);
    const note = kind === 'resume' ? 'Your place in each is kept' : kind === 'nextup' ? 'Each comes back once you watch more of that show' : "Your watch history in Jellyfin isn't changed";
    if (ids.length && confirm(`Clear all ${ids.length} from ${label}? ${note}, and anything you watch again comes back.`)) hideItems(kind, ids);
    return;
  }
  const jfEl = t.closest('[data-jf]');
  if (jfEl) {
    const { jf: id, jftype: type, jfname: name } = jfEl.dataset;
    if (type === 'Series') return openSeries(id, name);
    // A movie poster opens its page first (Continue Watching / Next Up cards and Play buttons still play)
    if (type === 'Movie' && jfEl.classList.contains('card') && !jfEl.classList.contains('wide')) return openMovie(id, name);
    if (type === 'BoxSet') return openCollection(id, name);
    return play(id, name);
  }

  const status = t.closest('[data-status]');
  if (status) return setStatus($('#list-actions').dataset.key, status.dataset.status);

  const launch = t.closest('[data-launch]');
  if (launch) {
    const svc = state.services.find(s => s.id === launch.dataset.launch);
    const key = $('#list-actions')?.dataset.key;
    const item = itemsOnScreen.get(key);
    if (svc && item) launchOn(svc, item.title);
    return;
  }
  const tile = t.closest('[data-open-svc]');
  if (tile) { const svc = state.services.find(s => s.id === tile.dataset.openSvc); if (svc) { lastLaunchTitle = ''; openService(svc, svc.home); } return; }

  const tab = t.closest('[data-tab]');
  if (tab) { listTab = tab.dataset.tab; return renderWatchlist(); }

  const card = t.closest('.card[data-key]');
  if (card) return openDetail(card.dataset.key);

  if (t.id === 'jf-refresh') return refreshLibrary();
  if (t.id === 'save-settings') { readSettingsForm(); saveState(); toast('Settings saved'); return; }
  if (t.id === 'test-jf') {
    readSettingsForm();
    const out = $('#jf-status');
    out.textContent = 'Connecting…';
    jf('/System/Info').then(async info => {
      await jfUserId();
      saveState();
      out.textContent = `✓ Connected to "${info.ServerName}" (Jellyfin ${info.Version}) — saved`;
    }).catch(err => { out.textContent = '✕ ' + err.message; });
    return;
  }
  if (t === modal || t.closest('.modal-close')) return closeModal();
});

$('#search-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#search').value.trim();
  if (q) renderSearch(q);
});
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (playerOpen()) return; // the player handles its own keys
  if (e.key === 'Escape') closeModal();
  if ((e.key === '/' && !typing) || (e.key === 'f' && e.ctrlKey)) { e.preventDefault(); $('#search').focus(); $('#search').select(); }
});

// Start once every script (settings.js, player.js) has loaded
window.addEventListener('DOMContentLoaded', () => loadState().catch(e => toast('Could not load saved data: ' + e.message)).finally(() => {
  applyAppearance();
  if (hasHost) bridge('net_status').then(ok => { if (!ok) setOffline(true); }).catch(() => {});
  // The TV always opens on Home; the laptop uses Settings → Window → "Open on"
  show(!REMOTE && state.prefs.startPage in { home: 1, watchlist: 1, server: 1, services: 1 } ? state.prefs.startPage : 'home');
  const qs = new URLSearchParams(location.search);
  if (qs.get('testRestart')) setTimeout(() => { // test mode
    const b = document.querySelector('#sec-resume [data-restart]');
    console.info('test: restart button found:', !!b);
    b?.click();
    setTimeout(() => console.info('test: player open:', playerOpen(), 'started at', playing?.startAt, 's; title:', $('#p-title').textContent), 4000);
  }, 5000);
  if (qs.get('testHide')) setTimeout(() => { // test mode
    const cards = [...document.querySelectorAll(`#${qs.get('testList') === 'resume' ? 'sec-resume' : 'sec-watched'} [data-hide]`)];
    console.info('test: recently watched before:', cards.length);
    if (qs.get('testHide') === 'hide' && cards[0]) { hideItems(qs.get('testList') || 'watched', [cards[0].dataset.hideId]); console.info('test: hid', cards[0].dataset.hideId); }
    setTimeout(() => console.info('test: recently watched now:', document.querySelectorAll(`#${qs.get('testList') === 'resume' ? 'sec-resume' : 'sec-watched'} [data-hide]`).length, 'hidden list:', Object.keys(state.prefs[qs.get('testList') === 'resume' ? 'hiddenResume' : 'hiddenWatched'] || {}).length), 500);
  }, 5000);
  if (qs.get('collection')) setTimeout(() => openCollection(qs.get('collection'), qs.get('collectionName') || 'Collection'), 1500); // test mode
  if (qs.get('refresh')) setTimeout(() => refreshLibrary().then(() => console.info('test: refresh finished, button:', $('#jf-refresh')?.textContent)), 800); // test mode
  if (qs.get('q')) { $('#search').value = qs.get('q'); renderSearch(qs.get('q')); } // test mode
  if (qs.get('svc')) { const svc = state.services.find(x => x.id === qs.get('svc')); if (svc) openService(svc, qs.get('svcUrl') || svc.home); } // test mode
  if (qs.get('page')) { if (qs.get('stab')) { settingsTab = qs.get('stab'); listTab = qs.get('stab'); historyFranchise = qs.get('stab'); } show(qs.get('page')); } // test mode
  if (qs.get('play')) setTimeout(() => console.info('test: playback state — time', now().toFixed(1), 's, readyState', $('#video').readyState, ', paused', $('#video').paused, ', size', $('#video').videoWidth + 'x' + $('#video').videoHeight, ', mode', playing?.mode, ', subtitles', !!playing?.cues, ', offline', offline), 6500);
  if (qs.get('play')) { // test mode (see mediahub.py)
    play(qs.get('play'), 'Test playback', { seek: Number(qs.get('seek')) || 0 });
    const pauseAt = Number(qs.get('pauseAt'));
    if (pauseAt) $('#video').addEventListener('timeupdate', function stopAt() {
      if (now() >= pauseAt) { $('#video').pause(); $('#video').removeEventListener('timeupdate', stopAt); console.info('test: paused at', now().toFixed(1), 'subs:', $('#subs-layer').textContent);
        if (qs.get('panel')) actions.subs();
        if (qs.get('close')) setTimeout(() => closePlayer().then(() => console.info('test: player closed')), 1500); }
    });
  }
}));
