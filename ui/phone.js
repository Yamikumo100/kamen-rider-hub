'use strict';
/* =========================================================================
   Phone mode (the Kamen Rider Hub Android app, or a phone browser on the TV server's address).
   - Phone layout (style.css, body.phone): tab bar at the bottom, rows you swipe sideways,
     full-screen show pages.
   - Player: tap shows/hides the controls, double-tap the left/right side skips back/forward.
   - Android Back button: closes the player / details, then goes Home, then leaves the app.
   Does nothing on the laptop or the TV.
   ========================================================================= */
(() => {
  if (!isPhone) return;
  document.body.classList.add('phone');

  let vp = document.querySelector('meta[name=viewport]');
  if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.appendChild(vp); }
  vp.content = 'width=device-width, initial-scale=1, viewport-fit=cover';

  // Which page is showing (CSS uses it)
  const showOriginal = show;
  show = name => { document.body.dataset.page = name; showOriginal(name); $('#view').scrollTo(0, 0); };
  document.body.dataset.page = currentView;

  // ---- both players: tap = controls on/off (straight away), double-tap a side = skip.
  // Reacts when the finger lifts (pointerup) rather than waiting for Android's "click",
  // and swallows that click afterwards so nothing happens twice.
  let lastTap = 0, wasIdle = false, handledAt = 0;
  const CONTROLS = '.p-center button, .p-bottom, .p-top, .p-panel, [data-p], [data-yp], [data-sub], [data-audio], [data-speed], .yt-msg';
  function tapTarget(e) {
    const yt = document.getElementById('yt-overlay');
    if (yt && e.target.closest('#yt-overlay') && !e.target.closest(CONTROLS)) return { el: yt, kind: 'yt' };
    if (playerOpen() && e.target.closest('#player') && !e.target.closest(CONTROLS)) return { el: $('#player'), kind: 'server' };
    return null;
  }
  function onTap(e) {
    const t = tapTarget(e);
    if (!t) return false;
    if (t.kind === 'server' && panelOpen()) { closePanels(); return true; }
    const wake = t.kind === 'yt' ? ytWake : wakeUi;
    const playingNow = t.kind === 'yt' ? !!ytNow?.playing : !video.paused;
    const now = Date.now(), dir = e.clientX < innerWidth / 2 ? -1 : 1;
    if (now - lastTap < 300) {                                   // double-tap: undo the first tap's toggle, skip
      lastTap = 0;
      if (t.kind === 'yt') { ytSkip(dir); flashSkip(t.el, dir); } else skip(dir);
      if (wasIdle) t.el.classList.add('idle'); else wake();
      return true;
    }
    lastTap = now;
    wasIdle = t.el.classList.contains('idle');
    if (wasIdle || !playingNow) wake(); else t.el.classList.add('idle');
    return true;
  }
  document.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse') return;
    if (onTap(e)) { handledAt = Date.now(); e.stopPropagation(); }
  }, true);
  document.addEventListener('click', e => {
    if (!tapTarget(e)) return;
    e.stopPropagation(); e.preventDefault();
    if (Date.now() - handledAt < 700) return;                    // already handled on pointerup
    onTap(e);                                                    // (a mouse, or no pointer events)
  }, true);

  // ---- big play/pause and skip buttons in the middle (Netflix-style), for both players
  const centre = kind => {
    const c = document.createElement('div');
    c.className = 'p-center';
    c.innerHTML = `<button data-pc="back" aria-label="Back ${state.prefs.skipSeconds || 10} seconds">${ICONS.back10}</button>
      <button data-pc="play" class="pc-play" aria-label="Play or pause">${ICONS.pause}</button>
      <button data-pc="fwd" aria-label="Forward ${state.prefs.skipSeconds || 10} seconds">${ICONS.fwd10}</button>`;
    c.addEventListener('click', e => {
      const b = e.target.closest('[data-pc]');
      if (!b) return;
      e.stopPropagation();
      const yt = kind === 'yt';
      if (b.dataset.pc === 'play') yt ? YTP_ACTIONS.play() : togglePlay();
      else (yt ? ytSkip : skip)(b.dataset.pc === 'back' ? -1 : 1);
      yt ? ytWake() : wakeUi();
    });
    return c;
  };
  $('#player .p-ui').appendChild(centre('server'));
  new MutationObserver(() => {
    const ui = document.querySelector('#yt-overlay .p-ui');
    if (ui && !ui.querySelector('.p-center')) ui.appendChild(centre('yt'));
  }).observe(document.body, { childList: true });
  // keep the middle play/pause icon in step with the player
  setInterval(() => {
    const yt = document.getElementById('yt-overlay');
    const b = yt ? yt.querySelector('.pc-play') : playerOpen() ? $('#player .pc-play') : null;
    if (!b) return;
    const playingNow = yt ? !!ytNow?.playing : !video.paused;
    if (b.dataset.on !== String(playingNow)) { b.innerHTML = playingNow ? ICONS.pause : ICONS.play; b.dataset.on = String(playingNow); }
  }, 250);

  // ---- a player is open (server or YouTube): hide the phone's status and navigation bars
  let full = false;
  const checkFull = () => {
    const on = playerOpen() || !!document.getElementById('yt-overlay');
    if (on === full) return;
    full = on;
    try { window.MediaHubPhone?.setFullscreen(on); } catch { /* phone browser: nothing to do */ }
  };
  new MutationObserver(checkFull).observe(document.body, { childList: true, attributes: true, subtree: false, attributeFilter: ['class'] });
  new MutationObserver(checkFull).observe($('#player'), { attributes: true, attributeFilter: ['class'] });

  // ---- Back button (the Android app calls this; returns true if Kamen Rider Hub handled it)
  window.mhBack = () => {
    if (playerOpen()) {
      if (document.querySelector('.p-panel:not(.hidden)')) { closePanels(); return true; }
      closePlayer(); return true;
    }
    if (!$('#modal').classList.contains('hidden')) { closeModal(); return true; }
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT') { a.blur(); return true; }
    if (currentView !== 'home') { show('home'); return true; }
    return false;                                              // on Home: leave the app
  };
})();
