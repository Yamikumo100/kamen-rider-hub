'use strict';
/* =========================================================================
   Shows Toei streams officially on YouTube (just Kamen Rider MY-TH for now).
   - Episode list: the official playlist, read by the laptop (youtube_feed.py).
     Toei keeps #1, #2 and the newest few up; the rest show as "not on YouTube right now".
   - Plays in YouTube's own player (yt-player.html, served by the TV server so
     YouTube accepts it), on top of Kamen Rider Hub. Your place is saved in state.yt.
   - Shows up on My Server, in Continue Watching and in Next Up.
   ========================================================================= */
const YT_SHOWS = {
  myth: {
    name: 'Kamen Rider MY-TH', year: 2026, tmdbId: 318445,
    startThrough: 10,   // you'd watched up to #10 on YouTube before it was added here
    // How long Toei leaves each weekly episode up. Seen Nov 2026: #9 (Nov 9) still up, #8 (Nov 2) gone,
    // so about 3 weeks (gone when the 3rd newer episode arrives). #1 and #2 stay up for good.
    keepDays: 21, keepForever: [1, 2],
    poster: 'posters/myth.jpg', backdrop: 'https://image.tmdb.org/t/p/w1280/iAlEIgE5Tx56kzuaYpLPV63hJwN.jpg',
    channel: 'TOEI TOKUSATSU WORLD OFFICIAL',
  },
  // Older series Toei streams on the same channel. Kamen Rider (1971) and Zeztz are up in full; Kuuga and
  // Ex-Aid are released weekly (#1, #2 + the newest few); Agito and Kabuto have #1 and #2 so far.
  // (No "leaving YouTube" estimates for these until we've seen how long Toei keeps them.)
  rider1971: { name: 'Kamen Rider (1971)', series: '(1971)', year: 1971, tmdbId: 2661, poster: 'posters/rider1971.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL', blurb: 'The original Showa series. All 98 episodes stream free on YouTube.' },
  kuuga: { name: 'Kamen Rider Kuuga', year: 2000, tmdbId: 239741, poster: 'posters/kuuga.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL' },
  agito: { name: 'Kamen Rider Agito', year: 2001, tmdbId: 261965, poster: 'posters/agito.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL' },
  kabuto: { name: 'Kamen Rider Kabuto', year: 2006, tmdbId: 255404, poster: 'posters/kabuto.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL' },
  exaid: { name: 'Kamen Rider Ex-Aid', year: 2016, tmdbId: 262158, poster: 'posters/exaid.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL' },
  zeztz: { name: 'Kamen Rider Zeztz', year: 2025, tmdbId: 295434, poster: 'posters/zeztz.jpg', channel: 'TOEI TOKUSATSU WORLD OFFICIAL', blurb: 'The whole series streams free on YouTube.' },
};
// The player page comes from the TV server (on the TV: the same place as Kamen Rider Hub itself)
// (from a web address already, like the TV or Windows: right next to the page; from a file (Linux): the TV server)
const ytPlayerUrl = () => (REMOTE || location.protocol.startsWith('http') ? '' : 'http://127.0.0.1:8097/') + 'yt-player.html';

/* ---- progress ---------------------------------------------------------- */
function ytShowState(show) {
  state.yt ||= {};
  const s = (state.yt[show] ||= { through: YT_SHOWS[show]?.startThrough || 0, eps: {}, v: 2 });
  if (!s.v) {                       // first version guessed #11 was watched; it wasn't
    s.v = 2;
    if (show === 'myth' && s.through === 11 && !s.eps[11]?.done) s.through = 10;
  }
  return s;   // through: watched everything up to this episode
}
const ytEpState = (show, n) => ytShowState(show).eps[n] || {};
const ytDone = (show, n) => n <= ytShowState(show).through || !!ytEpState(show, n).done;
function ytSaveProgress(show, ep, t, d, force = false) {
  const s = ytShowState(show);
  const cur = s.eps[ep.n] ||= {};
  Object.assign(cur, { id: ep.id, t: Math.round(t), d: Math.round(d) || ep.seconds || cur.d || 0, at: Date.now() });
  if (cur.d && t / cur.d >= 0.9) cur.done = true;
  // Keep "through" moving when you watch in order
  while (ytDone(show, s.through + 1) && s.eps[s.through + 1]?.done) s.through++;
  if (force || !ytSaveProgress.last || Date.now() - ytSaveProgress.last > 15000) { ytSaveProgress.last = Date.now(); saveStateSoon(); }
}

