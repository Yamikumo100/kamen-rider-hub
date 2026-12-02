'use strict';
/* =========================================================================
   Full-screen video player for Jellyfin items (Netflix-style controls).

   - Plays the original file when this computer can decode it, otherwise asks
     Jellyfin to convert it (and then seeks by restarting the conversion).
   - Draws subtitles itself: Jellyfin converts text subtitles (SRT, ASS…) to
     WebVTT, which we parse and show over the video. Picture subtitles (PGS)
     can't be converted to text, so Jellyfin burns them into the video.
   - Reports progress to Jellyfin, so "Continue watching" and resume work in
     Kamen Rider Hub, Jellyfin web and the Jellyfin phone/TV apps.

   Uses helpers from app.js: $, esc, bridge, jf, jfBase, jfAuth, jfKeyParam,
   jfUserId, closeModal, state, currentView, renderHome.
   ========================================================================= */

const ICONS = {
  back: '<svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4.5h4.2v15H6zm7.8 0H18v15h-4.2z"/></svg>',
  get back10() { return skipIcon('M12 5V1.5L7 6l5 4.5V7a6.5 6.5 0 1 1-6.5 6.5H3.5A8.5 8.5 0 1 0 12 5z'); },
  get fwd10() { return skipIcon('M12 5V1.5L17 6l-5 4.5V7a6.5 6.5 0 1 0 6.5 6.5h2A8.5 8.5 0 1 1 12 5z'); },
  volume: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 5.5v13l9.5-6.5zm11 0h2.6v13H16z"/></svg>',
  subs: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-4l-4 3.5L8 18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2 6v2h5V9H6zm7 0v2h5V9h-5zm-7 4v2h8v-2H6zm10 0v2h2v-2h-2z"/></svg>',
  speed: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 4a10 10 0 0 0-8.7 15h17.4A10 10 0 0 0 12 4zm4.6 4.2-3.3 5.6a1.7 1.7 0 1 1-2.2-2.2z"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg>',
  exitFullscreen: '<svg viewBox="0 0 24 24"><path d="M8 4h2v6H4V8h4zm6 0h2v4h4v2h-6zM4 14h6v6H8v-4H4zm10 0h6v2h-4v4h-2z"/></svg>',
};

// Circular arrow with the skip length (Settings → Playback) written inside
function skipIcon(path) {
  const n = state.prefs.skipSeconds;
  return `<svg viewBox="0 0 24 24"><path d="${path}"/><text x="12" y="16.6" font-size="${n >= 10 ? 7 : 8}" font-weight="700" text-anchor="middle" font-family="sans-serif">${n}</text></svg>`;
}

const playerEl = $('#player');
const video = $('#video');
const subsLayer = $('#subs-layer');
const btn = name => playerEl.querySelector(`[data-p="${name}"]`);
const setIcon = (name, icon) => { btn(name).innerHTML = ICONS[icon]; };
['back', 'play', 'next', 'subs', 'speed', 'fullscreen'].forEach(n => setIcon(n, n));
setIcon('mute', 'volume');
function refreshSkipButtons() {
  const n = state.prefs.skipSeconds;
  setIcon('back10', 'back10'); setIcon('fwd10', 'fwd10');
  btn('back10').title = `Back ${n} seconds (←)`;
  btn('fwd10').title = `Forward ${n} seconds (→)`;
}
// Called by settings.js when a setting changes
function onPrefChanged(key) {
  if (key === 'skipSeconds') refreshSkipButtons();
}
refreshSkipButtons();

const TICKS = 1e7; // Jellyfin counts time in 100-nanosecond ticks
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];
let playing = null;  // the current playback session (see play())
let rate = 1;

function playerOpen() { return !playerEl.classList.contains('hidden'); }
const jfRequest = (method, path, json) => bridge('http_request', { method, url: jfBase() + path, headers: jfAuth(), json });
const fmtTime = s => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

// Position in the whole video. When Jellyfin converts from a start point,
// the stream's own clock starts at 0, so we add the offset back.
const now = () => (playing ? playing.offset + (video.currentTime || 0) : 0);
const total = () => playing?.duration || (playing ? playing.offset + (video.duration || 0) : 0);

