/* ============================================================
   Схема метро — interactions
   - mobile drawer
   - site search overlay (uses window.METRO_SEARCH)
   - image lightbox with zoom, pan, pinch and prev/next
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var base = root.dataset.base || '';

  /* On narrow screens place the city directory after the page-specific content.
     On desktop restore the original left-hand sidebar position. */
  (function placeMobileCityDirectory() {
    var layout = document.querySelector('.page-layout');
    var sidebar = layout && layout.querySelector(':scope > .sidebar');
    var content = layout && layout.querySelector(':scope > .content-col');
    if (!layout || !sidebar || !content) return;
    var originalParent = layout;
    var originalNext = content;
    var mobile = window.matchMedia('(max-width: 980px)');
    function place() {
      if (mobile.matches) {
        var target = document.querySelector('.home-hero') ||
          document.querySelector('.timeline-section');
        if (target && target.parentNode) {
          target.parentNode.insertBefore(sidebar, target.nextSibling);
        } else {
          content.appendChild(sidebar);
        }
      } else if (sidebar.parentNode !== originalParent || sidebar.nextElementSibling !== originalNext) {
        originalParent.insertBefore(sidebar, originalNext);
      }
    }
    place();
    if (mobile.addEventListener) mobile.addEventListener('change', place);
    else mobile.addListener(place);
  })();

  function $(id) { return document.getElementById(id); }
  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function isEditable(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }
  function trapFocus(container, e) {
    if (e.key !== 'Tab' || !container) return;
    var sel = 'a[href], button:not([disabled]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    var nodes = Array.prototype.slice.call(container.querySelectorAll(sel)).filter(function (el) {
      return el.getClientRects().length > 0;
    });
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ----------------------------------------------------------
     Mobile drawer
     ---------------------------------------------------------- */
  var menuToggle = $('menu-toggle');
  var mobileDrawer = $('mobile-drawer');

  function openDrawer() {
    if (!mobileDrawer) return;
    mobileDrawer.hidden = false;
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Закрыть меню');
    }
  }
  function closeDrawer() {
    if (!mobileDrawer || mobileDrawer.hidden) return;
    mobileDrawer.hidden = true;
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Открыть меню');
    }
  }
  function drawerOpen() { return mobileDrawer && !mobileDrawer.hidden; }

  on(menuToggle, 'click', function () {
    if (drawerOpen()) closeDrawer(); else openDrawer();
  });
  on(mobileDrawer, 'click', function (e) {
    if (e.target.closest('a')) closeDrawer();
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 1120) closeDrawer();
  });

  /* ----------------------------------------------------------
     Site search
     ---------------------------------------------------------- */
  var searchOverlay = $('search-overlay');
  var searchInput = $('search-input');
  var searchResults = $('search-results');
  var searchHints = $('search-hints');
  var searchClose = $('search-close');
  var searchOpenBtn = $('search-open');
  var hintsDefault = searchHints ? searchHints.textContent : 'Начните вводить название города, схемы или раздела.';
  var searchData = [];
  var searchFocusBefore = null;
  var searchActive = -1;

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .toLocaleLowerCase('ru')
      .replace(/ё/g, 'е')
      .replace(/[\u2013\u2014-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  (function buildSearchData() {
    var raw = window.METRO_SEARCH;
    if (!raw || !raw.length) return;
    searchData = raw.map(function (it) {
      var t = it.t || '';
      var c = it.c || '';
      var d = it.d || '';
      var nt = normalizeText(t);
      var nc = normalizeText(c);
      var nd = normalizeText(d);
      return { t: t, u: it.u || 'index.html', c: c, d: d, _nt: nt, _nc: nc, _nd: nd, _hay: nt + ' ' + nc + ' ' + nd };
    });
  })();

  function searchOpen() { return searchOverlay && !searchOverlay.hidden; }
  function searchSetActive(i, scroll) {
    if (!searchResults) return;
    var items = searchResults.querySelectorAll('.search-item');
    if (!items.length) {
      searchActive = -1;
      if (searchInput) searchInput.removeAttribute('aria-activedescendant');
      return;
    }
    searchActive = ((i % items.length) + items.length) % items.length;
    for (var k = 0; k < items.length; k++) {
      var active = k === searchActive;
      items[k].classList.toggle('is-active', active);
      items[k].setAttribute('aria-selected', active ? 'true' : 'false');
    }
    var el = items[searchActive];
    if (searchInput) searchInput.setAttribute('aria-activedescendant', el.id || '');
    if (scroll) {
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderSearchResults(query) {
    if (!searchResults) return;
    searchResults.textContent = '';
    searchActive = -1;
    if (searchInput) searchInput.removeAttribute('aria-activedescendant');
    var q = normalizeText(query);
    if (!q) {
      if (searchHints) searchHints.textContent = hintsDefault;
      return;
    }
    if (!searchData.length) {
      if (searchHints) searchHints.textContent = 'Поисковый индекс ещё не загружен. Попробуйте обновить страницу.';
      return;
    }
    var tokens = q.split(' ').filter(Boolean);
    var scored = [];
    for (var i = 0; i < searchData.length; i++) {
      var it = searchData[i];
      var ok = true;
      for (var j = 0; j < tokens.length; j++) {
        if (it._hay.indexOf(tokens[j]) === -1) { ok = false; break; }
      }
      if (!ok) continue;
      var score = 0;
      if (it._nt === q) score += 200;
      else if (it._nt.indexOf(q) === 0) score += 120;
      else if (it._nt.indexOf(q) !== -1) score += 80;
      for (var k = 0; k < tokens.length; k++) {
        var tok = tokens[k];
        if (it._nt.indexOf(tok) === 0) score += 30;
        else if (it._nt.indexOf(tok) !== -1) score += 20;
        if (it._nc.indexOf(tok) !== -1) score += 8;
        if (it._nd.indexOf(tok) !== -1) score += 3;
      }
      if (it._nt === q) score += 50;
      scored.push({ it: it, score: score, len: it._nt.length });
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.len - b.len || a.it.t.localeCompare(b.it.t, 'ru');
    });
    var limit = 60;
    var top = scored.slice(0, limit);
    if (searchHints) {
      if (!scored.length) {
        searchHints.textContent = 'Ничего не найдено. Попробуйте другое слово, город или год.';
      } else if (scored.length > limit) {
        searchHints.textContent = 'Найдено: ' + scored.length + ' (показаны первые ' + limit + ')';
      } else {
        searchHints.textContent = 'Найдено: ' + scored.length;
      }
    }
    if (!top.length) return;
    var frag = document.createDocumentFragment();
    top.forEach(function (row, idx) {
      var it = row.it;
      var a = document.createElement('a');
      a.className = 'search-item';
      a.id = 'search-opt-' + idx;
      a.href = base + it.u;
      a.setAttribute('role', 'option');
      a.setAttribute('aria-selected', 'false');

      var head = document.createElement('span');
      head.className = 'search-item-head';
      var title = document.createElement('span');
      title.className = 'search-item-title';
      title.textContent = it.t;
      var meta = document.createElement('span');
      meta.className = 'search-item-meta';
      meta.textContent = it.c || 'Страница';
      head.appendChild(title);
      head.appendChild(meta);

      a.appendChild(head);
      if (it.d) {
        var desc = document.createElement('span');
        desc.className = 'search-item-desc';
        desc.textContent = it.d;
        a.appendChild(desc);
      }
      a.addEventListener('mouseenter', function () { searchSetActive(idx, false); });
      frag.appendChild(a);
    });
    searchResults.appendChild(frag);
    searchSetActive(0, false);
  }

  function openSearch() {
    if (!searchOverlay) return;
    if (!lightboxHidden()) closeLightbox();
    closeDrawer();
    searchFocusBefore = document.activeElement;
    searchOverlay.hidden = false;
    root.classList.add('overlay-open');
    if (searchInput) {
      searchInput.setAttribute('aria-controls', 'search-results');
      renderSearchResults(searchInput.value || '');
      searchInput.focus();
      if (searchInput.value) searchInput.select();
    }
  }
  function closeSearch() {
    if (!searchOverlay || searchOverlay.hidden) return;
    searchOverlay.hidden = true;
    root.classList.remove('overlay-open');
    var target = searchFocusBefore;
    searchFocusBefore = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) target.focus();
  }

  on(searchOpenBtn, 'click', openSearch);
  on(searchClose, 'click', closeSearch);
  on(searchOverlay, 'click', function (e) {
    if (e.target === searchOverlay) closeSearch();
  });
  on(searchInput, 'input', function () {
    renderSearchResults(searchInput.value || '');
  });
  on(searchInput, 'keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!searchResults) return;
      var count = searchResults.querySelectorAll('.search-item').length;
      if (!count) return;
      if (e.key === 'ArrowDown') searchSetActive(searchActive < 0 ? 0 : searchActive + 1, true);
      else searchSetActive(searchActive < 0 ? count - 1 : searchActive - 1, true);
    } else if (e.key === 'Enter') {
      if (!searchResults) return;
      var items = searchResults.querySelectorAll('.search-item');
      if (!items.length) return;
      e.preventDefault();
      var idx = searchActive >= 0 ? searchActive : 0;
      var link = items[idx];
      if (link) link.click();
    }
  });

  /* ----------------------------------------------------------
     Lightbox
     ---------------------------------------------------------- */
  var lightbox = $('lightbox');
  var lbStage = $('lb-stage');
  var lbImg = $('lb-img');
  var lbCounter = $('lb-counter');
  var lbCaption = $('lb-caption');
  var lbPrev = $('lb-prev');
  var lbNext = $('lb-next');
  var lbClose = $('lb-close');
  var lbZoomIn = $('lb-zoom-in');
  var lbZoomOut = $('lb-zoom-out');
  var lbZoomReset = $('lb-zoom-reset');

  var MAX_ZOOM = 6;
  var MIN_ZOOM = 1;
  var lbItems = [];
  var lbIndex = 0;
  var lbFocusBefore = null;
  var scale = 1;
  var tx = 0;
  var ty = 0;
  var pointers = new Map();
  var dragStart = null;
  var pinchStart = null;

  function lightboxHidden() { return !lightbox || lightbox.hidden; }

  function lbApplyTransform() {
    if (!lbImg) return;
    lbImg.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + scale + ')';
    if (lbStage) lbStage.classList.toggle('zoomed', scale > 1);
    if (lbZoomReset) lbZoomReset.textContent = Math.round(scale * 100) + '%';
  }
  function lbResetZoom() {
    scale = 1;
    tx = 0;
    ty = 0;
    lbApplyTransform();
  }
  function lbSetZoom(targetScale, anchorX, anchorY) {
    var next = Math.round(clamp(targetScale, MIN_ZOOM, MAX_ZOOM) * 1000) / 1000;
    if (next <= MIN_ZOOM + 0.001) {
      lbResetZoom();
      return;
    }
    if (next === scale) return;
    var ax = anchorX || 0;
    var ay = anchorY || 0;
    var ratio = next / scale;
    tx = ax - (ax - tx) * ratio;
    ty = ay - (ay - ty) * ratio;
    scale = next;
    lbApplyTransform();
  }
  function lbZoomBy(factor, anchorX, anchorY) {
    lbSetZoom(scale * factor, anchorX, anchorY);
  }
  function lbStagePoint(clientX, clientY) {
    var rect = lbStage.getBoundingClientRect();
    return {
      x: clientX - (rect.left + rect.width / 2),
      y: clientY - (rect.top + rect.height / 2)
    };
  }
  function lbSetCaption(extra) {
    if (!lbCaption) return;
    var item = lbItems[lbIndex];
    if (!item) { lbCaption.textContent = ''; return; }
    var parts = [];
    if (item.title) parts.push(item.title);
    if (item.caption && item.caption !== item.title && !(item.title && item.title.indexOf(item.caption) !== -1)) parts.push(item.caption);
    if (extra) parts.push(extra);
    lbCaption.textContent = parts.join(' — ');
  }
  function lbShow(index) {
    if (!lbItems.length) return;
    lbIndex = ((index % lbItems.length) + lbItems.length) % lbItems.length;
    var item = lbItems[lbIndex];
    lbResetZoom();
    lbSetCaption('');
    if (lbImg) {
      lbImg.alt = item.title || item.caption || '';
      lbImg.onload = function () { lbSetCaption(''); };
      lbImg.onerror = function () { lbSetCaption('изображение недоступно'); };
      lbImg.src = item.full;
    }
    if (lbCounter) {
      lbCounter.textContent = lbItems.length > 1 ? (lbIndex + 1) + ' / ' + lbItems.length : '';
    }
    if (lbPrev) lbPrev.disabled = lbItems.length <= 1;
    if (lbNext) lbNext.disabled = lbItems.length <= 1;
    if (lbImg) lbImg.style.transform = '';
  }
  function collectLightboxItems(trigger) {
    var all = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox]'));
    var start = all.indexOf(trigger);
    if (start < 0) return null;
    var items = all.map(function (el) {
      var data = el.dataset || {};
      var img = el.querySelector('img');
      return {
        full: data.full || el.getAttribute('href') || (img ? img.getAttribute('src') : ''),
        title: data.title || (img ? (img.getAttribute('alt') || '') : ''),
        caption: data.caption || data.title || ''
      };
    });
    return { items: items, index: start };
  }
  function openLightbox(trigger) {
    if (!lightbox || !lbStage || !lbImg) return;
    var collected = collectLightboxItems(trigger);
    if (!collected || !collected.items.length) return;
    closeSearch();
    closeDrawer();
    lbItems = collected.items;
    lbFocusBefore = trigger;
    lightbox.hidden = false;
    root.classList.add('lb-open');
    lbShow(collected.index);
    if (lbClose) lbClose.focus();
  }
  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    root.classList.remove('lb-open');
    pointers.clear();
    dragStart = null;
    pinchStart = null;
    if (lbStage) lbStage.classList.remove('dragging');
    if (lbImg) lbImg.removeAttribute('src');
    var target = lbFocusBefore;
    lbFocusBefore = null;
    if (target && typeof target.focus === 'function' && document.contains(target)) target.focus();
  }

  on(lbClose, 'click', closeLightbox);
  on(lbPrev, 'click', function () { lbShow(lbIndex - 1); });
  on(lbNext, 'click', function () { lbShow(lbIndex + 1); });
  on(lbZoomIn, 'click', function () { lbZoomBy(1.5, 0, 0); });
  on(lbZoomOut, 'click', function () { lbZoomBy(1 / 1.5, 0, 0); });
  on(lbZoomReset, 'click', lbResetZoom);
  on(lightbox, 'click', function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-lb-close')) closeLightbox();
  });

  on(lbStage, 'dblclick', function (e) {
    e.preventDefault();
    if (scale > 1) {
      lbResetZoom();
    } else {
      var c = lbStagePoint(e.clientX, e.clientY);
      lbSetZoom(2.5, c.x, c.y);
    }
  });
  on(lbStage, 'wheel', function (e) {
    e.preventDefault();
    var dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    var factor = Math.exp(-dy * 0.0015);
    var c = lbStagePoint(e.clientX, e.clientY);
    lbZoomBy(factor, c.x, c.y);
  }, { passive: false });

  function lbEndPointer(e, cancelled) {
    if (!lbStage || !pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try { lbStage.releasePointerCapture(e.pointerId); } catch (err) {}
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) {
      var ds = dragStart;
      dragStart = null;
      lbStage.classList.remove('dragging');
      if (ds && !cancelled && ds.pointerType === 'touch' && scale <= 1 && lbItems.length > 1) {
        var dx = e.clientX - ds.x;
        var dy = e.clientY - ds.y;
        var dt = Date.now() - ds.t;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3 && dt < 800) {
          if (dx < 0) lbShow(lbIndex + 1); else lbShow(lbIndex - 1);
        }
      }
    } else if (pointers.size === 1) {
      var remaining = null;
      pointers.forEach(function (p) { remaining = p; });
      if (remaining) {
        dragStart = {
          x: remaining.x, y: remaining.y, tx: tx, ty: ty,
          moved: false, t: Date.now(), pointerType: 'touch'
        };
        if (scale > 1) lbStage.classList.add('dragging');
      }
    }
  }

  on(lbStage, 'pointerdown', function (e) {
    if (!lbStage) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { lbStage.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      pinchStart = null;
      dragStart = {
        x: e.clientX, y: e.clientY, tx: tx, ty: ty,
        moved: false, t: Date.now(), pointerType: e.pointerType
      };
      if (scale > 1) lbStage.classList.add('dragging');
    } else if (pointers.size === 2) {
      var pts = [];
      pointers.forEach(function (p) { pts.push(p); });
      var midX = (pts[0].x + pts[1].x) / 2;
      var midY = (pts[0].y + pts[1].y) / 2;
      var c = lbStagePoint(midX, midY);
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchStart = { dist: dist, scale: scale, tx: tx, ty: ty, cx: c.x, cy: c.y };
      dragStart = null;
      lbStage.classList.remove('dragging');
    }
  });
  on(lbStage, 'pointermove', function (e) {
    if (!lbStage || !pointers.has(e.pointerId)) return;
    var p = pointers.get(e.pointerId);
    p.x = e.clientX;
    p.y = e.clientY;
    if (pinchStart && pointers.size >= 2) {
      var pts = [];
      pointers.forEach(function (ptr) { pts.push(ptr); });
      var midX = (pts[0].x + pts[1].x) / 2;
      var midY = (pts[0].y + pts[1].y) / 2;
      var c1 = lbStagePoint(midX, midY);
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      var next = clamp(pinchStart.scale * (dist / pinchStart.dist), MIN_ZOOM, MAX_ZOOM);
      if (next <= MIN_ZOOM + 0.001) {
        scale = 1;
        tx = 0;
        ty = 0;
      } else {
        var ratio = next / pinchStart.scale;
        tx = c1.x - (pinchStart.cx - pinchStart.tx) * ratio;
        ty = c1.y - (pinchStart.cy - pinchStart.ty) * ratio;
        scale = next;
      }
      lbApplyTransform();
      return;
    }
    if (dragStart && pointers.size === 1) {
      var dx = e.clientX - dragStart.x;
      var dy = e.clientY - dragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) dragStart.moved = true;
      if (scale > 1) {
        tx = dragStart.tx + dx;
        ty = dragStart.ty + dy;
        lbApplyTransform();
      }
    }
  });
  on(lbStage, 'pointerup', function (e) { lbEndPointer(e, false); });
  on(lbStage, 'pointercancel', function (e) { lbEndPointer(e, true); });

  /* ----------------------------------------------------------
     Global click & keyboard
     ---------------------------------------------------------- */
  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var trigger = target.closest('[data-lightbox]');
    if (trigger) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openLightbox(trigger);
      return;
    }

    var openSearchLink = target.closest('[data-open-search]');
    if (openSearchLink) {
      e.preventDefault();
      openSearch();
      return;
    }

    if (drawerOpen() && !target.closest('#mobile-drawer') && !target.closest('#menu-toggle')) {
      closeDrawer();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (!lightboxHidden()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key === 'Tab') {
        trapFocus(lightbox, e);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (lbItems.length > 1) {
          e.preventDefault();
          lbShow(lbIndex + (e.key === 'ArrowRight' ? 1 : -1));
        } else if (scale > 1) {
          e.preventDefault();
          tx += e.key === 'ArrowLeft' ? 40 : -40;
          lbApplyTransform();
        }
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (lbItems.length <= 1 && scale > 1) {
          e.preventDefault();
          ty += e.key === 'ArrowUp' ? 40 : -40;
          lbApplyTransform();
        }
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        lbZoomBy(1.5, 0, 0);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        lbZoomBy(1 / 1.5, 0, 0);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        lbResetZoom();
        return;
      }
      return;
    }

    if (searchOpen()) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
        return;
      }
      if (e.key === 'Tab') {
        trapFocus(searchOverlay, e);
        return;
      }
      return;
    }

    if (e.key === 'Escape' && drawerOpen()) {
      e.preventDefault();
      closeDrawer();
      if (menuToggle) menuToggle.focus();
      return;
    }

    if (!isEditable(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
      e.preventDefault();
      openSearch();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
  });
})();