function ytSetWatched(show, n, watched) {
  const s = ytShowState(show);
  if (watched) {
    (s.eps[n] ||= {}).done = true;
    while (s.eps[s.through + 1]?.done) s.through++;
  } else {
    if (n <= s.through) {                       // everything before it stays watched
      for (let i = n + 1; i <= s.through; i++) (s.eps[i] ||= {}).done = true;
      s.through = n - 1;
    }
    if (s.eps[n]) { delete s.eps[n].done; s.eps[n].t = 0; }
  }
  saveStateSoon();
}

/* ---- episode list ------------------------------------------------------ */
async function ytEpisodes(show) {
  state.cache.yt ||= {};
  try {
    const eps = await bridge('yt_episodes', { show });
    state.cache.yt[show] = { at: Date.now(), eps }; saveStateSoon();
    return eps;
  } catch (e) {
    if (state.cache.yt[show]?.eps) return state.cache.yt[show].eps;   // offline: the last list we saw
    throw e;
  }
}
// When will this episode probably leave YouTube? Only for the weekly releases: re-uploads
// (a batch of episodes at once, or older episodes put up after newer ones) get no estimate.
function ytLeaves(show, ep, eps) {
  const cfg = YT_SHOWS[show];
  const pub = Date.parse(ep.published || '');
  if (!pub || !cfg.keepDays || (cfg.keepForever || []).includes(ep.n)) return null;
  const DAY = 864e5;
  if (eps.some(o => o.n > ep.n && Date.parse(o.published || '') < pub - DAY)) return null;     // a newer episode came first
  const batch = eps.filter(o => !(cfg.keepForever || []).includes(o.n) && Math.abs(Date.parse(o.published || '') - pub) < 2 * DAY);
  if (batch.length >= 3) return null;                                                             // several at once: a re-release
  return new Date(pub + cfg.keepDays * DAY);
}
function ytLeavesText(show, ep, eps, short = false) {
  const when = ytLeaves(show, ep, eps);
  if (!when) return '';
  const days = Math.ceil((when - Date.now()) / 864e5);
  if (days < 0) return '';                                   // past the estimate but still up: say nothing
  const date = when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (short) return days <= 1 ? 'leaves YouTube soon' : `leaves YouTube in ${days} days`;
  return days <= 1 ? `Likely leaving YouTube today or tomorrow` : `Likely leaves YouTube in ${days} days (around ${date})`;
}
const ytThumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const ytWatchUrl = id => `https://www.youtube.com/watch?v=${id}`;