function directUrl(p) {
  return `${jfBase()}/Videos/${p.id}/stream?static=true&MediaSourceId=${p.msId}&PlaySessionId=${p.session}&${jfKeyParam()}`;
}
function transcodeUrl(p, start) {
  let u = `${jfBase()}/Videos/${p.id}/stream.mp4?static=false&MediaSourceId=${p.msId}&VideoCodec=h264&AudioCodec=aac` +
    `&MaxStreamingBitrate=20000000&DeviceId=mediahub-desktop&PlaySessionId=${p.session}&StartTimeTicks=${Math.floor(start * TICKS)}`;
  if (p.burned != null) u += `&SubtitleStreamIndex=${p.burned}&SubtitleMethod=Encode`;
  if (p.audioIndex != null) u += `&AudioStreamIndex=${p.audioIndex}`;
  return `${u}&${jfKeyParam()}`;
}
function stopEncoding(p) {
  if (p.mode === 'transcode') jfRequest('DELETE', `/Videos/ActiveEncodings?deviceId=mediahub-desktop&playSessionId=${p.session}`).catch(() => {});
}

// The original file can be played as-is unless we need Jellyfin to change it:
// burned-in subtitles, a non-default audio track, or this computer can't decode it.
const neededMode = p => (p.burned != null || p.directFailed || (p.audioIndex != null && p.audioIndex !== p.defaultAudio) ? 'transcode' : 'direct');

// (Re)load the stream starting at `at` seconds
function load(at) {
  const p = playing;
  p.startAt = at;
  if (p.mode === 'direct') {
    p.offset = 0;
    video.src = directUrl(p);
    if (at > 1) video.addEventListener('loadedmetadata', () => { if (playing === p) video.currentTime = at; }, { once: true });
  } else {
    stopEncoding(p);
    p.offset = at;
    video.src = transcodeUrl(p, at);
  }
  video.defaultPlaybackRate = video.playbackRate = rate;
  spinner(true);
  video.play().catch(() => {});
}

function seekTo(t) {
  if (!playing) return;
  t = Math.min(Math.max(0, t), Math.max(0, total() - 1));
  if (playing.mode === 'direct') video.currentTime = t;
  else load(t);
  renderProgress();
  report('Progress');
}

