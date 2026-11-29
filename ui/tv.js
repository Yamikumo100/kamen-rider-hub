'use strict';
/* =========================================================================
   TV mode (Kamen Rider Hub inside TvLauncher on the Google TV).
   - D-pad moves a highlight between things on screen; OK selects.
   - Back closes the player / details / goes Home; on Home it leaves Kamen Rider Hub.
   - In the player: OK = play/pause, ◀ ▶ = skip, ▲ = audio & subtitles,
     ▼ = show the controls (then ◀ ▶ move between them).
   The same moving-the-highlight works with a game controller on every device
   (gamepad.js turns it on with body.pad); on the laptop / phone without a
   controller none of this does anything.
   ========================================================================= */
(() => {
  if (isTV) {
    document.body.classList.add('tv');
    // Lay the page out at 1280 px wide and let the TV scale it up (readable from the sofa)
    let vp = document.querySelector('meta[name=viewport]');
    if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.appendChild(vp); }
    vp.content = 'width=1280, user-scalable=no';
  }

  // Everything you can move to with the remote
  const MOVABLE = 'button:not([disabled]), a[href], input, select, .card, .episode, .tile, .provider.mine, .p-panel li, nav button';
  const makeFocusable = root => root.querySelectorAll('.card, .episode, .provider.mine, .p-panel li').forEach(el => {
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
  });
  // Text boxes stay "closed" (read-only, so no on-screen keyboard) until you press OK on them
  const TEXT = /^(text|search|password|email|url|number|tel)$/;
  const isTextBox = el => !!el && ((el.tagName === 'INPUT' && TEXT.test(el.type || 'text')) || el.tagName === 'TEXTAREA');
  const guardTextBoxes = root => isTV && root.querySelectorAll('input, textarea').forEach(el => {
    if (isTextBox(el) && !el.dataset.editing) el.readOnly = true;
  });
  function startTyping(el) {
    el.dataset.editing = '1';
    el.readOnly = false;
    el.dataset.refocus = '1';                                // (don't treat this blur as "leaving the box")
    el.blur(); el.focus();                                   // re-focus as editable, then ask for the keyboard
    delete el.dataset.refocus;
    try { window.MediaHubTV?.showKeyboard(); } catch { /* older TvLauncher */ }
    const end = el.value.length; try { el.setSelectionRange(end, end); } catch { /* not a text field */ }
  }
  function stopTyping(el) {
    if (!isTV || !isTextBox(el) || el.dataset.refocus) return;    // (the laptop's text boxes are always open)
    delete el.dataset.editing;
    el.readOnly = true;
    try { window.MediaHubTV?.hideKeyboard(); } catch { /* older TvLauncher */ }
  }
  document.addEventListener('focusout', e => stopTyping(e.target), true);
  $('#search-form').addEventListener('submit', () => { if (!padNav()) return; const s = $('#search'); stopTyping(s); s.blur(); setTimeout(() => move('down'), 300); });

  // (only look at what was just added: the player changes its clock many times a second)
  new MutationObserver(list => {
    for (const m of list) for (const r of m.addedNodes) {
      if (r.nodeType !== 1 || !r.isConnected) continue;
      if (r.matches('.card, .episode, .provider.mine, .p-panel li') && !r.hasAttribute('tabindex')) r.tabIndex = 0;
      makeFocusable(r); guardTextBoxes(r);
      if (isTV && isTextBox(r) && !r.dataset.editing) r.readOnly = true;
    }
  }).observe(document.body, { childList: true, subtree: true });
  makeFocusable(document);
  guardTextBoxes(document);

  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  // Where can the highlight go right now? (only inside whatever is on top)
  function scope() {
    if (playerOpen()) {
      const panel = document.querySelector('.p-panel:not(.hidden)');
      return panel || document.querySelector('#player .p-ui');
    }
    if (!$('#modal').classList.contains('hidden')) return $('#modal');
    return document.body;
  }
  // (worked out once per button press: measuring everything on the page twice made held buttons stutter)
  let cand = null;
  function candidates() {
    if (cand) return cand;
    // (the hover-only ↺ / ✕ buttons on cards are skipped; on the TV they're reached with the Menu key)
    cand = [...scope().querySelectorAll(MOVABLE)].filter(el => !el.closest('.hidden, .card-actions, [hidden]') && visible(el));
    queueMicrotask(() => { cand = null; });
    return cand;
  }

  function move(dir) {
    const all = candidates();
    if (!all.length) return false;
    const cur = document.activeElement;
    if (!cur || !all.includes(cur)) { focusEl(all[0]); return true; }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const dx = bx - ax, dy = by - ay;
      let main, side;
      if (dir === 'left') { if (b.right > a.left + 4) continue; main = -dx; side = Math.abs(dy); }
      if (dir === 'right') { if (b.left < a.right - 4) continue; main = dx; side = Math.abs(dy); }
      if (dir === 'up') { if (b.bottom > a.top + 4) continue; main = -dy; side = Math.abs(dx); }
      if (dir === 'down') { if (b.top < a.bottom - 4) continue; main = dy; side = Math.abs(dx); }
      const score = main + side * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    // Into the menu from the page: land on the page you're on, not whichever menu item is level with you
    if (best && best.closest('nav') && !cur.closest('nav'))
      best = document.querySelector(`nav button[data-view="${currentView}"]`) || best;
    if (best) { focusEl(best); return true; }
    return false;
  }
  // Scroll the page (not the row) so `target` sits in the middle; one smooth scroll at a time
  // Holding a direction down: jump straight there (smooth scrolls that keep restarting look jerky)
  let lastMoveAt = 0, how = 'smooth';
  function scrollPageTo(target) {
    const v = $('#view');
    const r = target.getBoundingClientRect(), vr = v.getBoundingClientRect();
    const top = v.scrollTop + (r.top - vr.top) - Math.max(20, (v.clientHeight - r.height) / 2);
    v.scrollTo({ top: Math.min(Math.max(0, top), v.scrollHeight - v.clientHeight), behavior: how });
  }
  function focusEl(el) {
    const t = performance.now();
    how = t - lastMoveAt < 200 ? 'auto' : 'smooth';
    lastMoveAt = t;
    el.focus({ preventScroll: true });
    notePlace(el);
    const v = $('#view');
    const inPage = !!el.closest('#view') && $('#modal').classList.contains('hidden');
    // Is this the last thing on the page you can highlight? Then show the very bottom.
    const elTop = el.getBoundingClientRect().top;
    const isLast = inPage && !candidates().some(c => c !== el && c.closest('#view')
      && c.getBoundingClientRect().top > elTop + 24);          // anything on a lower line?
    const row = el.closest('.row');
    if (row) {
      // Sideways: keep a little of the previous card visible, like Netflix
      const r = el.getBoundingClientRect(), rr = row.getBoundingClientRect();
      if (r.left < rr.left + 40 || r.right > rr.right - 40) row.scrollBy({ left: r.left - rr.left - 60, behavior: how });
    }
    // (smooth-scrolling past the end makes Chromium not scroll at all, so aim exactly at the bottom)
    if (isLast) v.scrollTo({ top: v.scrollHeight - v.clientHeight, behavior: how });
    else if (row) scrollPageTo(el);                               // up/down in a grid: keep the card centred
    else if (el.closest('.tv-hero')) v.scrollTo({ top: 0, behavior: how });
    else if (el.closest('#view')) scrollPageTo(el);
    else el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (playerOpen()) wakeUi();
  }


  const DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

  document.addEventListener('keydown', e => {
    if (!padNav()) return;                                   // laptop / phone without a controller: normal keys
    const dir = DIRS[e.key];
    const active = document.activeElement;
    const typing = isTextBox(active) && !active.readOnly;

    // ---- player
    if (playerOpen()) {
      const inControls = active && active.closest('#player .p-ui, #player .p-panel');
      const panelOpenNow = !!document.querySelector('.p-panel:not(.hidden)');
      if (e.key === 'Enter' && !inControls) { e.preventDefault(); e.stopImmediatePropagation(); togglePlay(); wakeUi(); return; }
      if (dir && !inControls && !panelOpenNow) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (dir === 'left') skip(-1);
        else if (dir === 'right') skip(1);
        else if (dir === 'up') { renderSubsPanel(); togglePanel('#p-subs-panel'); setTimeout(() => move('down'), 50); }
        else { wakeUi(); focusEl(btn('play')); }
        return;
      }
      if (dir) { e.preventDefault(); e.stopImmediatePropagation(); move(dir); return; }
      if (/^Media/.test(e.key)) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.key === 'MediaPlayPause') togglePlay();
        else if (e.key === 'MediaPlay') { if (video.paused) togglePlay(); }
        else if (e.key === 'MediaPause') { if (!video.paused) togglePlay(); }
        else if (e.key === 'MediaFastForward' || e.key === 'MediaTrackNext') skip(1);
        else if (e.key === 'MediaRewind' || e.key === 'MediaTrackPrevious') skip(-1);
        return;
      }
      return;
    }

    // ---- everywhere else
    if (dir) {
      if ((typing || active?.type === 'range') && (dir === 'left' || dir === 'right')) return; // cursor in a box / volume slider
      if (typing) stopTyping(active);
      e.preventDefault();
      if (!move(dir) && (dir === 'down' || dir === 'up') && $('#modal').classList.contains('hidden')) {
        // Nothing further to highlight: scroll the page so the rest (text, notes) can be read
        const v = $('#view');
        const to = v.scrollTop + (dir === 'down' ? 1 : -1) * v.clientHeight * 0.6;
        v.scrollTo({ top: Math.min(Math.max(0, to), v.scrollHeight - v.clientHeight), behavior: 'smooth' });
      }
      return;
    }
    // Menu / ☰ key on a Continue Watching or Recently Watched card: show its ↺ / ✕ buttons
    if ((e.key === 'ContextMenu' || e.key === 'Menu') && active?.querySelector('.card-actions')) {
      e.preventDefault();
      const b = active.querySelector('.card-actions button');
      if (b) { b.style.opacity = 1; active.querySelector('.card-actions').style.opacity = 1; b.focus(); }
      return;
    }
    if (e.key === 'Enter' && isTextBox(active) && active.readOnly) { e.preventDefault(); startTyping(active); return; }
    if (e.key === 'Enter' && active?.type === 'checkbox') { e.preventDefault(); active.click(); return; }
    if (e.key === 'Enter' && active && !/^(BUTTON|A|INPUT|SELECT)$/.test(active.tagName)) {
      e.preventDefault();
      active.click();
    }
  }, true);

  // ---- For gamepad.js
  window.mhMove = move;
  window.mhFocus = focusEl;
  window.mhSearch = () => { const s = $('#search'); s.focus({ preventScroll: true }); if (isTV) startTyping(s); else s.select(); };

  // Back button / controller B (returns true if Kamen Rider Hub handled it)
  window.mhBack = () => {
    if (playerOpen()) {
      if (document.querySelector('.p-panel:not(.hidden)')) { closePanels(); return true; }
      closePlayer(); return true;
    }
    if (!$('#modal').classList.contains('hidden')) { closeModal(); return true; }
    const a = document.activeElement;
    if (isTextBox(a) && !a.readOnly && isTV) { stopTyping(a); return true; }   // first Back: stop typing
    if (a === $('#search')) { $('#search').blur(); focusMenu(); return true; }
    if (!document.activeElement?.closest('nav')) { focusMenu(); return true; }   // first: up to the menu
    if (currentView !== 'home') { show('home'); focusMenu(); return true; }
    return false;                                            // on Home, in the menu: leave Kamen Rider Hub
  };

  function focusMenu() {
    const b = document.querySelector(`nav button[data-view="${currentView}"]`) || document.querySelector('nav button');
    b?.focus({ preventScroll: true });
    $('#view').scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.focusMenu = focusMenu;

  if (!isTV) return;                                         // the rest is the TV's own layout

  // ---- Which page is showing (CSS uses it), and the feature panel on Home
  const showOriginal = show;
  show = name => { document.body.dataset.page = name; showOriginal(name); };
  document.body.dataset.page = currentView;

  const renderHomeOriginal = renderHome;
  let heroHtml = '';                                       // (shown straight away next time, then updated)
  renderHome = async function () {
    await renderHomeOriginal();
    if (!hasJf()) return;
    if (heroHtml && !$('#tv-hero')) putHero(heroHtml);
    buildHero().catch(e => console.warn('hero', e.message));
  };
  function putHero(html) {
    const old = $('#tv-hero');
    const had = !!old && old.contains(document.activeElement);
    const t = document.createElement('template'); t.innerHTML = html;
    if (old) old.replaceWith(t.content.firstElementChild); else view.prepend(t.content.firstElementChild);
    if (had || focusLost()) refocusPage();                 // (back where you were, e.g. on "All episodes")
    const a = document.activeElement;
    if (had && !$('#tv-hero').contains(a)) $('.tv-hero-play').focus({ preventScroll: true });
    else if (focusLost() || (!old && a.closest('#view') && !lastPlace)) $('.tv-hero-play').focus({ preventScroll: true });
  }

  // Big panel at the top of Home: what to watch next, with its picture and a Play button
  async function buildHero() {
    const userId = await jfUserId();
    const pick = (await jfResume().catch(() => []))[0] || (await jfNextUpVisible().catch(() => []))[0];
    if (currentView !== 'home') return;
    if (!pick) { heroHtml = ''; $('#tv-hero')?.remove(); return; }
    const it = (await jf('/Items', { userId, ids: pick.Id, Fields: 'Overview' }).catch(() => ({}))).Items?.[0] || pick;
    if (currentView !== 'home' || !$('#home-title')) return;
    const isEp = it.Type === 'Episode';
    const pct = Math.min(100, it.UserData?.PlayedPercentage || 0);
    const minsLeft = pct && it.RunTimeTicks ? Math.max(1, Math.round((it.RunTimeTicks - (it.UserData?.PlaybackPositionTicks || 0)) / 6e8)) : 0;
    const name = isEp ? `${it.SeriesName} — ${it.Name}` : it.Name;
    const bg = `${jfBase()}/Items/${it.SeriesId || it.Id}/Images/Backdrop?maxWidth=1600&quality=85`;
    const html = `<section id="tv-hero" class="tv-hero">
      <div class="tv-hero-bg" style="background-image:url('${esc(bg)}')"></div>
      <div class="tv-hero-text">
        <div class="tv-hero-kicker">${pct ? 'Continue watching' : 'Up next'}</div>
        <h1>${esc(isEp ? it.SeriesName : it.Name)}</h1>
        <div class="tv-hero-sub">${isEp ? `${isSpecial(it) ? 'Special' : `Season ${it.ParentIndexNumber} · Episode ${it.IndexNumber}`} · “${esc(it.Name)}”` : esc(it.ProductionYear || '')}${minsLeft ? ` · ${minsLeft} min left` : ''}</div>
        ${it.Overview ? `<p>${esc(it.Overview.length > 230 ? it.Overview.slice(0, 227) + '…' : it.Overview)}</p>` : ''}
        ${pct ? `<div class="tv-hero-bar"><i style="width:${pct.toFixed(1)}%"></i></div>` : ''}
        <div class="actions">
          <button class="btn primary tv-hero-play" data-jf="${esc(it.Id)}" data-jftype="${esc(it.Type)}" data-jfname="${esc(name)}">▶ ${pct ? 'Resume' : 'Play'}</button>
          ${isEp && it.SeriesId ? `<button class="btn" data-jf="${esc(it.SeriesId)}" data-jftype="Series" data-jfname="${esc(it.SeriesName)}">All episodes</button>` : ''}
        </div>
      </div>
    </section>`;
    if (html === heroHtml && $('#tv-hero')) return;          // (nothing changed: leave it alone)
    heroHtml = html;
    putHero(html);
  }


  // Start with something highlighted: the Play button on Home's feature panel, else the first thing on the page
  setTimeout(() => {
    const a = document.activeElement;
    if (a && a !== document.body) return;
    const target = $('.tv-hero-play') || document.querySelector('#view .card, #view .btn');
    target ? target.focus({ preventScroll: true }) : move('down');
  }, 1500);
})();
