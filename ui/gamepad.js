'use strict';
/* =========================================================================
   Game controllers (Xbox, PlayStation, Switch Pro, 8BitDo…) on every version.

   Laptop / Windows: read here with the browser's Gamepad API.
   Phone / TV: the Android app reads the controller and calls mhPad('a') etc.
   (Android WebViews don't pass controllers to the page.)

   The first button press switches to controller mode (body.pad): a highlight
   you move like on the TV (tv.js). Moving the mouse switches back.

     D-pad / left stick   move the highlight        A          select / play-pause
     B / View (Back)      back                      X          a card's ↺ / ✕ buttons
     Y                    search                    Menu/Start menu (player: play-pause)
     LB / RB              previous / next page      LT / RT    scroll (player: skip back / ahead)
     right stick          scroll
   ========================================================================= */
(() => {
  const PAGES = () => [...document.querySelectorAll('nav button[data-view]')].filter(b => b.offsetParent);
  const pad = () => document.body.classList.contains('pad');
  const playing = () => (typeof playerOpen === 'function' && playerOpen()) || (typeof ytNow !== 'undefined' && !!ytNow);

  // Returns true when this press only showed the highlight (nothing was highlighted yet)
  function padOn() {
    document.body.classList.add('pad');
    const a = document.activeElement;
    if (a && a !== document.body) return false;
    if (playing()) return false;
    const first = !$('#modal').classList.contains('hidden') ? $('#modal').querySelector('button, .episode, [tabindex]')
      : document.querySelector('#view .tv-hero-play, #view .card, #view .btn') || document.querySelector(`nav button[data-view="${currentView}"]`);
    if (!first) return false;
    window.mhFocus ? window.mhFocus(first) : first.focus();
    return true;
  }
  // Mouse moved (really moved, not just the page scrolling under it): back to mouse mode
  let mx = null, my = null;
  window.addEventListener('mousemove', e => {
    if (mx !== null && Math.abs(e.screenX - mx) + Math.abs(e.screenY - my) > 6 && !isTV) document.body.classList.remove('pad');
    mx = e.screenX; my = e.screenY;
  }, { passive: true });

  // Pretend a key was pressed (tv.js, player.js and youtube.js handle it); true if something used it
  function key(k) {
    const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e.defaultPrevented;
  }
  function scroll(dir, amount = 0.6) {
    const box = !$('#modal').classList.contains('hidden') ? $('#modal .modal-card') : $('#view');
    box?.scrollBy({ top: dir * box.clientHeight * amount, behavior: 'smooth' });
  }
  function page(step) {
    const pages = PAGES();
    if (!pages.length) return;
    let i = pages.findIndex(b => b.dataset.view === currentView);
    i = (i + step + pages.length) % pages.length;
    pages[i].click();
    pages[i].focus({ preventScroll: true });
  }

  const ACTIONS = {
    up: () => key('ArrowUp'), down: () => key('ArrowDown'), left: () => key('ArrowLeft'), right: () => key('ArrowRight'),
    a: () => {
      const el = document.activeElement;
      if (key('Enter')) return;
      if (!el || el === document.body) return;
      if (el.tagName === 'SELECT') {                       // (a list box can't open from a controller: step through it)
        el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      el.click();
    },
    b: () => {
      if (window.mhBack?.()) return;
      key('Escape');
    },
    x: () => key('ContextMenu'),
    y: () => { if (!playing()) window.mhSearch?.(); },
    start: () => {
      if (playing()) { key(typeof ytNow !== 'undefined' && ytNow ? ' ' : 'MediaPlayPause'); return; }
      window.focusMenu?.();
    },
    lb: () => { if (!playing()) page(-1); },
    rb: () => { if (!playing()) page(1); },
    lt: () => playing() ? key('MediaRewind') : scroll(-1),
    rt: () => playing() ? key('MediaFastForward') : scroll(1),
    scrollUp: () => scroll(-1, 0.25), scrollDown: () => scroll(1, 0.25),
  };
  ACTIONS.select = ACTIONS.b;

  // The Android apps call this (and it's handy for testing): mhPad('a'), mhPad('down')…
  window.mhPad = name => {
    if (padOn() && !['b', 'select', 'y', 'lb', 'rb'].includes(name)) return true;
    try { ACTIONS[name]?.(); } catch (e) { console.warn('controller', name, e.message); }
    return true;
  };

  // ---- Gamepad API (laptop and Windows)
  if (window.MediaHubTV || window.MediaHubPhone || !navigator.getGamepads) return;

  // Standard layout (what browsers report for Xbox / PlayStation / most controllers)
  const BUTTONS = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'select', 9: 'start',
                    12: 'up', 13: 'down', 14: 'left', 15: 'right' };
  const REPEATS = new Set(['up', 'down', 'left', 'right', 'lt', 'rt', 'scrollUp', 'scrollDown']);
  const FIRST_REPEAT = 380, REPEAT = 130, DEAD = 0.55;
  const held = new Map();                                 // what's held -> when it fires next
  let running = false;

  function pressed(gp) {
    const now = new Set();
    gp.buttons.forEach((b, i) => { if (BUTTONS[i] && (b.pressed || b.value > 0.6)) now.add(BUTTONS[i]); });
    const [lx = 0, ly = 0, , ry = 0] = gp.axes;
    if (lx < -DEAD) now.add('left'); else if (lx > DEAD) now.add('right');
    if (ly < -DEAD) now.add('up'); else if (ly > DEAD) now.add('down');
    if (ry < -DEAD) now.add('scrollUp'); else if (ry > DEAD) now.add('scrollDown');
    return now;
  }

  function poll() {
    const pads = [...(navigator.getGamepads?.() || [])].filter(Boolean);
    if (!pads.length) { running = false; held.clear(); return; }
    if (document.hasFocus()) {
      const now = new Set();
      pads.forEach(gp => pressed(gp).forEach(n => now.add(n)));
      const t = performance.now();
      for (const n of now) {
        if (!held.has(n)) { held.set(n, t + FIRST_REPEAT); window.mhPad(n); }
        else if (REPEATS.has(n) && t >= held.get(n)) { held.set(n, t + REPEAT); window.mhPad(n); }
      }
      for (const n of [...held.keys()]) if (!now.has(n)) held.delete(n);
    }
    requestAnimationFrame(poll);
  }
  function start() { if (!running) { running = true; requestAnimationFrame(poll); } }
  window.addEventListener('gamepadconnected', start);
  // (some browsers only report a controller after its first press, others already know it)
  if ([...(navigator.getGamepads() || [])].some(Boolean)) start();
})();