/* ---- start / stop ------------------------------------------------------ */
async function play(id, name, opts = {}) {
  closeModal();
  if (playing) await stopPlayback();
  const p = playing = {
    id, msId: id, session: Math.random().toString(36).slice(2) + Date.now().toString(36),
    mode: 'direct', offset: 0, startAt: 0, duration: 0, item: null,
    subs: [], vtt: {}, cues: null, subIndex: null, burned: null, audios: [], audioIndex: null, defaultAudio: null,
    queue: [], qIndex: -1, lastReport: 0, directFailed: false,
  };
  if (!opts.keepSpeed) rate = state.prefs.defaultSpeed || 1;
  video.volume = Math.min(1, Math.max(0, (state.prefs.volume ?? 100) / 100));
  refreshSkipButtons();
  playerEl.classList.remove('hidden', 'idle');
  if (state.prefs.fullscreenPlayer && !fullscreenEl()) {
    try { const r = (playerEl.requestFullscreen || playerEl.webkitRequestFullscreen).call(playerEl); r?.catch?.(() => {}); } catch { /* not allowed */ }
  }
  $('#p-title').innerHTML = `<b>${esc(name || '')}</b>`;
  $('#player-web').href = `${jfBase()}/web/#/details?id=${encodeURIComponent(id)}`;
  btn('next').classList.add('hidden');
  closePanels();
  showMsg('');
  spinner(true);
  subsLayer.innerHTML = '';
  subsLayer.dataset.key = '';
  wakeUi();
  tick();

  let item;
  try {
    const userId = await jfUserId();
    item = (await jf('/Items', { ids: id, userId, Fields: 'MediaSources' })).Items?.[0];
    if (!item) throw new Error('That video is no longer on your server');
  } catch (e) {
    if (playing === p) { spinner(false); showMsg(e.message); }
    return;
  }
  if (playing !== p) return;
  p.item = item;
  // (a movie with two versions, e.g. Theatrical / Director's Cut: the one chosen on its page)
  const ms = item.MediaSources?.find(m => m.Id === opts.mediaSourceId) || item.MediaSources?.[0];
  if (ms) p.msId = ms.Id;
  p.duration = (item.RunTimeTicks || ms?.RunTimeTicks || 0) / TICKS;
  p.subs = (ms?.MediaStreams || []).filter(s => s.Type === 'Subtitle').map(s => ({
    index: s.Index,
    label: [s.Language ? languageName(s.Language) : '', s.Title || ''].filter(Boolean).join(' – ') || s.DisplayTitle || `Track ${s.Index}`,
    lang: s.Language || '', text: !!s.IsTextSubtitleStream, isDefault: !!s.IsDefault,
  }));
  p.audios = (ms?.MediaStreams || []).filter(s => s.Type === 'Audio').map(s => ({
    index: s.Index,
    label: [s.Language ? languageName(s.Language) : '', s.Title || (s.Channels > 2 ? `${s.Channels === 6 ? '5.1' : s.Channels + 'ch'}` : '')].filter(Boolean).join(' – ') || s.DisplayTitle || `Track ${s.Index}`,
    lang: s.Language || '', isDefault: !!s.IsDefault,
  }));
  p.defaultAudio = (p.audios.find(a => a.isDefault) || p.audios[0])?.index ?? null;
  // Preferred audio language (Settings → Audio)
  const wantAudio = state.prefs.audioLang && p.audios.find(a => normLang(a.lang) === state.prefs.audioLang);
  p.audioIndex = wantAudio ? wantAudio.index : p.defaultAudio;
  p.mode = neededMode(p);
  $('#p-title').innerHTML = titleHtml(item, name);

  // Resume where you left off (unless nearly finished, or turned off in Settings)
  const resume = state.prefs.resume && !opts.fromStart;
  let start = opts.seek ?? (resume ? (item.UserData?.PlaybackPositionTicks || 0) / TICKS : 0);
  if (p.duration && start > p.duration - 30) start = 0;
  load(start);
  report('start');

  // Subtitles (Settings → Subtitles)
  const text = p.subs.filter(s => s.text);
  const inMyLang = text.find(s => normLang(s.lang) === state.prefs.subsLang);
  const fileDefault = text.find(s => s.isDefault);
  const pick = { auto: fileDefault || inMyLang, always: inMyLang || fileDefault || text[0], off: null }[state.prefs.subsMode] ?? null;
  renderSubsPanel();
  if (pick) selectSub(pick.index);

  // Episode queue for "Next episode"
  if (item.Type === 'Episode' && item.SeriesId) {
    try {
      const userId = await jfUserId();
      const eps = (await jf(`/Shows/${item.SeriesId}/Episodes`, { userId })).Items || [];
      if (playing !== p) return;
      p.queue = eps;
      p.qIndex = eps.findIndex(e => e.Id === id);
      btn('next').classList.toggle('hidden', !eps[p.qIndex + 1]);
    } catch { /* no next button */ }
  }
}

async function stopPlayback() {
  const p = playing;
  if (!p) return;
  const position = now();
  playing = null;
  video.pause();
  if (p.item) await report('stop', p, position);
  stopEncoding(p);
}

async function closePlayer() {
  if (fullscreenEl()) exitFullscreen();
  closePanels();
  await stopPlayback();
  video.removeAttribute('src');
  video.load();
  subsLayer.innerHTML = '';
  playerEl.classList.add('hidden');
  keepScreenOn(false);
  if (currentView === 'home') renderHome(); // refresh "Continue watching"
  else if (currentView === 'watchlist') renderWatchlist();
}

function playNext() {
  const p = playing;
  const next = p?.queue[p.qIndex + 1];
  if (next) play(next.Id, next.Name, { keepSpeed: true });
}