/* ---- cards ------------------------------------------------------------- */
function ytShowCard(show) {
  const s = YT_SHOWS[show];
  return `<div class="card" data-yt-show="${esc(show)}" data-jfname="${esc(s.name)}">
    <div class="poster"><img loading="lazy" src="${esc(s.poster)}" alt=""></div>
    <div class="title" title="${esc(s.name)}">${esc(s.name)}</div>
    <div class="meta">${s.year} · Series</div>
    <div class="badges"><span class="badge yt">▶ YouTube</span></div>
  </div>`;
}
function ytWideCard(it, opts = {}) {
  const { show, ep } = it, s = YT_SHOWS[show], st = ytEpState(show, ep.n);
  if (it.caughtUp) return `<div class="card wide" data-yt-show="${esc(show)}" data-jfname="${esc(s.name)}">
    <div class="poster"><img loading="lazy" src="${esc(ytThumb(ep.id))}" alt=""></div>
    <div class="title" title="${esc(s.name)}">${esc(s.name)}</div>
    <div class="meta">✓ Up to date · new episodes weekly on YouTube</div>
  </div>`;
  const pct = st.d && st.t && !st.done ? Math.min(100, (st.t / st.d) * 100) : 0;
  const left = pct ? Math.max(1, Math.round((st.d - st.t) / 60)) : 0;
  return `<div class="card wide" data-yt-play="${esc(show)}:${ep.n}" data-jfname="${esc(`${s.name} — Episode ${ep.n}`)}">
    <div class="poster"><img loading="lazy" src="${esc(ytThumb(ep.id))}" alt=""><span class="play-hover">▶</span>
      ${opts.removable ? `<span class="card-actions"><button class="card-btn card-x" data-hide="${opts.removable}" data-hide-id="${esc(ep.id)}" title="Remove from ${HIDE_LISTS[opts.removable].label}">✕</button></span>` : ''}
      ${pct ? `<div class="pbar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ''}</div>
    <div class="title" title="${esc(s.name)}">${esc(s.name)}</div>
    <div class="meta">Episode ${ep.n} · YouTube${left ? ` · ${left} min left` : ''}${ytSoon(show, ep) ? ` · <span class="yt-leaving">⏳ ${esc(ytSoon(show, ep))}</span>` : ''}</div>
  </div>`;
}
// "leaves YouTube in 5 days" for cards, when it's within 10 days
function ytSoon(show, ep) {
  const eps = state.cache.yt?.[show]?.eps || [];
  const when = ytLeaves(show, ep, eps);
  return when && when - Date.now() < 10 * 864e5 ? ytLeavesText(show, ep, eps, true) : '';
}
// Put the YouTube shows into My Server's Shows row, in alphabetical order
function ytAddShowCards(rowSel) {
  const row = $(rowSel);
  if (!row || row.querySelector('[data-yt-show]')) return;
  row.querySelector('.empty')?.remove();
  for (const show of Object.keys(YT_SHOWS)) {
    const name = YT_SHOWS[show].name.toLowerCase();
    const after = [...row.querySelectorAll('.card')].find(c => (c.dataset.jfname || '').toLowerCase() > name);
    after ? after.insertAdjacentHTML('beforebegin', ytShowCard(show)) : row.insertAdjacentHTML('beforeend', ytShowCard(show));
  }
}

/* ---- Home: Continue Watching / Next Up --------------------------------- */
async function ytResumeItems() {
  const out = [];
  for (const show of Object.keys(YT_SHOWS)) {
    const s = ytShowState(show);
    let eps = state.cache.yt?.[show]?.eps;
    for (const [n, st] of Object.entries(s.eps)) {
      if (st.done || !st.t || st.t < 60 || ytDone(show, +n)) continue;
      if (eps === undefined) eps = await ytEpisodes(show).catch(() => []);
      const ep = (eps || []).find(e => e.n === +n);
      if (ep) out.push({ yt: true, show, ep, at: st.at });
    }
  }
  return out;
}
async function ytNextUpItems({ forNextUp = false } = {}) {
  const out = [];
  for (const show of Object.keys(YT_SHOWS)) {
    const s = ytShowState(show);
    if (!s.through && !Object.keys(s.eps).length) continue;            // not following it
    const eps = await ytEpisodes(show).catch(() => []);
    const next = eps.find(e => !ytDone(show, e.n) && e.n > s.through && !(ytEpState(show, e.n).t >= 60));
    if (next && !(forNextUp && state.prefs.hiddenNextUp?.[next.id])) out.push({ yt: true, show, ep: next, at: Date.now() });
  }
  return out;
}
// My List → Watching: where you are in each YouTube show you follow
// (the episode you're partway through, else the next one, else "up to date")
async function ytWatchingItems() {
  const [resume, next] = await Promise.all([ytResumeItems(), ytNextUpItems()]);
  const out = [];
  for (const show of Object.keys(YT_SHOWS)) {
    const s = ytShowState(show);
    if (!s.through && !Object.keys(s.eps).length) continue;
    const pick = resume.find(i => i.show === show) || next.find(i => i.show === show);
    if (pick) { out.push(pick); continue; }
    const eps = await ytEpisodes(show).catch(() => []);
    const latest = eps[eps.length - 1];
    const lastAt = Math.max(0, ...Object.values(s.eps).map(e => e.at || 0));
    if (latest) out.push({ yt: true, show, ep: latest, caughtUp: true, at: lastAt });
  }
  return out;
}

// Mix YouTube episodes into a list of Jellyfin items, most recent first
function ytMerge(jfItems, ytItems) {
  const when = it => (it.yt ? it.at : Date.parse(it.UserData?.LastPlayedDate || '') || 0);
  return [...ytItems, ...jfItems].sort((a, b) => when(b) - when(a));
}

/* ---- show page --------------------------------------------------------- */
async function openYtShow(show) {
  const s = YT_SHOWS[show];
  openModal(`<div style="padding:24px 26px"><h1>${esc(s.name)}</h1><div class="spinner">Loading episodes…</div></div>`);
  let eps, header;
  try { [eps, header] = await Promise.all([ytEpisodes(show), showHeader({ tmdbId: s.tmdbId, title: s.name, poster: s.poster, year: s.year })]); }
  catch (e) { return openModal(`<div style="padding:30px"><h1>${esc(s.name)}</h1><p>${esc(e.message)}</p></div>`); }
  const have = new Map(eps.map(e => [e.n, e]));
  const last = Math.max(0, ...eps.map(e => e.n), ytShowState(show).through);
  const rows = [];
  for (let n = 1; n <= last; n++) {
    const ep = have.get(n), st = ytEpState(show, n), done = ytDone(show, n);
    const pct = !done && st.d && st.t ? Math.min(100, (st.t / st.d) * 100) : 0;
    rows.push(ep
      ? `<div class="episode" data-yt-play="${esc(show)}:${n}" data-jfname="${esc(`${s.name} — Episode ${n}`)}">
          <img loading="lazy" src="${esc(ytThumb(ep.id))}" alt="">
          <div><b>${n}. Episode ${n}</b>${done ? ' <span class="yt-done">✓ Watched</span>' : ''}
            <div class="muted" style="font-size:12px">${Math.round(ep.seconds / 60) || 23} min${pct ? ` · ${Math.max(1, Math.round((st.d - st.t) / 60))} min left` : ''}</div>
            ${!done && ytLeavesText(show, ep, eps) ? `<div class="yt-leaving">⏳ ${esc(ytLeavesText(show, ep, eps))}</div>` : ''}
            ${pct ? `<div class="pbar yt-ep-bar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ''}</div>
          <button class="btn small yt-mark" data-yt-mark="${esc(show)}:${n}:${done ? 0 : 1}">${done ? 'Mark unwatched' : 'Mark watched'}</button>
        </div>`
      : `<div class="episode yt-gone" title="Toei only keeps the first and newest episodes on YouTube">
          <div class="yt-gone-img">#${n}</div>
          <div><b>${n}. Episode ${n}</b>${done ? ' <span class="yt-done">✓ Watched</span>' : ''}
            <div class="muted" style="font-size:12px">Not on YouTube right now</div></div>
          <button class="btn small yt-mark" data-yt-mark="${esc(show)}:${n}:${done ? 0 : 1}">${done ? 'Mark unwatched' : 'Mark watched'}</button>
        </div>`);
  }
  openModal(`${header}<div class="show-episodes">
    <p class="muted yt-note"><span class="badge yt">▶ YouTube</span> Streams free on YouTube from ${esc(s.channel)}. ${s.blurb ? esc(s.blurb) : s.keepDays
      ? `A new episode appears here each week when it's uploaded; Toei takes each one down about ${Math.round(s.keepDays / 7)} weeks later (#1 and #2 stay).`
      : 'Toei uploads new episodes over time and may take older ones down; this list follows what\'s up right now.'}
    If they put episodes back up later, they come back here by themselves.</p>
    <h2>Season 1</h2><div class="episodes">${rows.join('') || '<p class="muted">No episodes on YouTube right now.</p>'}</div></div>`);
  if (s.tmdbId) addSeriesFilms(s.tmdbId, s.name);                   // (its movies & specials, below)
}

/* ---- the player --------------------------------------------------------
   YouTube's own controls are off (controls=0); these are Kamen Rider Hub's, styled like the
   server player. YouTube still shows its title/logo when paused and plays its ads:
   those are YouTube's and stay visible (an invisible layer catches the mouse over the
   video, leaving the bottom-right corner free for YouTube's "Skip ad" button and logo). */
let ytNow = null;   // { show, ep, eps, next, frame, t, d, loaded, playing, muted, vol, cc }
const ytOpen = () => !!ytNow;

async function ytPlay(show, n) {
  closeModal();
  if (playerOpen()) await closePlayer();
  if (ytNow) ytClose(false);
  const eps = await ytEpisodes(show).catch(() => []);
  const ep = eps.find(e => e.n === n);
  if (!ep) return toast("That episode isn't on YouTube right now");
  const st = ytEpState(show, n);
  const start = st.t && !st.done && st.t > 10 && (st.d - st.t) > 30 && state.prefs.resume !== false ? Math.max(0, st.t - 3) : 0;
  const s = YT_SHOWS[show];
  const next = eps.find(x => x.n === n + 1);
  const cc = state.prefs.subsMode !== 'off';
  const vol = state.prefs.rememberVolume !== false ? Math.round(state.prefs.volume ?? 100) : 100;
  const ov = document.createElement('div');
  ov.id = 'yt-overlay';
  ov.className = 'player ytp';
  ov.innerHTML = `
    <iframe allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" tabindex="-1"
      src="${esc(`${ytPlayerUrl()}?v=${ep.id}&start=${Math.floor(start)}&cc=${cc ? 1 : 0}&vol=${vol}`)}"></iframe>
    <div class="ytp-shield"></div>
    <div class="p-ui">
      <div class="p-top ytp-top"><button class="p-btn" data-yp="back" title="Back to Kamen Rider Hub (Esc)">${ICONS.back}</button></div>
      <div class="p-bottom">
        <div class="p-timeline">
          <div class="p-progress ytp-progress">
            <div class="p-rail"><div class="p-buffer"></div><div class="p-played"></div></div>
            <div class="p-knob"></div><div class="p-hover-time"></div>
          </div>
          <span class="p-remaining">${ytClock(ep.seconds)}</span>
        </div>
        <div class="p-controls">
          <div class="p-left">
            <button class="p-btn" data-yp="play" title="Play (Space)">${ICONS.play}</button>
            <button class="p-btn" data-yp="back10" title="Back ${state.prefs.skipSeconds || 10} seconds (←)">${ICONS.back10}</button>
            <button class="p-btn" data-yp="fwd10" title="Forward ${state.prefs.skipSeconds || 10} seconds (→)">${ICONS.fwd10}</button>
            <div class="p-volume">
              <button class="p-btn" data-yp="mute" title="Mute (M)">${ICONS.volume}</button>
              <input class="ytp-vol" type="range" min="0" max="100" step="2" value="${vol}" aria-label="Volume">
            </div>
          </div>
          <div class="p-title"><b>${esc(s.name)}</b><span>Episode ${n}</span></div>
          <div class="p-right">
            ${next ? `<button class="p-btn" data-yp="next" title="Episode ${next.n} (N)">${ICONS.next}</button>` : ''}
            <button class="p-btn ytp-cc${cc ? ' on' : ''}" data-yp="cc" title="Subtitles on/off (C)">${ICONS.subs}</button>
            ${isTV || isPhone ? '' : `<button class="p-btn" data-yp="fullscreen" title="Full screen (F)">${ICONS.fullscreen}</button>`}
          </div>
        </div>
      </div>
    </div>
    <div class="yt-msg hidden"></div>`;
  document.body.appendChild(ov);
  ytNow = { show, ep, eps, next, frame: ov.querySelector('iframe'), t: start, d: ep.seconds, loaded: 0, playing: false, muted: false, vol, cc };
  ytWireControls(ov);
  if (padNav()) { ov.tabIndex = -1; ov.focus({ preventScroll: true }); }
  else if (state.prefs.fullscreenPlayer) ov.requestFullscreen?.().catch(() => {});
  ytWake();
}
function ytCmd(mhCmd, extra = {}) { ytNow?.frame.contentWindow?.postMessage({ mhCmd, ...extra }, '*'); }
function ytClose(refresh = true) {
  if (!ytNow) return;
  const { show, ep, t, d } = ytNow;
  if (t) ytSaveProgress(show, ep, t, d, true);
  try { NATIVE?.setPlaying(false); } catch { /* older TvLauncher */ }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#yt-overlay')?.remove();
  ytNow = null;
  if (refresh && currentView === 'home') renderHome();          // refresh Continue Watching / Next Up
}

// Show the controls; hide them again after a few seconds while it's playing
let ytWakeTimer;
function ytWake() {
  const ov = $('#yt-overlay');
  if (!ov) return;
  ov.classList.remove('idle');
  clearTimeout(ytWakeTimer);
  ytWakeTimer = setTimeout(() => {
    const busy = ov.querySelector('.ytp-progress.dragging') || (padNav() && ov.contains(document.activeElement) && document.activeElement !== ov);
    if (ytNow?.playing && !busy) ov.classList.add('idle');
  }, (state.prefs.hideControlsAfter || 3) * 1000);
}
// "« 10" / "10 »" bubble when you double-tap to skip (phone)
function flashSkip(root, dir) {
  const el = document.createElement('div');
  el.className = 'skip-flash ' + (dir < 0 ? 'left' : 'right');
  el.textContent = dir < 0 ? `« ${state.prefs.skipSeconds || 10}` : `${state.prefs.skipSeconds || 10} »`;
  root.appendChild(el);
  setTimeout(() => el.remove(), 600);
}
const ytClock = s => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
function ytSkip(dir) {
  if (!ytNow) return;
  const by = dir * (state.prefs.skipSeconds || 10);
  ytNow.t = Math.min(Math.max(0, ytNow.t + by), ytNow.d || Infinity);
  ytCmd('seekTo', { t: ytNow.t });
  ytDraw();
  ytWake();
}
function ytSetVolume(v, muted) {
  if (!ytNow) return;
  ytNow.vol = Math.round(Math.min(100, Math.max(0, v)));
  ytNow.muted = muted ?? ytNow.vol === 0;
  ytCmd('volume', { v: ytNow.vol, muted: ytNow.muted });
  if (state.prefs.rememberVolume !== false && !ytNow.muted) { state.prefs.volume = ytNow.vol; saveStateSoon(); }
  ytDraw();
}
const YTP_ACTIONS = {
  back: () => ytClose(),
  play: () => { ytCmd(ytNow.playing ? 'pause' : 'play'); },
  back10: () => ytSkip(-1),
  fwd10: () => ytSkip(1),
  mute: () => ytSetVolume(ytNow.muted && !ytNow.vol ? 50 : ytNow.vol, !ytNow.muted),
  next: () => ytNow.next && ytPlay(ytNow.show, ytNow.next.n),
  cc: () => { ytNow.cc = !ytNow.cc; ytCmd('captions', { on: ytNow.cc }); ytDraw(); toast(`Subtitles ${ytNow.cc ? 'on' : 'off'}`); },
  fullscreen: () => {
    const ov = $('#yt-overlay');
    document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : ov.requestFullscreen?.().catch(() => {});
  },
};

// Redraw the controls from ytNow
function ytDraw() {
  const ov = $('#yt-overlay');
  if (!ov || !ytNow) return;
  const { t, d, loaded, playing, muted, vol, cc } = ytNow;
  const pct = d ? Math.min(100, (t / d) * 100) : 0;
  ov.querySelector('.p-played').style.width = pct + '%';
  ov.querySelector('.p-knob').style.left = pct + '%';
  ov.querySelector('.p-buffer').style.width = Math.min(100, (loaded || 0) * 100) + '%';
  ov.querySelector('.p-remaining').textContent = d ? ytClock(d - t) : '';
  const play = ov.querySelector('[data-yp="play"]');
  if (play.dataset.icon !== String(playing)) { play.innerHTML = playing ? ICONS.pause : ICONS.play; play.dataset.icon = String(playing); play.title = playing ? 'Pause (Space)' : 'Play (Space)'; }
  const mute = ov.querySelector('[data-yp="mute"]');
  const silent = muted || !vol;
  if (mute.dataset.icon !== String(silent)) { mute.innerHTML = silent ? ICONS.mute : ICONS.volume; mute.dataset.icon = String(silent); }
  const slider = ov.querySelector('.ytp-vol');
  if (document.activeElement !== slider) slider.value = muted ? 0 : vol;
  ov.querySelector('.ytp-cc').classList.toggle('on', cc);
  const fs = ov.querySelector('[data-yp="fullscreen"]');
  if (fs) fs.innerHTML = document.fullscreenElement ? ICONS.exitFullscreen : ICONS.fullscreen;
}

function ytWireControls(ov) {
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-yp]');
    if (b) { e.stopPropagation(); YTP_ACTIONS[b.dataset.yp]?.(); ytWake(); }
  });
  // The layer over the video: click = play/pause, double-click = full screen, moving = show controls
  const shield = ov.querySelector('.ytp-shield');
  let clickTimer;
  if (isPhone) {
    // Phone: taps on the picture are handled in phone.js (tap = controls, double-tap = skip)
  } else {
    shield.addEventListener('click', () => { clearTimeout(clickTimer); clickTimer = setTimeout(() => { YTP_ACTIONS.play(); ytWake(); }, 220); });
    shield.addEventListener('dblclick', () => { clearTimeout(clickTimer); if (!isTV) YTP_ACTIONS.fullscreen(); });
  }
  ov.addEventListener('mousemove', () => ytWake());
  ov.querySelector('.ytp-vol').addEventListener('input', e => ytSetVolume(+e.target.value, false));
  // Timeline: hover shows the time; click or drag to jump there
  const prog = ov.querySelector('.ytp-progress'), hover = ov.querySelector('.p-hover-time');
  const at = x => { const r = prog.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - r.left) / r.width)) * (ytNow?.d || 0); };
  prog.addEventListener('mousemove', e => {
    const r = prog.getBoundingClientRect();
    hover.style.left = Math.min(Math.max(e.clientX - r.left, 24), r.width - 24) + 'px';
    hover.textContent = ytClock(at(e.clientX));
  });
  prog.addEventListener('pointerdown', e => {
    if (!ytNow) return;
    prog.classList.add("dragging"); try { prog.setPointerCapture(e.pointerId); } catch { /* (no real pointer) */ }
    const move = ev => {
      ytNow.t = at(ev.clientX); ytDraw(); ytWake();
      const r = prog.getBoundingClientRect();                  // (shows the time under your finger)
      hover.style.left = Math.min(Math.max(ev.clientX - r.left, 24), r.width - 24) + 'px';
      hover.textContent = ytClock(ytNow.t);
    };
    const up = ev => {
      prog.classList.remove('dragging');
      prog.removeEventListener('pointermove', move); prog.removeEventListener('pointerup', up); prog.removeEventListener('pointercancel', up);
      if (ev.type === 'pointerup') ytNow.t = at(ev.clientX);   // (cancelled: keep the last spot the finger was)
      ytCmd('seekTo', { t: ytNow.t }); ytDraw(); ytWake();
    };
    move(e);
    prog.addEventListener('pointermove', move); prog.addEventListener('pointerup', up); prog.addEventListener('pointercancel', up);
  });
}
document.addEventListener('fullscreenchange', ytDraw);

window.addEventListener('message', e => {
  const m = e.data;
  if (!ytNow || !m || !m.mhYt || e.source !== ytNow.frame.contentWindow) return;   // only our player
  const ov = $('#yt-overlay');
  if (m.ev === 'time' || m.ev === 'state' || m.ev === 'ready') {
    const dragging = ov?.querySelector('.ytp-progress.dragging');
    if (m.t != null && !dragging) ytNow.t = m.t;
    if (m.d) ytNow.d = m.d;
    if (m.loaded != null) ytNow.loaded = m.loaded;
    if (m.vol != null && m.ev === 'ready') { ytNow.vol = m.vol; ytNow.muted = !!m.muted; }
    const playing = (m.s ?? -1) === 1;
    if (playing && !ytNow.started) { ytNow.started = true; ov?.classList.add('started'); }
    if (playing !== ytNow.playing) {
      ytNow.playing = playing;
      ov?.classList.toggle('playing', playing);
      try { NATIVE?.setPlaying(playing); } catch { /* older TvLauncher */ }
      ytWake();                                   // (paused: controls stay up)
    }
    if (ytNow.t) ytSaveProgress(ytNow.show, ytNow.ep, ytNow.t, ytNow.d, m.ev === 'state');
    ytDraw();
    if (m.ev === 'state' && m.s === 0) {                                      // finished
      ytSaveProgress(ytNow.show, ytNow.ep, ytNow.d || ytNow.t, ytNow.d, true);
      if (ytNow.next && state.prefs.autoplayNext !== false) ytPlay(ytNow.show, ytNow.next.n);
      else ytClose();
    }
  } else if (m.ev === 'error') {
    const msg = ov?.querySelector('.yt-msg');
    if (!msg) return;
    const url = ytWatchUrl(ytNow.ep.id);
    msg.classList.remove('hidden');
    msg.innerHTML = `<p>${[101, 150, 153].includes(m.code) ? "YouTube won't play this episode inside Kamen Rider Hub." : `YouTube couldn't play this episode (error ${esc(m.code)}).`}</p>
      <div class="actions"><button class="btn primary yt-open">Open in YouTube</button><button class="btn yt-back">Back</button></div>`;
    msg.querySelector('.yt-back').onclick = () => ytClose();
    msg.querySelector('.yt-open').onclick = () => {
      const svc = state.services.find(x => x.id === 'youtube');
      ytClose();
      if (NATIVE?.openService('youtube', url, '')) return;
      svc ? openService(svc, url) : bridge('open_url', { url });
    };
    if (padNav()) msg.querySelector('.yt-open').focus({ preventScroll: true });
  }
});

// Esc in the laptop app (mediahub.py calls this, since YouTube's frame can keep the keyboard)
window.ytEscape = (force = false) => {
  const fs = document.fullscreenElement;
  if (ytNow && (force || !fs || fs.id === 'yt-overlay')) ytClose();
};

// Keys while the YouTube player is up (before tv.js sees them)
//   Laptop: Space/K play-pause, ← → skip, ↑ ↓ volume, M mute, C subtitles, F full screen, N next, Esc close
//   TV: OK play-pause, ◀ ▶ skip, ▼ shows the buttons (then ◀ ▶ move between them, OK presses), Back closes
window.addEventListener('keydown', e => {
  if (!ytNow) return;
  const ov = $('#yt-overlay');
  const inMsg = !ov.querySelector('.yt-msg').classList.contains('hidden');
  const k = e.key;
  if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return ytClose(); }
  if (inMsg) return;
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); ytWake(); };
  if (/^Media/.test(k)) {
    stop();
    if (k === 'MediaPlayPause') YTP_ACTIONS.play();
    else if (k === 'MediaPlay') ytCmd('play');
    else if (k === 'MediaPause') ytCmd('pause');
    else if (k === 'MediaFastForward' || k === 'MediaTrackNext') ytSkip(1);
    else if (k === 'MediaRewind' || k === 'MediaTrackPrevious') ytSkip(-1);
    return;
  }
  if (padNav()) {
    const buttons = [...ov.querySelectorAll('.p-ui [data-yp]')].filter(b => b.offsetParent);
    const cur = buttons.indexOf(document.activeElement);
    if (cur >= 0) {                                         // moving between the buttons
      if (k === 'ArrowLeft' || k === 'ArrowRight') { stop(); buttons[(cur + (k === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length].focus(); return; }
      if (k === 'Enter') { stop(); YTP_ACTIONS[document.activeElement.dataset.yp]?.(); return; }
      if (k === 'ArrowUp') { stop(); ov.focus({ preventScroll: true }); return; }
      if (k === 'ArrowDown') { stop(); return; }
      return;
    }
    if (k === 'Enter' || k === ' ') { stop(); YTP_ACTIONS.play(); return; }
    if (k === 'ArrowLeft') { stop(); ytSkip(-1); return; }
    if (k === 'ArrowRight') { stop(); ytSkip(1); return; }
    if (k === 'ArrowDown') { stop(); (ov.querySelector('[data-yp="play"]'))?.focus({ preventScroll: true }); return; }
    if (k === 'ArrowUp') { stop(); YTP_ACTIONS.cc(); return; }
    return;
  }
  if (e.target.closest?.('input, textarea, select') && k !== ' ') return;
  if (k === ' ' || k === 'k' || k === 'K') { stop(); YTP_ACTIONS.play(); }
  else if (k === 'ArrowLeft') { stop(); ytSkip(-1); }
  else if (k === 'ArrowRight') { stop(); ytSkip(1); }
  else if (k === 'ArrowUp') { stop(); ytSetVolume(ytNow.vol + 10, false); }
  else if (k === 'ArrowDown') { stop(); ytSetVolume(ytNow.vol - 10, false); }
  else if (k === 'm' || k === 'M') { stop(); YTP_ACTIONS.mute(); }
  else if (k === 'c' || k === 'C') { stop(); YTP_ACTIONS.cc(); }
  else if (k === 'f' || k === 'F') { stop(); YTP_ACTIONS.fullscreen(); }
  else if ((k === 'n' || k === 'N') && ytNow.next) { stop(); YTP_ACTIONS.next(); }
}, true);

// Clicks: show cards, episodes, Continue Watching / Next Up cards
document.addEventListener('click', e => {
  if (e.target.closest('[data-hide]')) return;            // ✕ on a card: app.js removes it
  const mark = e.target.closest('[data-yt-mark]');
  if (mark) {
    e.preventDefault(); e.stopImmediatePropagation();
    const [show, n, on] = mark.dataset.ytMark.split(':');
    ytSetWatched(show, +n, on === '1');
    const scroll = $('#modal .modal-card')?.scrollTop;
    return openYtShow(show).then(() => { const c = $('#modal .modal-card'); if (c && scroll != null) c.scrollTop = scroll;
      if (padNav()) document.querySelector(`[data-yt-mark^="${show}:${n}:"]`)?.focus({ preventScroll: true }); });
  }
  const showEl = e.target.closest('[data-yt-show]');
  const playEl = e.target.closest('[data-yt-play]');
  if (!showEl && !playEl) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (showEl) return openYtShow(showEl.dataset.ytShow);
  const [show, n] = playEl.dataset.ytPlay.split(':');
  ytPlay(show, +n);
}, true);

// TV Back button: close the YouTube player first (tv.js defines mhBack)
if (window.mhBack) {
  const back = window.mhBack;
  window.mhBack = () => {
    if (!ytNow) return back();
    ytClose(); return true;
  };
}

// Test mode (MEDIAHUB_TEST_YT=myth:11, see mediahub.py)
{
  const t = new URLSearchParams(location.search).get('ytPlay');
  if (t) setTimeout(() => {
    const [show, n] = t.split(':');
    ytPlay(show, +n);
    setTimeout(() => console.info('test: youtube', ytNow ? `playing=${ytNow.playing} t=${Math.round(ytNow.t)} d=${Math.round(ytNow.d)}` : 'closed',
      'error box:', !$('#yt-overlay .yt-msg')?.classList.contains('hidden'), 'events:', (ytNow?.events || []).join(' ')), 14000);
  }, 2500);
}