/* ---- progress reporting to Jellyfin ------------------------------------ */
function report(kind, p = playing, position = now()) {
  if (!p?.item) return Promise.resolve();
  p.lastReport = Date.now();
  const body = {
    ItemId: p.id, MediaSourceId: p.msId, PlaySessionId: p.session,
    PositionTicks: Math.floor(position * TICKS),
    IsPaused: video.paused, IsMuted: video.muted, VolumeLevel: Math.round(video.volume * 100),
    PlayMethod: p.mode === 'direct' ? 'DirectPlay' : 'Transcode', CanSeek: true,
    SubtitleStreamIndex: p.subIndex ?? -1, AudioStreamIndex: p.audioIndex ?? undefined,
  };
  const path = { start: '/Sessions/Playing', Progress: '/Sessions/Playing/Progress', stop: '/Sessions/Playing/Stopped' }[kind];
  const session = jfRequest('POST', path, body).catch(e => console.warn('report', kind, e.message));
  // An API key isn't tied to a user, so Jellyfin doesn't save the position
  // from session reports. Save it to the user's watch data directly.
  const saved = kind === 'start' ? null : saveWatchData(p, position);
  return Promise.all([session, saved]);
}

// Resume position, "watched" status and last-played date (for Recently Watched)
async function saveWatchData(p, position) {
  const dur = p.duration || 0;
  if (!dur) return;
  const done = position >= dur * 0.9;
  const resumable = position >= 10;     // (anything you've started goes into Continue Watching, like Netflix)
  const data = { LastPlayedDate: new Date().toISOString() };
  if (done) Object.assign(data, { Played: true, PlaybackPositionTicks: 0, PlayCount: (p.item.UserData?.PlayCount || 0) + (p.countedPlay ? 0 : 1) });
  else if (resumable) data.PlaybackPositionTicks = Math.floor(position * TICKS);
  else if (!p.startAt) data.PlaybackPositionTicks = 0;   // (opened and closed again straight away: keep the place you had)
  if (done) p.countedPlay = true;
  try {
    const userId = await jfUserId();
    const r = await jfRequest('POST', `/UserItems/${p.id}/UserData?userId=${encodeURIComponent(userId)}`, data);
    if (r.status >= 300) console.warn('saving watch data failed', r.status);
  } catch (e) { console.warn('saving watch data', e.message); }
}

/* ---- subtitles ---------------------------------------------------------- */
const LANG_ALIASES = { en: 'eng', ja: 'jpn', es: 'spa', fr: 'fre', fra: 'fre', de: 'ger', deu: 'ger', it: 'ita', pt: 'por', ko: 'kor', zh: 'chi', zho: 'chi', ru: 'rus', ar: 'ara' };
const normLang = c => { c = (c || '').toLowerCase(); return LANG_ALIASES[c] || c; };
const LANG_NAMES = { eng: 'English', en: 'English', jpn: 'Japanese', ja: 'Japanese', spa: 'Spanish', es: 'Spanish', fre: 'French', fra: 'French', fr: 'French', ger: 'German', deu: 'German', de: 'German', ita: 'Italian', por: 'Portuguese', chi: 'Chinese', zho: 'Chinese', kor: 'Korean', rus: 'Russian', ara: 'Arabic' };
const languageName = code => LANG_NAMES[code.toLowerCase()] || code.toUpperCase();

function parseVtt(text) {
  const toSec = s => s.trim().split(':').reduce((acc, x) => acc * 60 + parseFloat(x.replace(',', '.')), 0);
  const cues = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const i = lines.findIndex(l => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const body = lines.slice(i + 1).join('\n').trim();
    if (!body) continue;
    const html = esc(body)
      .replace(/&lt;(\/?)(i|b|u)&gt;/g, '<$1$2>')   // keep italics/bold/underline
      .replace(/&lt;[^&]*?&gt;/g, '')               // drop other cue tags
      .replace(/\n/g, '<br>');
    cues.push({ start: toSec(a), end: toSec(b.trim().split(/\s+/)[0]), html });
  }
  return cues.sort((x, y) => x.start - y.start);
}

async function selectSub(index) {
  const p = playing;
  if (!p) return;
  const sub = p.subs.find(s => s.index === index) || null;
  const at = video.currentTime > 0 ? now() : p.startAt;
  const wasBurned = p.burned != null;
  p.subIndex = sub ? sub.index : null;
  p.cues = null;
  renderSubsPanel();

  if (sub && !sub.text) {               // picture subtitles → burn in
    p.burned = sub.index;
    p.mode = 'transcode';
    showMsg('Adding subtitles to the video…');
    load(at);
    return;
  }
  if (wasBurned) {                       // back to the normal stream
    p.burned = null;
    p.mode = neededMode(p);
    load(at);
  }
  if (!sub) return;
  try {
    if (!p.vtt[sub.index]) {
      const r = await jfRequest('GET', `/Videos/${p.id}/${p.msId}/Subtitles/${sub.index}/0/Stream.vtt`);
      if (r.status !== 200) throw new Error(`Couldn't load subtitles (error ${r.status})`);
      p.vtt[sub.index] = parseVtt(r.body);
    }
    if (playing === p && p.subIndex === sub.index) p.cues = p.vtt[sub.index];
  } catch (e) {
    console.warn('subtitles', e.message);
    flashMsg(e.message);
  }
}

function selectAudio(index) {
  const p = playing;
  if (!p || index === p.audioIndex) return;
  const at = video.currentTime > 0 ? now() : p.startAt;
  p.audioIndex = index;
  p.mode = neededMode(p);
  if (p.mode === 'transcode') showMsg('Switching audio…');
  load(at);
  renderSubsPanel();
}

function renderSubs() {
  const cues = playing?.cues;
  let key = '', html = '';
  if (cues) {
    const t = now();
    const active = cues.filter(c => c.start <= t && t < c.end);
    key = active.map(c => c.start).join();
    html = active.map(c => `<span>${c.html}</span>`).join('<br>');
  }
  if (key !== subsLayer.dataset.key) { subsLayer.dataset.key = key; subsLayer.innerHTML = html; }
}

/* ---- panels (subtitles, speed) ----------------------------------------- */
function renderSubsPanel() {
  const p = playing;
  const list = $('#p-subs-list');
  const opts = [{ index: null, label: 'Off' }, ...(p?.subs || []).map(s => ({ index: s.index, label: s.text ? s.label : `${s.label} (picture)` }))];
  list.innerHTML = opts.map(o => `<li data-sub="${o.index ?? 'off'}" class="${(p?.subIndex ?? null) === o.index ? 'on' : ''}">${esc(o.label)}</li>`).join('');
  const audios = p?.audios || [];
  $('#p-audio-list').innerHTML = audios.length
    ? audios.map(a => `<li data-audio="${a.index}" class="${p.audioIndex === a.index ? 'on' : ''}">${esc(a.label)}</li>`).join('')
    : '<li class="on">Default</li>';
}
function renderSpeedPanel() {
  $('#p-speed-list').innerHTML = SPEEDS.map(s => `<li data-speed="${s}" class="${s === rate ? 'on' : ''}">${s === 1 ? 'Normal (1x)' : `${s}x`}</li>`).join('');
}
function togglePanel(id) {
  const el = $(id);
  const open = el.classList.contains('hidden');
  closePanels();
  if (open) { el.classList.remove('hidden'); wakeUi(); }
}
function closePanels() { playerEl.querySelectorAll('.p-panel').forEach(el => el.classList.add('hidden')); }
const panelOpen = () => !!playerEl.querySelector('.p-panel:not(.hidden)');

/* ---- UI state ----------------------------------------------------------- */
function showMsg(text) { $('#player-msg').textContent = text; }
let msgTimer;
function flashMsg(text) { showMsg(text); clearTimeout(msgTimer); msgTimer = setTimeout(() => showMsg(''), 4000); }
function spinner(on) { $('#p-spinner').classList.toggle('hidden', !on); }
function flash(icon) {
  const el = $('#p-flash');
  el.innerHTML = ICONS[icon];
  el.classList.remove('show');
  void el.offsetWidth; // restart the animation
  el.classList.add('show');
}

let idleTimer;
function wakeUi() {
  playerEl.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (playing && !video.paused && !panelOpen() && !dragging) playerEl.classList.add('idle');
  }, (state.prefs.hideControlsAfter || 3) * 1000);
}

function titleHtml(item, name = '') {
  if (item.ExtraType && name.includes(' — ')) {             // an extra: "Show — Yuta-Cafe 01" from the show page
    const [show, extra] = name.split(' — ');
    return `<b>${esc(show)}</b><span>${esc(extra)}</span>`;
  }
  if (item.Type === 'Episode') {
    const ep = isSpecial(item) ? 'Special' : `E${item.IndexNumber}`;
    return `<b>${esc(item.SeriesName || '')}</b><span>${ep} “${esc(item.Name)}”</span>`;
  }
  return `<b>${esc(item.Name)}</b>`;
}

let dragging = false, dragTime = 0, lastPct = '', lastLeft = null, lastBuf = '';
function renderProgress() {
  const dur = total();
  const t = dragging ? dragTime : now();
  const pct = dur ? Math.min(100, (t / dur) * 100) : 0;
  // (60 times a second: only touch the page when something you'd see has changed)
  const w = pct.toFixed(2) + '%';
  if (w !== lastPct) { lastPct = w; $('#p-played').style.width = w; $('#p-knob').style.left = w; }
  const left = dur ? fmtTime(dur - t) : '';
  if (left !== lastLeft) { lastLeft = left; $('#p-remaining').textContent = left; }
  if (playing && video.buffered.length && dur) {
    const end = playing.offset + video.buffered.end(video.buffered.length - 1);
    const b = Math.min(100, (end / dur) * 100).toFixed(1) + '%';
    if (b !== lastBuf) { lastBuf = b; $('#p-buffer').style.width = b; }
  }
}

// One loop while the player is open: progress bar, subtitles, periodic reports
let lastClock = -1;
function tick() {
  if (!playerOpen()) return;
  // The video's clock is moving, so it isn't loading any more. (After a skip, the laptop's WebKit
  // often never says "playing" again, which left the loading circle up over a playing video.)
  const c = video.currentTime;
  if (c > lastClock && c - lastClock < 1 && lastClock >= 0 && video.readyState >= 2 && !video.paused && !video.seeking) spinner(false);
  lastClock = c;
  renderProgress();
  renderSubs();
  if (playing?.item && !video.paused && Date.now() - playing.lastReport > 10000) report('Progress');
  requestAnimationFrame(tick);
}

/* ---- fullscreen ---------------------------------------------------------- */
const fullscreenEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function exitFullscreen() { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
function toggleFullscreen() {
  if (fullscreenEl()) exitFullscreen();
  else (playerEl.requestFullscreen || playerEl.webkitRequestFullscreen).call(playerEl);
}
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(ev, () => setIcon('fullscreen', fullscreenEl() ? 'exitFullscreen' : 'fullscreen'));
}

/* ---- actions ------------------------------------------------------------ */
function togglePlay() {
  if (!playing) return;
  if (video.paused) { video.play().catch(() => {}); flash('play'); }
  else { video.pause(); flash('pause'); }
}
function skip(dir) { seekTo(now() + dir * state.prefs.skipSeconds); flash(dir < 0 ? 'back10' : 'fwd10'); }
function setVolume(v) {
  video.volume = Math.min(1, Math.max(0, v));
  video.muted = video.volume === 0;
}

const actions = {
  back: () => closePlayer(),
  play: togglePlay,
  back10: () => skip(-1),
  fwd10: () => skip(1),
  mute: () => { video.muted = !video.muted; },
  next: playNext,
  subs: () => { renderSubsPanel(); togglePanel('#p-subs-panel'); },
  speed: () => { renderSpeedPanel(); togglePanel('#p-speed-panel'); },
  fullscreen: toggleFullscreen,
};

playerEl.addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (b) { e.stopPropagation(); return actions[b.dataset.p](); }
  const sub = e.target.closest('[data-sub]');
  if (sub) { selectSub(sub.dataset.sub === 'off' ? null : Number(sub.dataset.sub)); return closePanels(); }
  const aud = e.target.closest('[data-audio]');
  if (aud) { selectAudio(Number(aud.dataset.audio)); return closePanels(); }
  const sp = e.target.closest('[data-speed]');
  if (sp) { rate = Number(sp.dataset.speed); video.playbackRate = video.defaultPlaybackRate = rate; return closePanels(); }
  if (e.target.closest('.p-panel, .p-bottom, .p-top')) return;
  if (panelOpen()) return closePanels();
  togglePlay(); // click on the picture
});
video.addEventListener('dblclick', toggleFullscreen);
playerEl.addEventListener('mousemove', wakeUi);

const vol = $('#p-vol');
vol.addEventListener('input', () => setVolume(Number(vol.value)));
video.addEventListener('volumechange', () => {
  setIcon('mute', video.muted || video.volume === 0 ? 'mute' : 'volume');
  vol.value = video.muted ? 0 : video.volume;
  if (state.prefs.rememberVolume && playing && !video.muted) {
    state.prefs.volume = Math.round(video.volume * 100);
    saveStateSoon();
  }
});

// Progress bar: hover preview, click and drag to seek
const bar = $('#p-progress');
const timeAt = clientX => {
  const r = bar.getBoundingClientRect();
  return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * total();
};
bar.addEventListener('mousemove', e => {
  const r = bar.getBoundingClientRect();
  const hover = $('#p-hover-time');
  hover.style.left = Math.min(Math.max(e.clientX - r.left, 24), r.width - 24) + 'px';
  hover.textContent = fmtTime(timeAt(e.clientX));
});
bar.addEventListener('pointerdown', e => {
  dragging = true;
  dragTime = timeAt(e.clientX);
  bar.classList.add('dragging');
  try { bar.setPointerCapture(e.pointerId); } catch { /* (no real pointer) */ }
});
bar.addEventListener('pointermove', e => {
  if (!dragging) return;
  dragTime = timeAt(e.clientX);
  const r = bar.getBoundingClientRect(), hover = $('#p-hover-time');     // (shows the time under your finger)
  hover.style.left = Math.min(Math.max(e.clientX - r.left, 24), r.width - 24) + 'px';
  hover.textContent = fmtTime(dragTime);
  wakeUi();
});
bar.addEventListener('pointerup', e => {
  if (!dragging) return;
  dragging = false;
  bar.classList.remove('dragging');
  seekTo(timeAt(e.clientX));
});
// (a touch the phone takes over part-way: still jump to where the finger was)
bar.addEventListener('pointercancel', () => {
  if (!dragging) return;
  dragging = false;
  bar.classList.remove('dragging');
  seekTo(dragTime);
});

// Video events
// On the TV, keep the screen on while something plays (TvLauncher's MediaHubTV object)
const keepScreenOn = on => { try { NATIVE?.setPlaying(on); } catch { /* not on the TV / phone */ } };
video.addEventListener('play', () => { setIcon('play', 'pause'); wakeUi(); report('Progress'); keepScreenOn(true); });
video.addEventListener('pause', () => { setIcon('play', 'play'); wakeUi(); if (playing) report('Progress'); keepScreenOn(false); });
video.addEventListener('waiting', () => spinner(true));
video.addEventListener('playing', () => { spinner(false); showMsg(''); });
video.addEventListener('canplay', () => spinner(false));
// (skipped while paused: once it has jumped there, there's nothing to wait for)
video.addEventListener('seeked', () => { if (video.paused && video.readyState >= 1) spinner(false); });
video.addEventListener('ended', () => {
  if (!playing) return;
  if (state.prefs.autoplayNext && playing.queue[playing.qIndex + 1]) playNext();
  else closePlayer();
});
video.addEventListener('error', () => {
  const p = playing;
  if (!p || !video.getAttribute('src')) return;
  if (p.mode === 'direct') {
    // This computer can't decode the original file: ask Jellyfin to convert it
    p.directFailed = true;
    p.mode = 'transcode';
    showMsg('Converting for playback…');
    load(video.currentTime > 0 ? now() : p.startAt);
  } else {
    spinner(false);
    showMsg(p.burned != null
      ? 'Could not play with those subtitles. Pick another subtitle track.'
      : 'This video could not be played here. Try "Open in Jellyfin web" in the subtitles menu.');
  }
});

// Keyboard: Space/K play, ←/→ 10s, ↑/↓ volume, F full screen, M mute, N next, Esc back
document.addEventListener('keydown', e => {
  if (!playerOpen() || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  const map = {
    ' ': togglePlay, k: togglePlay,
    arrowleft: () => skip(-1), arrowright: () => skip(1),
    arrowup: () => setVolume(video.volume + 0.1), arrowdown: () => setVolume(video.volume - 0.1),
    f: toggleFullscreen, m: actions.mute, n: playNext,
    escape: () => (panelOpen() ? closePanels() : fullscreenEl() ? exitFullscreen() : closePlayer()),
  };
  if (map[k]) { e.preventDefault(); map[k](); wakeUi(); }
});

// Report where you stopped if the window is closed mid-video
window.addEventListener('beforeunload', () => { if (playing) report('stop'); });
