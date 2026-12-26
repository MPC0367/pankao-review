/* Sahapankao review site: small enhancements on top of pages that already work without script.
   Three independent pieces with their own state: the hero (pinned layers + header), the dish
   wheel, Today's suggestion and the contact page. The opening is decided in the head and ended by CSS. */
(function () {
  'use strict';
  var doc = document;
  var root = doc.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var store = (function () { try { return window.sessionStorage; } catch (e) { return null; } })();

  function $(sel, el) { return (el || doc).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function fill(s, vars) { return s.replace(/\{(\w+)\}/g, function (m, k) { return k in vars ? vars[k] : m; }); }
  function readJson(el) { try { return JSON.parse(el.textContent); } catch (e) { return null; } }
  function say(region, text) {
    if (!region) return;
    region.textContent = '';
    window.setTimeout(function () { region.textContent = text; }, 60);
  }

  // ── The opening: tidy its attribute as soon as the panel has gone (the head script bounds it too) ──
  var intro = $('.opening');
  if (intro) intro.addEventListener('animationend', function (e) {
    if (e.target === intro) root.removeAttribute('data-intro');
  });

  // ── Today's suggestion ─────────────────────────────────────────────
  // The pieces drift as Monograno's "volantis" does (its own timings, from monograno.archive.basili.co):
  // each piece rises, falls and settles on a loop of its own, turning a little each way. Since 10 Dec 2026
  // (owner: "make the movement animation a lot more subtle") it travels a third as far, turns a third as much
  // and runs at half speed.
  // On a computer they rest until the pointer (or keyboard focus) reaches the card, then ease up to speed
  // over a second and back down over a second and a half when it leaves; on a touch screen they always
  // drift while the card is on screen. Under reduced motion nothing moves.
  var SINE_OUT = 'cubic-bezier(0.61, 1, 0.88, 1)', SINE_IN_OUT = 'cubic-bezier(0.37, 0, 0.63, 1)', SINE_IN = 'cubic-bezier(0.12, 0, 0.39, 0)';
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  function drift(el, a, d1, d2, d3, delay, first) {
    var total = d1 + d2 + d3, s = 0.5;
    var y = function (v, r) { return 'translate3d(0,' + v + '%,0) rotate(' + r + 'deg)'; };
    return el.animate([
      { transform: y(0, 0), easing: SINE_OUT },
      { transform: y(first * a, first * 0.3), offset: d1 / total, easing: SINE_IN_OUT },
      { transform: y(-first * a, -first * 0.3), offset: (d1 + d2) / total, easing: SINE_IN },
      { transform: y(0, 0) }
    ], { duration: total * 1000 / s, delay: delay * 1000 / s, iterations: Infinity });
  }
  function volantis(stage) {
    var anims = [];
    // Under reduced motion (or with no Web Animations) every call is a no-op, seek/pause/resume included: the touch
    // path calls seek() before anything moves (it threw on phones with reduced motion, 11 Dec 2026).
    var nop = function () {};
    var api = { play: nop, stop: nop, setRate: nop, kill: nop, seek: nop, pause: nop, resume: nop };
    if (reduce.matches || !stage || !stage.animate) return api;
    var R = 1.35;   // was 4: the owner found the drift "way too drastic" (10 Dec 2026)
    var main = $('.fly__piece--main', stage), top = $('.fly__piece--top', stage), bottom = $('.fly__piece--bottom', stage);
    if (main) anims.push(drift(main, 1.2 * R, 1, 2, 1, 0, -1));
    if (top) anims.push(drift(top, R / 2, 2, 4, 2, 0.4, 1));
    if (bottom) anims.push(drift(bottom, R / 3, 0.7, 1.8, 0.8, 0.2, -1));
    api.setRate = function (r) { anims.forEach(function (x) { x.playbackRate = r; }); };
    api.seek = function () { anims.forEach(function (x) { x.currentTime = Math.random() * 10000; }); };
    api.pause = function () { anims.forEach(function (x) { x.pause(); }); };
    api.resume = function () { anims.forEach(function (x) { x.play(); }); };
    api.kill = function () { anims.forEach(function (x) { x.cancel(); }); anims = []; };
    return api;
  }
  // The speed eases between rest and full (Monograno tweens its timeline's timeScale the same way).
  function speedTween(v) {
    var speed = 0, from = 0, to = 0, t0 = 0, dur = 0, raf = 0;
    function step(now) {
      var k = dur ? Math.min(1, (now - t0) / dur) : 1;
      speed = from + (to - from) * Math.sin(k * Math.PI / 2); // eases out, as Monograno's tween does
      v.setRate(speed);
      if (k < 1) raf = window.requestAnimationFrame(step); else raf = 0;
    }
    return function (target, ms) {
      if (raf) window.cancelAnimationFrame(raf);
      from = speed; to = target; dur = ms; t0 = performance.now();
      raf = window.requestAnimationFrame(step);
    };
  }

  function initSuggest(section) {
    $$('.fly', section).forEach(function (card) {
      var v = volantis($('.fly__stage', card));
      if (!v.setRate) return;
      if (finePointer.matches) {
        v.setRate(0);
        var ease = speedTween(v);
        var on = function () { ease(1, 1000); };
        var off = function () { if (!card.matches(':hover') && !card.contains(doc.activeElement)) ease(0, 1500); };
        card.addEventListener('pointerenter', on);
        card.addEventListener('pointerleave', off);
        card.addEventListener('focusin', on);
        card.addEventListener('focusout', function () { window.setTimeout(off, 0); });
      } else {
        v.seek();
        if ('IntersectionObserver' in window) {
          new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) v.resume(); else v.pause(); }); }).observe(card);
        }
      }
    });
    initSheets(section);
  }

  // The panel each card opens: a modal dialog that grows out of its card and returns into it (a sheet
  // that rises from the bottom edge on a phone). It can be closed mid-way: every animation starts from
  // where the panel is on screen. Escape, the close button and a press outside close it; focus goes
  // back to the card. Without dialog support the card stays a link to the noodle's page.
  var phone = window.matchMedia('(max-width: 47.99rem)');
  function initSheets(section) {
    $$('[data-sheet-open]', section).forEach(function (link) {
      var dlg = doc.getElementById(link.getAttribute('data-sheet-open'));
      if (!dlg || typeof dlg.showModal !== 'function' || !dlg.animate) return;
      var card = link.closest('.fly') || link;
      var anim = null, v = null;
      function from() {
        if (reduce.matches) return { transform: 'none', opacity: 0 };
        if (phone.matches) return { transform: 'translate3d(0,100%,0)', opacity: 1 };
        var a = card.getBoundingClientRect(), b = dlg.getBoundingClientRect();
        var s = Math.max(0.2, Math.min(1, a.width / b.width));
        var dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
        return { transform: 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')', opacity: 0 };
      }
      function now() {
        var cs = getComputedStyle(dlg);
        return { transform: cs.transform === 'none' ? 'none' : cs.transform, opacity: cs.opacity };
      }
      function backdrop(a, b, ms) {
        try { dlg.animate({ opacity: [a, b] }, { duration: ms, easing: 'linear', fill: 'forwards', pseudoElement: '::backdrop' }); } catch (e) {}
      }
      function open() {
        if (dlg.open) return;
        root.classList.add('sheet-open');
        dlg.showModal();
        dlg.scrollTop = 0;
        if (!v) v = volantis($('.sheet__stage', dlg));
        if (v.seek) { v.seek(); v.resume(); }
        var start = from(), ms = reduce.matches ? 160 : phone.matches ? 460 : 520;
        anim = dlg.animate([start, { transform: 'none', opacity: 1 }], { duration: ms, easing: phone.matches ? 'cubic-bezier(0.32, 0.72, 0, 1)' : 'cubic-bezier(0.2, 0, 0, 1)' });
        backdrop(0, 1, ms * 0.7);
      }
      function close() {
        if (!dlg.open || dlg.dataset.closing) return;
        dlg.dataset.closing = '1';
        var start = now();
        if (anim) anim.cancel();
        var end = from(), ms = reduce.matches ? 140 : phone.matches ? 340 : 380;
        anim = dlg.animate([start, end], { duration: ms, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: 'forwards' });
        backdrop(1, 0, ms);
        anim.onfinish = function () {
          delete dlg.dataset.closing;
          dlg.close();
          anim.cancel(); anim = null;
          if (v && v.pause) v.pause();
          root.classList.remove('sheet-open');
          link.focus({ preventScroll: true });
        };
      }
      link.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        open();
      });
      dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
      dlg.addEventListener('click', function (e) {
        if (e.target !== dlg) return;
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      });
      $$('[data-sheet-close]', dlg).forEach(function (b) { b.addEventListener('click', close); });
    });
  }

  // ── Tab visibility pauses the moving background and the mist ──────────────────────
  function syncHidden() { root.setAttribute('data-hidden', doc.hidden ? 'true' : 'false'); }
  doc.addEventListener('visibilitychange', syncHidden);
  syncHidden();

  // ── Language switch keeps the fragment (a dish, a pairing) ──────────
  $$('a[data-keep-hash]').forEach(function (a) {
    a.addEventListener('click', function () {
      // The other language's page is the same route, so the enquiry topic (?topic=) travels too.
      if (location.search && a.href.indexOf('?') < 0) a.href = a.href.split('#')[0] + location.search + (a.href.indexOf('#') < 0 ? '' : '#' + a.href.split('#')[1]);
      if (location.hash && a.href.indexOf('#') < 0) a.href = a.href + location.hash;
    });
  });

  // ── The language swipe (site.css: html[data-swap]; after Little Lobster's curtain) ──────────
  // Owner, 10 Dec 2026: the switch to Thai took too long and should swipe, like the studio's other sites. The other
  // language's page is fetched ahead (on hover, focus or touch, and a while after load), so it is ready by the
  // time the panel is up; the reader's place (which part of the page, how far into it) goes along and the page
  // opens there, under the panel, which then carries on up and away.
  (function () {
    var KEY = 'pk:swap', AT = 'pk:swap-at', bar = $('.header');
    function put(k, v) { try { sessionStorage.setItem(k, v); return true; } catch (e) { return false; } }
    function take(k) { try { var v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v; } catch (e) { return null; } }
    function headH() { return bar ? bar.offsetHeight : 0; }
    function spot() {
      var main = $('main'), y = headH();
      if (!main || window.scrollY < 2) return '';
      for (var i = 0; i < main.children.length; i++) {
        var r = main.children[i].getBoundingClientRect();
        if (r.bottom > y) return i + ':' + ((y - r.top) / Math.max(1, r.height)).toFixed(5);
      }
      return '';
    }
    function goTo(at) {
      var p = at.split(':'), main = $('main'), el = main && main.children[+p[0]];
      if (!el) return;
      var r = el.getBoundingClientRect();
      window.scrollTo(0, Math.max(0, r.top + window.scrollY + (+p[1]) * r.height - headH()));
    }
    var warmed = {};
    function warm(href) {
      href = href.split('#')[0];
      if (warmed[href] || !window.fetch) return;
      warmed[href] = 1;
      fetch(href, { credentials: 'same-origin' }).catch(function () { warmed[href] = 0; });
    }
    // Since 11 Dec 2026 the languages sit in a drop-down (three of them), so the other pages are fetched as the
    // pill is reached, not one of them after load.
    var links = $$('.lang a[hreflang]'), pill = $('.lang__button');
    if (pill) ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) {
      pill.addEventListener(ev, function () { links.forEach(function (a) { warm(a.href); }); }, { passive: true });
    });
    links.forEach(function (a) {
      ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { a.addEventListener(ev, function () { warm(a.href); }, { passive: true }); });
      // After the fragment-keeping handler above, so the address is final.
      a.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce.matches) return;
        if (root.hasAttribute('data-swap') || !put(KEY, String(Date.now()))) return;
        var at = location.hash ? '' : spot();
        if (at) put(AT, at);
        e.preventDefault();
        var href = a.href, gone = false;
        root.setAttribute('data-swap', 'in');
        setTimeout(function () { if (!gone) { gone = true; location.href = href; } }, 520);
        // Never leave anyone behind the panel, should the page not come.
        setTimeout(function () { if (doc.visibilityState === 'visible') { root.removeAttribute('data-swap'); take(KEY); take(AT); } }, 6000);
      });
    });
    // Back to a page kept whole by the browser: it was left with the panel up.
    window.addEventListener('pageshow', function (e) { if (e.persisted && root.getAttribute('data-swap') === 'in') root.removeAttribute('data-swap'); });

    if (root.getAttribute('data-swap') !== 'cover') return;
    var at = location.hash ? '' : take(AT), lifted = false;
    if (at) goTo(at);
    function lift() {
      if (lifted) return;
      lifted = true;
      if (at) goTo(at);   // again, now the type is in
      // Past 1.4 s the CSS has begun lifting it on its own; let that finish.
      if (performance.now() > 1400) { setTimeout(function () { root.removeAttribute('data-swap'); }, 1000); return; }
      root.setAttribute('data-swap', 'out');
      setTimeout(function () { root.removeAttribute('data-swap'); }, 650);
    }
    function whenType() { (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(function () { window.requestAnimationFrame(lift); }); }
    var pics = $$('img[fetchpriority="high"]').filter(function (i) { return !i.complete; }), left = pics.length;
    pics.forEach(function (i) { var done = function () { if (--left <= 0) whenType(); }; i.addEventListener('load', done); i.addEventListener('error', done); });
    if (!left) whenType();
    setTimeout(lift, 900);
  })();

  // ── The moving background: a little drift with the scroll (one custom property, transforms only) ──
  var ambient = $('[data-ambient]');
  if (ambient && !reduce.matches) {
    var queued = false;
    var place = function () {
      queued = false;
      var max = Math.max(1, doc.documentElement.scrollHeight - window.innerHeight);
      ambient.style.setProperty('--p', Math.min(1, window.scrollY / max).toFixed(4));
    };
    window.addEventListener('scroll', function () { if (!queued) { queued = true; window.requestAnimationFrame(place); } }, { passive: true });
    place();
  }

  // ── The phone menu and the language list: Escape and an outside press close them; one open at a time ──
  var drops = $$('details.menu, details.lang');
  drops.forEach(function (menu) {
    menu.addEventListener('toggle', function () {
      if (menu.open) drops.forEach(function (d) { if (d !== menu) d.open = false; });
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); }
    });
    doc.addEventListener('pointerdown', function (e) {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
    // Tabbing past the last link closes it too.
    menu.addEventListener('focusout', function (e) {
      if (menu.open && e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
    });
  });

  // ── Hero: pinned layers that travel with the scroll; the header clears over the scene ──
  var hero = $('[data-hero]');
  if (hero) initHero(hero);
  var statementEl = $('[data-statement]');
  if (statementEl && !reduce.matches && 'IntersectionObserver' in window) initStatement(statementEl);
  var suggestEl = $(".suggest");
  if (suggestEl) initSuggest(suggestEl);
  var processEl = $('[data-process]');
  if (processEl) initProcess(processEl);

  // ── Small motions (owner, 10 Dec 2026: "micro animations that are awwwards.com standard") ──────────────
  // Rolling words on menus and buttons, a label that follows the pointer over the floating noodles, and
  // headings and words that settle as their section arrives. Never under reduced motion; the hovers only
  // with a fine pointer. Links marked as the current page keep their plain underline.
  var finePtr = window.matchMedia('(hover: hover) and (pointer: fine)');
  function roll(el) {
    if (el.children.length || el.hasAttribute('aria-current') || el.classList.contains('is-section')) return;
    var t = el.textContent.trim(); if (!t) return;
    var o = doc.createElement('span'), i = doc.createElement('span');
    o.className = 'roll'; i.className = 'roll__t'; i.textContent = t;
    el.textContent = ''; o.appendChild(i); el.appendChild(o);
  }
  if (!reduce.matches && finePtr.matches) $$('.nav__list a, .footer__list a, .btn, .lang a.lang__item').forEach(roll);

  // The label over Today's suggestion: it eases after the pointer and grows from a dot.
  var flies = $$('.fly');
  if (flies.length && !reduce.matches && finePtr.matches) {
    var pill = doc.createElement('span'), px = 0, py = 0, tx = 0, ty = 0, praf = 0, over = null;
    pill.className = 'pill'; pill.setAttribute('aria-hidden', 'true');
    pill.textContent = root.lang === 'th' ? 'ดูข้อมูลเส้น' : /^zh/.test(root.lang) ? '查看这款米粉' : 'View the noodle';
    doc.body.appendChild(pill);
    var follow = function () {
      px += (tx - px) * 0.2; py += (ty - py) * 0.2;
      pill.style.transform = 'translate3d(' + (px + 16).toFixed(1) + 'px,' + (py - 14).toFixed(1) + 'px,0)';
      praf = (over || Math.abs(tx - px) + Math.abs(ty - py) > 0.5) ? window.requestAnimationFrame(follow) : 0;
    };
    flies.forEach(function (card) {
      card.classList.add('has-pill');
      card.addEventListener('pointerenter', function (e) { over = card; tx = px = e.clientX; ty = py = e.clientY; pill.classList.add('is-on'); if (!praf) praf = window.requestAnimationFrame(follow); });
      card.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; if (!praf) praf = window.requestAnimationFrame(follow); });
      card.addEventListener('pointerleave', function () { over = null; pill.classList.remove('is-on'); });
    });
    window.addEventListener('scroll', function () { if (over) { over = null; pill.classList.remove('is-on'); } }, { passive: true });
  }

  // Arrival: headings rise out of a line, then the words and cards below them settle, one after another.
  if (!reduce.matches && 'IntersectionObserver' in window) {
    var rvSel = 'main .section .eyebrow, main .section .h2, main .section .lede, main .section .actions, main .page__head > *, main .card, main .fly, main .about__text > section, main .contact > *, .intro > *, main .brand__shot';
    var rvIo = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); rvIo.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    var fold = window.innerHeight * 0.92;
    $$(rvSel).forEach(function (el) {
      if (el.closest('.hero, .statement, [data-process], .sheet, .wheel')) return;
      if (el.getBoundingClientRect().top < fold) return;
      var sib = 0, p = el.previousElementSibling;
      while (p && sib < 6) { if (p.classList.contains('rv')) sib++; p = p.previousElementSibling; }
      el.classList.add('rv');
      if (sib) el.style.transitionDelay = el.style.animationDelay = (sib * 0.07).toFixed(2) + 's';
      rvIo.observe(el);
    });
  }

  // ── Process: the rail follows the reader and fills as the steps go by; each step arrives once ──
  function initProcess(box) {
    var rail = $('.process__rail', box), list = $('.process__list', box);
    var steps = $$('[data-step]', box), links = $$('[data-step-link]', box);
    if (!rail || !steps.length) return;
    var on = -1, raf = 0;
    function mark(i) {
      if (i === on) return;
      on = i;
      links.forEach(function (a, k) { if (k === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
      // On a phone the strip scrolls itself (never the page) to hold the step in view in its middle.
      if (list && list.scrollWidth > list.clientWidth + 2 && links[i]) {
        var a = links[i], x = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
        list.scrollTo({ left: Math.max(0, x), behavior: reduce.matches ? 'auto' : 'smooth' });
      }
    }
    function update() {
      raf = 0;
      var vh = window.innerHeight, mid = vh * 0.45, best = 0;
      for (var i = 0; i < steps.length; i++) { if (steps[i].getBoundingClientRect().top <= mid) best = i; }
      mark(best);
      // A step skipped by a jump (a rail link, End) is shown as soon as it is above the fold line.
      for (var j = 0; j < steps.length; j++) { if (steps[j].classList.contains('is-armed') && !steps[j].classList.contains('is-in') && steps[j].getBoundingClientRect().top < vh * 0.9) steps[j].classList.add('is-in'); }
      var first = steps[0].getBoundingClientRect(), last = steps[steps.length - 1].getBoundingClientRect();
      var span = last.bottom - first.top - vh * 0.55;
      var p = span > 0 ? Math.min(1, Math.max(0, (mid - first.top) / span)) : 1;
      rail.style.setProperty('--p', p.toFixed(4));
    }
    function ask() { if (!raf) raf = window.requestAnimationFrame(update); }
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    update();
    if (reduce.matches || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    steps.forEach(function (st) {
      if (st.getBoundingClientRect().top < window.innerHeight * 0.88) return;   // on screen at open: left as it is
      st.classList.add('is-armed');
      io.observe(st);
    });
  }

  // The statement band: armed only here, so without script (or with motion reduced) it simply stands.
  // It is unveiled once, when a fifth of it is on screen; while it is on screen its photograph drifts
  // against the scroll, up to 3.5 % of its height either way (the picture is held at 108 % for this).
  function initStatement(band) {
    band.classList.add('is-armed');
    var seen = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { band.classList.add('is-in'); seen.disconnect(); } });
    }, { threshold: 0.2 });
    seen.observe(band);
    var img = $('.statement__frame img', band);
    if (!img) return;
    var live = false, queued = false;
    var place = function () {
      queued = false;
      var r = band.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)));
      img.style.setProperty('--drift', (p * 3.5).toFixed(2) + '%');
    };
    new IntersectionObserver(function (es) { live = es[0].isIntersecting; if (live) place(); }).observe(band);
    window.addEventListener('scroll', function () { if (live && !queued) { queued = true; window.requestAnimationFrame(place); } }, { passive: true });
  }

  function initHero(hero) {
    var pin = $('[data-hero-pin]', hero);
    var grains = $('.hero__grains', hero);
    var header = $('.header');
    var view = $('.hero__view', hero), queued = false, cut = 0;
    function place() {
      queued = false;
      var r = hero.getBoundingClientRect(), p = pin.getBoundingClientRect(), ph = p.height;
      // 0 at the top of the page, 1 when the rice has swept over the whole scene (the pin lets go).
      if (!reduce.matches) hero.style.setProperty('--hp', Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - ph))).toFixed(4));
      // The rice sweeps over the whole scene (owner, 10 Dec 2026: "it should fully swipe the hero page instead
      // of going half way"): the scene stays pinned while the bed rises past the top of the screen, and the
      // page follows right behind it (site.css: .hero's --sweep). The scene shows only above the line where the
      // bed has become the page; below it the page itself shows. The pin moves up by the cut and the view
      // inside it down by as much, so both are only moved, never repainted.
      if (view) {
        var gr = grains.getBoundingClientRect(), line = gr.top + gr.height * (parseFloat(grains.getAttribute('data-opaque')) || 1);
        var c = Math.max(0, Math.min(Math.ceil(ph) + 2, Math.round(p.bottom + cut - line)));
        if (c !== cut) {
          cut = c;
          pin.style.transform = c ? 'translate3d(0,' + -c + 'px,0)' : '';
          view.style.transform = c ? 'translate3d(0,' + c + 'px,0)' : '';
        }
      }
      // Clear header while the scene (not yet the grains) is behind it.
      var under = header ? header.getBoundingClientRect().bottom : 0;
      if (grains.getBoundingClientRect().top > under) root.setAttribute('data-over', 'hero');
      else root.removeAttribute('data-over');
    }
    window.addEventListener('scroll', function () { if (!queued) { queued = true; window.requestAnimationFrame(place); } }, { passive: true });
    window.addEventListener('resize', place);
    place();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        hero.setAttribute('data-offscreen', entries[0].isIntersecting ? 'false' : 'true');
        wind.visible(entries[0].isIntersecting);
      }).observe(pin);
    }
    var wind = initWind(hero);
    initGrains(hero, place);
  }

  // ── The grains (owner, 10 Dec 2026). Morning: "don't make it fly off too much, make it subtle and animated
  // much more naturally"; afternoon: "make rice look a lot more realistic like rice (uncooked natural jasmine
  // rice …)"; evening: "The rice is still way too small … make the transition a lot more smoother and natural …
  // some of the rice grains that are already floating … should be moving slightly like in slowmotion with no
  // gravity the accelerate a bit more depending on the speed of scrolling. Different layers of speed", and
  // "no gaps between the grains (Make it dense but don't make the grain too small)".
  // Every grain is a real jasmine grain, cut from macro photographs into one sheet 160 px long per grain.
  // The bed is drawn once into a canvas that scrolls with the page: about 52 px long mid-bed on a computer and
  // 21 px on a phone (a little under the first version's grains), a scatter at its crest, then several layers
  // deep so no ground shows (the lower layers in the shade of the upper), and over its lower half it blends
  // slowly into the page colour below. Above it grains already hang in the air at three
  // depths: far ones small, hazy and slow, behind the bed; middle ones; and a few near ones, larger and a little
  // out of focus, in front. They drift weightlessly, as in slow motion, each turning on its own axes. Scrolling
  // quickens their clock (the nearer the more) and the air carries them up a little; as the page comes to rest
  // they ease back into the slow drift. Each depth moves with the page at its own rate. The loose grains on the
  // crest lift gently with the air and settle back; a few rise away as the page goes down. Under reduced motion
  // only the bed is drawn; without script the still picture shows. ──
  function initGrains(hero, onLaid) {
    var box = $('.hero__grains', hero), words = $$('.hero__eyebrow, .hero__title', hero), head = $('.header');
    if (!box) return;
    var pic = $('.hero__rice img', box);
    if (!pic) return;
    var bed = doc.createElement('canvas');
    var bctx = bed.getContext && bed.getContext('2d');
    if (!bctx) return;
    bed.className = 'hero__bed';
    bed.setAttribute('aria-hidden', 'true');
    // The pile's top layer lies on a canvas of its own, over the bed, so it can move with the air.
    var skin = doc.createElement('canvas'), sctx = skin.getContext('2d');
    skin.className = 'hero__bed';
    skin.setAttribute('aria-hidden', 'true');
    // Two layers of air over the screen: one behind the bed (far and middle grains, hidden as the bed rises over
    // them) and one in front (the near grains and the loose grains of the crest).
    // The pile in bands (owner, 10 Dec 2026: "some of the layers should be flying up upon scrolling … gradually
    // floating upwards, don't accelerate too fast", then "Every layer should be moving while scrolling, the bottom
    // most layer that is stuck to the gradient should move the slowest so it still stays with the gradient").
    // Above the full pile the thinning rice is cut into bands, their edges blurred into each other, each on a
    // canvas of its own that is carried up faster than the page as it scrolls: the topmost and sparsest fastest,
    // the lowest, next to the full pile, slowest. The full pile and its blend into the page move with the page.
    // The bands are only moved while scrolling, never redrawn.
    // Ten bands whose rates step down evenly (owner, 10 Dec 2026: "lower each layers speed gradually so that its
    // still connected … we don't want this transitional swipe to feel disconnected with large gaps"): neighbours
    // part by far less than their blurred edges overlap, so the thinning rice stretches as one piece.
    var RATES = [];
    for (var ri = 0; ri < 10; ri++) RATES.push(0.16 * Math.pow((10 - ri) / 10, 1.2));
    var lifts = RATES.map(function (rate, i) {
      var c = doc.createElement('canvas');
      c.className = 'hero__lift'; c.setAttribute('aria-hidden', 'true');
      return { cv: c, ctx: c.getContext('2d'), rate: rate, dir: rate / 0.16, x0: 0, y0: 0, w: 1, h: 1, mid: 0, up: 0, dx: 0, tf: '', op: -1 };
    });
    var back = doc.createElement('canvas'), kctx = back.getContext('2d');
    var front = doc.createElement('canvas'), fctx = front.getContext('2d');
    [back, front].forEach(function (c) { c.className = 'hero__fly'; c.setAttribute('aria-hidden', 'true'); });

    // A seeded stream (mulberry32), so every screen of the same size gets the same bed.
    function rng(seed) {
      return function () {
        seed = (seed + 0x6D2B79F5) | 0;
        var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
    function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

    // ── The grains themselves: 80 jasmine grains cut out of two macro photographs (Codex, 10 Dec 2026,
    // documents/photos/generated-2026-12-10-mac-mini/codex-grains; cut by scripts/rice-sprites.mjs), every one
    // turned to lie along x and scaled to LEN px long, in one sheet. Here each gets its soft contact shadow, the
    // sheet gets three darker copies for the grains lying under others, and a near grain gets a softened copy.
    var sheet = null, LEN = 160, shapes = [], shades = [];
    function makeShapes() {
      var rects = (pic.getAttribute('data-rice') || '').split(';').map(function (r) { return r.split(',').map(Number); });
      LEN = Number(pic.getAttribute('data-len')) || 160;
      // The top grains a touch brighter and warmer (the photographs were cool), then three depths of shade.
      shades = [];
      [0, 0.06, 0.12, 0.18].forEach(function (d) {
        var c = doc.createElement('canvas'), x = c.getContext('2d');
        c.width = sheet.naturalWidth; c.height = sheet.naturalHeight;
        x.drawImage(sheet, 0, 0);
        x.globalCompositeOperation = 'source-atop';
        x.fillStyle = d ? 'rgba(72,54,32,' + d + ')' : 'rgba(255,248,234,0.1)';
        x.fillRect(0, 0, c.width, c.height);
        shades.push(c);
      });
      rects.forEach(function (r) {
        if (r.length < 4) return;
        var pad = Math.ceil(r[3] * 0.6), s = doc.createElement('canvas');
        s.width = r[2] + pad * 2; s.height = r[3] + pad * 2;
        var x = s.getContext('2d');
        // The grain thrown far to the left, so only its blurred shadow lands in the canvas.
        x.shadowColor = 'rgba(86,66,40,1)'; x.shadowBlur = r[3] * 0.4; x.shadowOffsetX = 4000;
        x.drawImage(sheet, r[0], r[1], r[2], r[3], pad - 4000, pad, r[2], r[3] * 0.85);
        shapes.push({ sx: r[0], sy: r[1], w: r[2], h: r[3], s: s, pad: pad, soft: null });
      });
    }
    function sprite(ctx, sh, src) { ctx.drawImage(src || shades[0], sh.sx, sh.sy, sh.w, sh.h, -sh.w / 2, -sh.h / 2, sh.w, sh.h); }
    function shadow(ctx, sh) { ctx.drawImage(sh.s, -sh.w / 2 - sh.pad + LEN * 0.03, -sh.h / 2 - sh.pad + sh.h * 0.38); }
    // Out of focus, as near the eye (owner, 11 Dec 2026: "create a depth of field effect with the rice grain:
    // rice that are bigger should appear a little blurry to make it look like its closer to the viewer"): the
    // nearest grains in the air are drawn from blurred copies of the grain, three strengths by size (lv 1-3, a
    // blur of about a fortieth to a twenty-third of the grain's length). Where a canvas cannot blur, the grain is
    // averaged over a small ring of itself instead (added light, so it is a true mean).
    var SOFT = [0, 0.025, 0.034, 0.043];
    function soft(sh, lv) {
      sh.softs = sh.softs || [];
      if (sh.softs[lv]) return sh.softs[lv];
      var sig = LEN * SOFT[lv], pad = Math.ceil(sig * 3) + 2, c = doc.createElement('canvas'), x = c.getContext('2d');
      c.width = sh.w + pad * 2; c.height = sh.h + pad * 2;
      if (blurWorks()) {
        x.filter = 'blur(' + sig.toFixed(2) + 'px)';
        x.drawImage(sheet, sh.sx, sh.sy, sh.w, sh.h, pad, pad, sh.w, sh.h);
      } else {
        x.globalCompositeOperation = 'lighter';
        x.globalAlpha = 1 / 13;
        for (var i = 0; i < 13; i++) {
          var a = i / 12 * 6.283, rr = i ? sig * 1.3 : 0;
          x.drawImage(sheet, sh.sx, sh.sy, sh.w, sh.h, pad + Math.cos(a) * rr, pad + Math.sin(a) * rr, sh.w, sh.h);
        }
      }
      return (sh.softs[lv] = { c: c, pad: pad });
    }

    // ── The bed and the grains in the air, laid out for the box's size.
    var W = 0, H = 0, unit = 0, fDense = 0.34, fEnd = 0.37, fFade = 0.7, fMax = 0.6, grains = [], tops = [], flyers = [], floats = [], laid = '';
    function layout() {
      var r = box.getBoundingClientRect();
      W = r.width; H = r.height;
      var key = Math.round(W) + 'x' + Math.round(H);
      if (key === laid || !W || !H) return false;
      laid = key;
      var R = rng(Math.round(W) * 7 + 3);
      // About 52 px long mid-bed on a computer, 21 px on a phone: a little under the first version's grains.
      unit = 48 * clamp(W / 1440, 0.42, 1.2);
      // Down the box (f: 0 at its top, 1 at its foot): the rice thickens layer by layer until the pile is full
      // at fDense, stays full a little way, then blends slowly into the page from fEnd until it is wholly the
      // page at fFade (owner, 10 Dec 2026: "The rice transition bar is a bit too thick, make the white
      // background fade a bit more upwards"). A tall screen, where the box is short, keeps a little more.
      var tall = W < H * 1.6;
      // Owner, 11 Dec 2026: "Rice gradient to the white background has to be a lot smoother ... the blur is not
      // gradual enough": the blend now starts where the pile is full and runs half as far again, on a gentler
      // curve (BLEND below), and the grains go gradually out of focus as they fade (soften()).
      fDense = tall ? 0.44 : 0.38; fEnd = fDense - 0.02; fFade = tall ? 0.86 : 0.78;
      box.setAttribute('data-opaque', fFade.toFixed(3));   // where the bed is wholly the page (initHero cuts the scene there)
      grains = []; tops = []; flyers = []; floats = [];
      var DEEP = 7;
      // How many layers of grain lie at each depth (owner: "The further up towards the hero page, the less dense
      // … the further down towards the transition bar the denser it gets. There should be multiple layers to
      // create a gradient effect", and "no gaps between the rice grains"). The share of the scene covered grows
      // evenly from a few lone grains at the top to all of it at fDense (a grain covers about 0.75 of the area
      // counted for it); from there about seven layers lie, so no ground shows.
      // Low in the blend, where the pile is mostly the page and out of focus, half the layers do (still nine-tenths
      // covered, and the blur closes what shows between them): the bed draws in far less time.
      function cover(f) {
        if (f < 0.02 || f >= fMax) return 0;
        var p = clamp((f - 0.02) / (fDense - 0.02), 0, 1), lo = fEnd + 0.45 * (fFade - fEnd);
        return Math.min(DEEP - 3.5 * smooth(lo, fMax, f), -Math.log(1 - 0.997 * Math.pow(p, 1.5)) / 0.75);
      }
      // The crest is never a straight line: low mounds and hollows along the width.
      var p1 = R() * 6.28, p2 = R() * 6.28, p3 = R() * 6.28;
      crest = function (x) {
        var u = x / Math.max(1, W) * 6.283;
        return H * 0.035 * (0.6 * Math.sin(u * 1.3 + p1) + 0.3 * Math.sin(u * 3.1 + p2) + 0.1 * Math.sin(u * 7.3 + p3));
      };
      // A slow unevenness of light over the bed, so it is not one flat texture.
      function light(x, y) {
        var u = x / Math.max(1, W) * 6.283, v = y / Math.max(1, H) * 6.283;
        return 0.5 + 0.25 * Math.sin(u * 2.2 + v * 1.4 + p2) + 0.25 * Math.sin(u * 4.7 - v * 2.3 + p1);
      }
      fMax = fEnd + 0.88 * (fFade - fEnd);   // below this the blend is over nine-tenths the page: no grains needed
      var y = -H * 0.05, yEnd = H * fMax;
      while (y < yEnd) {
        var f0 = clamp(y / H, 0, 1), len0 = unit * (0.72 + 0.6 * f0), row = len0 * 0.22;
        // Candidates for the full depth (a grain covers about 0.17 len² seen obliquely); most drop out near
        // the crest.
        var n = DEEP * (W + len0 * 2) * row / (0.17 * len0 * len0);
        var count = Math.floor(n) + (R() < n - Math.floor(n) ? 1 : 0);
        for (var i = 0; i < count; i++) {
          var gx = R() * (W + len0 * 2) - len0, gy = y + R() * row;
          var gf = (gy - crest(gx)) / H, c = cover(gf);
          if (gy < 0 || R() * DEEP >= c) continue;
          var lam = 1 - Math.min(1, c / DEEP) * R();       // how high in the pile: 1 on top, 0 at the bottom
          var lp = gf / fDense + (R() - 0.5) * 0.24;         // which band: -1 is the full pile itself
          var lit = light(gx, gy);
          var g = {
            x: gx, y: gy, f: gf, lam: lam,
            len: unit * (0.72 + 0.6 * clamp(gf, 0, 1)) * (0.88 + 0.24 * R()),
            a: (R() - 0.5) * Math.PI, flip: R() < 0.5 ? -1 : 1,
            k: 0.5 + 0.35 * clamp(gf / 0.8, 0, 1) + 0.12 * R(),   // seen obliquely: farther back, flatter
            sh: shapes[Math.floor(R() * shapes.length)],
            shade: clamp(Math.round((1 - lam) * 3.2 + (lit - 0.5) * 0.9 * smooth(0.1, 0.3, gf)), 0, 3),
            cast: lam > 0.55 ? 0.13 + 0.09 * smooth(0.05, 0.35, gf) : 0,
            z: lam * 0.85 + 0.15 * gf,
            li: lp < 1 ? Math.max(0, Math.floor(lp * RATES.length)) : -1
          };
          grains.push(g);
          // The loosest grains, on top at the crest, are the ones the air can lift.
          if (lam > 0.75 && gf < 0.22 && R() < 0.22 * (1 - smooth(0.1, 0.22, gf)) + 0.03) {
            var q = rng(grains.length * 13 + 1);
            g.fly = true;
            g.carry = q() < 0.18;                       // a few are carried up and away as the page goes down
            g.s0 = 0.05 + 0.5 * q() + gf * 0.4;         // when (in screens scrolled) those few set off
            g.d = 0.7 + 0.5 * q();
            g.h = g.carry ? 0.08 + 0.16 * q() : 0.01 + 0.035 * q() * q();   // how high, in screen heights
            g.sens = 0.45 + 0.9 * q();                  // how readily the air lifts it
            g.rise = 0; g.dx = 0; g.da = 0; g.roll = 0;
            g.wind = 0.6 + 1.2 * q();
            g.spin = (q() - 0.5) * 1.6; g.rollv = (q() < 0.5 ? -1 : 1) * (1 + 2 * q());
            g.ph = q() * 6.283; g.fw = 1 + 1.2 * q(); g.gone = 0.04 + 0.08 * q();
            flyers.push(g);
          }
          // The top of the pile, where the blend has not yet hidden it: these move with the air.
          if (!g.fly && g.li < 0 && lam >= 0.76 && gf < fEnd + 0.35 * (fFade - fEnd)) {
            g.top = true; g.j = 0;
            g.loose = (0.4 + 0.6 * smooth(0.74, 1, lam)) * (1 - 0.5 * smooth(0.15, 0.6, gf));
            g.sens = 0.6 + 0.8 * R(); g.ph = R() * 6.283; g.fw = 1.2 + 1.4 * R();
            g.wd = 0.6 + 0.8 * R(); g.spin = (R() < 0.5 ? -1 : 1) * (0.25 + 0.4 * R());
          }
        }
        y += row;
      }
      grains.sort(function (p, q) { return p.z - q.z; });
      // Each band's canvas spans its grains, and reaches past the sides so its slight sideways drift shows no edge.
      var X = Math.ceil(unit * 1.6);
      lifts.forEach(function (L) { L.y0 = Infinity; L.y1 = -Infinity; });
      grains.forEach(function (g) {
        if (g.li < 0) return;
        var L = lifts[g.li];
        L.y0 = Math.min(L.y0, g.y - g.len); L.y1 = Math.max(L.y1, g.y + g.len);
      });
      lifts.forEach(function (L) {
        if (L.y0 > L.y1) { L.y0 = 0; L.y1 = 1; }
        L.y0 = Math.floor(L.y0); L.x0 = -X; L.w = Math.ceil(W) + 2 * X; L.h = Math.ceil(L.y1) - L.y0; L.mid = (L.y0 + L.y1) / 2;
      });
      tops = grains.filter(function (g) { return g.top; });
      flyers.sort(function (p, q) { return p.y - q.y; });

      // The grains already in the air, at three depths: [rate against the page, size, count on a computer,
      // fewest, opacity]. Far ones haze into the scene; near ones are larger and a little out of focus.
      var F = rng(Math.round(W) * 11 + 5), share = clamp(W / 1440, 0.35, 1.3);
      [[0.55, 0.55, 15, 6, 0.6, 12], [0.85, 0.85, 10, 4, 0.88, 17], [1.3, 1.45, 4, 2, 0.94, 28]].forEach(function (L, li) {
        var nn = Math.max(L[3], Math.round(L[2] * share));
        for (var i = 0; i < nn; i++) {
          var side = li === 2 ? (F() < 0.5 ? F() * 0.32 : 1 - F() * 0.32) : F(), sz = 0.85 + 0.3 * F();
          floats.push({
            depth: li, P: L[0], alpha: L[4],
            len: Math.max(unit * L[1], L[5]) * sz,
            lv: li === 2 ? (sz < 0.95 ? 1 : sz < 1.05 ? 2 : 3) : 0,   // how far out of focus (the nearest only)
            hx: side * W, hy: li === 2 ? H * (0.22 - 1.1 * F()) : H * (0.12 - 1.05 * Math.pow(F(), 1.3)),
            sh: shapes[Math.floor(F() * shapes.length)], flip: F() < 0.5 ? -1 : 1,
            a: F() * 6.283, spin: (F() < 0.5 ? -1 : 1) * (0.05 + 0.13 * F()),
            pt: F() * 6.283, ptv: (F() < 0.5 ? -1 : 1) * (0.05 + 0.14 * F()),
            rl: F() * 6.283, rlv: (F() < 0.5 ? -1 : 1) * (0.07 + 0.18 * F()),
            ax: (10 + 26 * F()) * L[0], ay: (6 + 16 * F()) * L[0],
            fx: 0.05 + 0.07 * F(), fy: 0.04 + 0.06 * F(), qx: F() * 6.283, qy: F() * 6.283,
            wind: (2 + 4 * F()) * L[0],
            tau: F() * 40, dy: 0, vy: 0,
            ox: 0, oy: 0, ovx: 0, ovy: 0, oa: 0, ova: 0   // the hand's push (below), eased away again
          });
        }
      });
      return true;
    }
    var crest = function () { return 0; };
    // A grain on the bed: turned in the plane, then flattened by the oblique view.
    function put(ctx, g, px, py, ang, k, dpr) {
      var sc = g.len / LEN * dpr, c = Math.cos(ang), s = Math.sin(ang);
      ctx.setTransform(c * sc * g.flip, k * s * sc * g.flip, -s * sc, k * c * sc, px * dpr, py * dpr);
    }
    // A grain in the air: foreshortened as it pitches, narrowed as it rolls, then turned.
    function fput(ctx, g, px, py, ang, lx, ly, dpr) {
      var m = g.len / LEN * dpr, c = Math.cos(ang), s = Math.sin(ang);
      ctx.setTransform(c * m * lx * g.flip, s * m * lx * g.flip, -s * m * ly, c * m * ly, px * dpr, py * dpr);
    }
    var bdpr = 1;
    function drawBed(all) {
      bdpr = Math.min(window.devicePixelRatio || 1, 3);
      bed.width = Math.round(W * bdpr); bed.height = Math.round(H * bdpr);
      bctx.imageSmoothingEnabled = true; bctx.imageSmoothingQuality = 'high';
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, bed.width, bed.height);
      // The ground, following the crest: the shade between the grains where they lie deep.
      paper = (getComputedStyle(doc.documentElement).getPropertyValue('--paper-rgb') || '').trim().split(/\s+/).join(',') || '245,244,241';
      function ground(c) {
        var gr = c.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, 'rgba(206,195,176,0)');
        gr.addColorStop(fDense, 'rgba(206,195,176,0)');
        gr.addColorStop(fDense + 0.04, 'rgba(206,195,176,1)');
        gr.addColorStop(Math.max(fDense + 0.05, fEnd + 0.55 * (fFade - fEnd)), 'rgba(214,204,186,1)');
        gr.addColorStop(Math.min(1, fMax + 0.03), 'rgb(' + paper + ')');
        gr.addColorStop(1, 'rgb(' + paper + ')');
        return gr;
      }
      bctx.fillStyle = ground(bctx);
      for (var sx = 0; sx < W; sx += 6) {
        bctx.setTransform(bdpr, 0, 0, bdpr, 0, crest(sx + 3) * bdpr);
        bctx.fillRect(sx, -H * 0.1, 6.5, H * 1.3);
      }
      // The lower part of the blend drawn again, small, for soften() (below); its ground runs on past both sides.
      var SB = softBand();
      if (SB) {
        SB.x.fillStyle = ground(SB.x);
        for (sx = -PAD; sx < W + PAD; sx += 6) {
          SB.x.setTransform(1, 0, 0, 1, PAD, crest(sx + 3) - SB.y0);
          SB.x.fillRect(sx, -H * 0.1, 6.5, H * 1.3);
        }
      }
      if (!all) lifts.forEach(function (L) {
        L.cv.width = Math.round(L.w * bdpr); L.cv.height = Math.round(L.h * bdpr);
        L.cv.style.width = L.w + 'px'; L.cv.style.height = L.h + 'px';
        L.ctx.imageSmoothingEnabled = true; L.ctx.imageSmoothingQuality = 'high';
        L.ctx.setTransform(1, 0, 0, 1, 0, 0); L.ctx.clearRect(0, 0, L.cv.width, L.cv.height);
        L.tf = ''; L.op = -1;
      });
      for (var i = 0; i < grains.length; i++) {
        var g = grains[i];
        if (g.fly && !all) continue;
        var L = !all && g.li >= 0 ? lifts[g.li] : null, c = L ? L.ctx : bctx;
        // A grain wholly below the line where the soft copies cover the bed is drawn only small, for them.
        if (!(SB && !L && g.y - 0.75 * g.len > SB.cut)) {
          put(c, g, g.x - (L ? L.x0 : 0), g.y - (L ? L.y0 : 0), g.a, g.k, bdpr);
          if (g.cast) { c.globalAlpha = g.cast; shadow(c, g.sh); c.globalAlpha = 1; }
          if (!g.top || all) sprite(c, g.sh, shades[g.shade]);
        }
        if (SB && !L && g.y + 0.75 * g.len > SB.y0) {
          put(SB.x, g, g.x + PAD, g.y - SB.y0, g.a, g.k, 1);
          if (g.cast) { SB.x.globalAlpha = g.cast; shadow(SB.x, g.sh); SB.x.globalAlpha = 1; }
          if (!g.top || all) sprite(SB.x, g.sh, shades[g.shade]);
        }
      }
      // The warm first light from the scene catches the top of the bed and the bands ...
      // ... then blends slowly into the page below, going softly out of focus as it goes.
      if (SB) soften(bctx, SB);
      finish(bctx, bed, false, 0);
      if (!all) lifts.forEach(function (L) { finish(L.ctx, L.cv, true, L.y0); });
    }
    // The light and the blend, on the bed and on the skin alike. The warm first light from the scene catches
    // the top of the pile; lower down the page's own colour (so there is no seam) is laid over it, eased in over
    // the lower half and wholly the page by the foot (owner, 10 Dec 2026: "The bottom of the rice transition
    // should slowly blend with the background color below"). On the skin both fall only on its grains.
    var paper = '245,244,241';
    // The blend into the page: half straight, half eased, so it neither starts nor ends on a line and is never
    // steep (at most 1.25 times the straight slope; the earlier curve reached twice it).
    function BLEND(u) { return 0.5 * u + 0.5 * u * u * (3 - 2 * u); }
    // The pile going out of focus as it fades: four copies of the lower blend, blurred more and more, each laid
    // over the last from a little further down. It begins below the moving top layer (the skin, which stays
    // sharp), so there is no line where sharp grains meet soft ones. The copies are drawn small (one pixel per CSS
    // pixel, half that for the two softest) straight from the grains, never read back from the full-size bed,
    // which would make the browser draw the whole bed at once; grains wholly under the soft copies are drawn only
    // there. Drawn once with the bed; skipped where a canvas cannot blur.
    var canBlur = null;
    function blurWorks() {
      if (canBlur !== null) return canBlur;
      canBlur = false;
      try {
        var c = document.createElement('canvas'); c.width = c.height = 9;
        var x = c.getContext('2d');
        if (x && 'filter' in x) {
          x.filter = 'blur(2px)'; x.fillStyle = '#000'; x.fillRect(4, 4, 1, 1);
          canBlur = x.getImageData(1, 4, 1, 1).data[3] > 0;
        }
      } catch (e) { canBlur = false; }
      return canBlur;
    }
    var PAD = 16;
    function softBand() {
      if (!blurWorks()) return null;
      var span = (fFade - fEnd) * H, y0 = Math.max(0, fEnd * H + 0.3 * span - 24), y1 = Math.min(H, fFade * H + 24);
      if (y1 - y0 < 8 || W < 8) return null;
      var c = document.createElement('canvas'); c.width = Math.round(W + 2 * PAD); c.height = Math.max(2, Math.round(y1 - y0));
      var x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      return { c: c, x: x, y0: y0, h: y1 - y0, span: span, cut: fEnd * H + 0.46 * span };
    }
    function soften(ctx, SB) {
      var half = document.createElement('canvas'), top = fEnd * H - SB.y0;
      half.width = Math.max(2, Math.round(SB.c.width / 2)); half.height = Math.max(2, Math.round(SB.c.height / 2));
      var hx = half.getContext('2d');
      hx.imageSmoothingEnabled = true; hx.imageSmoothingQuality = 'high';
      hx.drawImage(SB.c, 0, 0, half.width, half.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      [[0.7, 0.3, 0.46, 1], [1.5, 0.4, 0.6, 1], [3, 0.54, 0.75, 0.5], [5.5, 0.7, 0.92, 0.5]].forEach(function (lv) {
        var k = lv[3], src = k < 1 ? half : SB.c, w = Math.round(W * k), h = src.height;
        var t = document.createElement('canvas'); t.width = w; t.height = h;
        var tx = t.getContext('2d');
        tx.filter = 'blur(' + (lv[0] * k).toFixed(2) + 'px)';
        tx.drawImage(src, -PAD * k, 0);
        tx.filter = 'none';
        tx.globalCompositeOperation = 'destination-in';
        var m = tx.createLinearGradient(0, (top + lv[1] * SB.span) * k, 0, (top + lv[2] * SB.span) * k);
        m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
        tx.fillStyle = m; tx.fillRect(0, 0, w, h);
        ctx.drawImage(t, 0, 0, w, h, 0, Math.round(SB.y0 * bdpr), bed.width, Math.round(SB.h * bdpr));
      });
    }
    function finish(ctx, cv, atop, oy) {   // oy: where the canvas's top lies in the box
      ctx.setTransform(1, 0, 0, 1, 0, -oy * bdpr);
      ctx.globalCompositeOperation = 'source-atop';
      var warm = ctx.createLinearGradient(0, 0, 0, H * 0.42 * bdpr);
      warm.addColorStop(0, 'rgba(226,180,112,0.22)'); warm.addColorStop(1, 'rgba(226,186,128,0)');
      ctx.fillStyle = warm; ctx.fillRect(0, oy * bdpr, cv.width, cv.height);
      if (!atop) ctx.globalCompositeOperation = 'source-over';
      var fade = ctx.createLinearGradient(0, fEnd * H * bdpr, 0, fFade * H * bdpr);
      for (var k = 0; k <= 24; k++) {
        var u = k / 24;
        fade.addColorStop(u, 'rgba(' + paper + ',' + BLEND(u).toFixed(3) + ')');
      }
      ctx.fillStyle = fade; ctx.fillRect(0, oy * bdpr, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // The pile's top layer. As the page scrolls the air runs over it in a slow wave: each grain lifts a little
    // off the pile, slides downwind and turns, as far as it is loose (the topmost and those near the crest most),
    // then settles back into its place as the page comes to rest. While it moves only what is on the screen is
    // drawn; at rest it is drawn whole once and left alone.
    var skinBusy = false;
    function sizeSkin() {
      skin.width = bed.width; skin.height = bed.height;
      sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
    }
    function drawSkin(t, dt, top, full) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, skin.width, skin.height);
      var still = true, lo = -top - unit * 2, hi = vh - top + unit * 2, pa = Math.pow(air, 0.6);
      for (var i = 0; i < tops.length; i++) {
        var g = tops[i];
        if (dt) {
          var gust = 0.55 + 0.45 * Math.sin(g.x * 0.007 + g.y * 0.004 - t * 2.2 + g.ph * 0.6);
          var want = clamp(pa * g.sens * gust * g.loose, 0, 1);
          g.j += (want - g.j) * (1 - Math.exp(-dt / (want > g.j ? 0.28 : 1.1)));
          if (g.j < 0.0008 && want < 0.0008) g.j = 0;
        }
        if (g.j) still = false;
        if (!full && (g.y < lo || g.y > hi)) continue;
        var j = g.j, wob = j ? Math.sin(t * g.fw + g.ph) : 0;
        put(sctx, g, g.x + j * g.len * (0.22 * g.wd + 0.06 * wob), g.y - j * g.len * (0.3 + 0.08 * wob),
          g.a + j * g.spin, g.k + (0.9 - g.k) * j * 0.7, bdpr);
        sprite(sctx, g.sh, shades[g.shade]);
      }
      finish(sctx, skin, true, 0);
      return still;
    }

    // ── The hand (owner, 11 Dec 2026: "the rice grains interact with the cursor as well, floating away ... subtle
    // enough that doesn't take you out of experiencing the website"; then: "I don't like how the cursor swipe
    // creates new grains and it disappears, just have it move the existing grains slightly, no new grains should
    // be created" and "No rice grain should be below the rice transition"). A mouse or trackpad stirs the air a
    // little: grains already in the air ease aside from the pointer, turning slightly, then find their own course
    // again in a couple of seconds, and never further down than the top of the blend into the page; passing over
    // the crest lifts its loose grains a little. No grain is added or taken away. Nothing for touch, and nothing
    // under reduced motion (the air is still then).
    var hand = { x: -1e4, y: -1e4, vx: 0, vy: 0, stir: 0, on: false, t: 0 };
    if (finePointer.matches) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        var now = performance.now();
        if (hand.on) {
          var ddt = Math.max(0.008, (now - hand.t) / 1000), mx = e.clientX - hand.x, my = e.clientY - hand.y;
          hand.vx += (mx / ddt - hand.vx) * 0.35; hand.vy += (my / ddt - hand.vy) * 0.35;
        }
        hand.x = e.clientX; hand.y = e.clientY; hand.t = now; hand.on = true;
      }, { passive: true });
      doc.addEventListener('pointerout', function (e) { if (!e.relatedTarget) { hand.on = false; hand.vx = hand.vy = 0; } });
    }

    // ── The air: the scroll followed by a critically damped spring (response 0.65 s). How hard the air moves
    // gathers quickly and dies away slowly, so everything eases back into slow motion after a scroll.
    var fdpr = 1, vw = 0, vh = 0, s = 0, v = 0, sf = 0, vf = 0, air = 0, last = 0, t0 = 0, raf = 0, near = true, started = false;
    function fitFly() {
      fdpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = window.innerWidth; vh = window.innerHeight;
      [back, front].forEach(function (c) { c.width = Math.round(vw * fdpr); c.height = Math.round(vh * fdpr); });
      kctx.imageSmoothingEnabled = fctx.imageSmoothingEnabled = true;
      kctx.imageSmoothingQuality = fctx.imageSmoothingQuality = 'high';
    }
    function frame(now) {
      raf = 0;
      if (!t0) { t0 = now; last = now; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      var target = window.scrollY / Math.max(1, vh), w = 2 * Math.PI / 0.65, x0 = s - target, ew = Math.exp(-w * dt);
      s = target + (x0 + (v + w * x0) * dt) * ew;
      v = (v - w * (v + w * x0) * dt) * ew;
      // The bands follow the scroll through a slower spring (response 1.4 s), so they float, never jolt.
      var wf = 2 * Math.PI / 1.4, xf = sf - target, ef = Math.exp(-wf * dt);
      sf = target + (xf + (vf + wf * xf) * dt) * ef;
      vf = (vf - wf * (vf + wf * xf) * dt) * ef;
      if (performance.now() - hand.t > 40) { var hk = Math.exp(-dt / 0.12); hand.vx *= hk; hand.vy *= hk; }
      var hsp = Math.sqrt(hand.vx * hand.vx + hand.vy * hand.vy), hwant = hand.on ? clamp(hsp / 1400, 0, 1) : 0;
      hand.stir += (hwant - hand.stir) * (1 - Math.exp(-dt / (hwant > hand.stir ? 0.06 : 0.5)));
      var want = Math.min(2.5, Math.abs(v));
      air += (want - air) * (1 - Math.exp(-dt / (want > air ? 0.22 : 0.9)));
      var t = (now - t0) / 1000;
      var r = box.getBoundingClientRect(), hb = head ? head.getBoundingClientRect().bottom : 0, top0 = r.top + window.scrollY;
      var L = vw, Rr = 0, T = vh, B = 0;
      words.forEach(function (el) {
        var q = el.getBoundingClientRect();
        L = Math.min(L, q.left); Rr = Math.max(Rr, q.right); T = Math.min(T, q.top); B = Math.max(B, q.bottom);
      });
      // Never over the headline's words, nor under the header.
      function clear(px, py, gone) {
        var ex = Math.max(L - px, 0, px - Rr), ey = Math.max(T - py, 0, py - B);
        return smooth(0, vh * gone, Math.sqrt(ex * ex + ey * ey)) * smooth(hb, hb + vh * 0.06, py);
      }
      // The bands: nothing at first, then a gentle ease into a steady rise, each at its own rate and a little
      // sideways (the faster, the further); under the header each fades away.
      var lu = Math.max(0, sf), E = lu < 0.35 ? lu * lu / 0.7 : lu - 0.175;
      for (var b = 0; b < lifts.length; b++) {
        var L = lifts[b];
        L.up = vh * L.rate * E; L.dx = W * 0.01 * L.dir * E;
        var tf = 'translate3d(' + (L.x0 + L.dx).toFixed(2) + 'px,' + (L.y0 - L.up).toFixed(2) + 'px,0)';
        if (tf !== L.tf) { L.tf = tf; L.cv.style.transform = tf; }
        var op = Math.round(smooth(hb, hb + vh * 0.12, r.top + L.y0 + L.h * 0.3 - L.up) * 100) / 100;
        if (op !== L.op) { L.op = op; L.cv.style.opacity = op; }
      }
      kctx.setTransform(1, 0, 0, 1, 0, 0); kctx.clearRect(0, 0, back.width, back.height);
      fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, front.width, front.height);

      if (tops.length && (skinBusy || air > 0.002)) {
        if (drawSkin(t, dt, r.top, false)) { drawSkin(t, 0, 0, true); skinBusy = false; } else skinBusy = true;
      }

      // The grains in the air. Each has its own clock, which the moving air quickens (the nearer the more);
      // the air also carries it up a little with the scroll and lets it ease back. Each depth moves with the
      // page at its own rate, and they thin out as the scene is left behind.
      var away = (1 - smooth(0.45, 1.15, s)) * smooth(0, 1.4, t);
      for (var i = 0; i < floats.length && away > 0.005; i++) {
        var g = floats[i];
        g.tau += dt * (1 + 5 * g.P * air);
        g.vy += (-v * vh * 0.07 * g.P - g.vy) * (1 - Math.exp(-dt / 0.5));
        g.dy = (g.dy + g.vy * dt) * Math.exp(-dt / 2.6);
        var span = W + g.len * 2;
        var gx = g.hx + g.wind * g.tau + g.ax * Math.sin(g.fx * 6.283 * g.tau + g.qx);
        gx = ((gx % span) + span) % span - g.len;
        var px = r.left + gx;
        var py = top0 - s * vh * g.P + g.hy + g.ay * Math.sin(g.fy * 6.283 * g.tau + g.qy) + g.dy;
        // The hand: a slight push away from the pointer, more as it moves, a little along its path, and a turn;
        // never down past the top of the blend into the page.
        var qx = px + g.ox - hand.x, qy = py + g.oy - hand.y, hR = 130 * (0.7 + 0.3 * g.P);
        if (hand.on && qx * qx + qy * qy < hR * hR) {
          var qd = Math.sqrt(qx * qx + qy * qy) || 1, hf = 1 - qd / hR, hst = hand.stir;
          hf *= hf;
          var hp = (40 + 360 * hst) * hf * g.P;
          g.ovx += (qx / qd * hp + hand.vx * hf * 0.25 * hst) * dt;
          g.ovy += (qy / qd * hp + hand.vy * hf * 0.25 * hst) * dt;
          g.ova += (qx * hand.vy - qy * hand.vx) / (qd * 700) * hf * hst * dt;
        }
        var od = Math.exp(-dt / 0.6), orr = Math.exp(-dt / 2.2);
        g.ovx *= od; g.ovy *= od; g.ova *= Math.exp(-dt / 1.2);
        g.ox = clamp((g.ox + g.ovx * dt) * orr, -70, 70); g.oy = clamp((g.oy + g.ovy * dt) * orr, -70, 70);
        var room = Math.max(0, r.top + fEnd * H - py);
        if (g.oy > room) { g.oy = room; if (g.ovy > 0) g.ovy = 0; }
        g.oa = (g.oa + g.ova * dt) * Math.exp(-dt / 3);
        px += g.ox; py += g.oy;
        if (py < -g.len || py > vh + g.len) continue;
        // No grain over the white: any that drifts into the blend fades out within its top third.
        var a = g.alpha * away * clear(px, py, 0.05) * (1 - smooth(r.top + fEnd * H, r.top + (fEnd + 0.3 * (fFade - fEnd)) * H, py));
        if (a < 0.01) continue;
        var ctx = g.depth < 2 ? kctx : fctx;
        fput(ctx, g, px, py, g.a + g.spin * g.tau + g.oa, 0.62 + 0.38 * Math.abs(Math.cos(g.pt + g.ptv * g.tau)),
          0.62 + 0.38 * Math.abs(Math.cos(g.rl + g.rlv * g.tau)), fdpr);
        ctx.globalAlpha = a;
        if (g.lv) { var so = soft(g.sh, g.lv); ctx.drawImage(so.c, -g.sh.w / 2 - so.pad, -g.sh.h / 2 - so.pad); }
        else sprite(ctx, g.sh);
      }

      // The loose grains of the crest: the air lifts each in turn as a gust passes, slowly, and lets it settle.
      for (var j = 0; j < flyers.length; j++) {
        var f = flyers[j];
        var gust = 0.55 + 0.45 * Math.sin(t * f.fw * 0.5 + f.ph + f.x * 0.01);
        if (f.px !== undefined && hand.on && hand.stir > 0.02) {
          var cx = f.px - hand.x, cy = f.py - hand.y, cr = 110;
          if (cx * cx + cy * cy < cr * cr) {
            var cf = 1 - Math.sqrt(cx * cx + cy * cy) / cr;
            f.hand = Math.max(f.hand || 0, Math.min(0.5, cf * cf * hand.stir * 1.4 * f.sens));
            f.dx = clamp(f.dx + ((cx >= 0 ? 1 : -1) * 25 + hand.vx * 0.02) * cf * hand.stir * dt, -30, 30);
          }
        }
        f.hand = (f.hand || 0) * Math.exp(-dt / 0.9);
        var lw = clamp(air * f.sens * gust * 0.7 + f.hand, 0, 1);
        f.rise += (lw - f.rise) * (1 - Math.exp(-dt / (lw > f.rise ? 0.4 : 1.6)));
        var up = f.rise;
        if (up > 0.002) {
          f.dx = clamp(f.dx + f.wind * 14 * up * dt, -30, 30);
          f.da += f.spin * up * dt; f.roll += f.rollv * up * dt;
        } else if (Math.abs(f.roll % Math.PI) > 0.01) {
          // Coming to rest, a grain rolls on until it lies flat again.
          f.roll += (Math.round(f.roll / Math.PI) * Math.PI - f.roll) * Math.min(1, dt * 3);
        }
        var fb = f.li >= 0 ? lifts[f.li] : null;
        var fa = fb ? Math.max(0, fb.op) : 1, fx = r.left + f.x + f.dx + (fb ? fb.dx : 0), fy = r.top + f.y - (fb ? fb.up : 0) - vh * f.h * Math.pow(up, 0.9) * (f.carry ? 0.5 : 1);
        if (f.carry) {
          // Carried: as the page goes down it rises away downwind and dissolves into the white.
          var u = clamp((s - f.s0) / f.d, 0, 1), e = u * u * (3 - 2 * u);
          fy -= vh * f.h * e; fx += vw * 0.025 * f.wind * e;
          fa *= 1 - smooth(0.55, 1, u);
          up = Math.max(up, Math.sin(Math.PI * Math.min(u, 0.5)));
        }
        fx += up * 1.4 * Math.sin(t * f.fw * 1.6 + f.ph);
        fy += up * 1.0 * Math.sin(t * f.fw * 1.3 + f.ph * 1.3);
        f.px = fx; f.py = fy;
        if (fy < -60 || fy > vh + 60 || fx < -60 || fx > vw + 60 || fa < 0.01) continue;
        if (up > 0.01) { fa *= 1 - Math.min(1, up * 3) * (1 - clear(fx, fy, f.gone)); if (fa < 0.01) continue; }
        var rl = Math.abs(Math.cos(f.roll)), k = f.k + (0.45 + 0.55 * rl - f.k) * Math.min(1, up * 1.5);
        put(fctx, f, fx, fy, f.a + f.da + up * 0.1 * Math.sin(t * f.fw * 0.8 + f.ph), k, fdpr);
        fctx.globalAlpha = fa * f.cast * (1 - Math.min(1, up * 4));
        if (fctx.globalAlpha > 0.01) shadow(fctx, f.sh);
        fctx.globalAlpha = fa;
        sprite(fctx, f.sh);
      }
      kctx.globalAlpha = 1; fctx.globalAlpha = 1;
      loop();
    }
    function loop() { if (!raf && started && near && !doc.hidden) raf = window.requestAnimationFrame(frame); }
    function wipe() {
      [kctx, fctx].forEach(function (c) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); });
    }

    function draw() {
      var moving = !reduce.matches, fresh = layout() || !bed.width;
      if (fresh) drawBed(!moving);
      if (fresh && onLaid) onLaid();
      if (!bed.parentNode) { box.appendChild(bed); box.classList.add('is-drawn'); }
      if (moving) {
        fitFly();
        if (!back.parentNode) box.insertBefore(back, bed);
        if (!skin.parentNode || fresh) {
          if (!skin.parentNode) box.insertBefore(skin, bed.nextSibling);
          sizeSkin(); drawSkin(0, 0, 0, true); skinBusy = false;
        }
        lifts.forEach(function (L) { if (!L.cv.parentNode) box.insertBefore(L.cv, front.parentNode === box ? front : null); });
        if (!front.parentNode) box.appendChild(front);
        if (!started) { s = sf = window.scrollY / Math.max(1, vh); v = vf = 0; started = true; }
        loop();
      } else if (back.parentNode) {
        back.remove(); front.remove(); skin.remove(); lifts.forEach(function (L) { L.cv.remove(); }); started = false;
        laid = ''; layout(); drawBed(true);
      }
    }
    function begin() {
      if (sheet) return;
      sheet = pic;
      makeShapes();
      draw();
    }
    if (pic.complete && pic.naturalWidth) begin();
    else pic.addEventListener('load', function () { (pic.decode ? pic.decode() : Promise.resolve()).catch(function () {}).then(begin); }, { once: true });
    var resizeT = 0;
    window.addEventListener('resize', function () { window.clearTimeout(resizeT); resizeT = window.setTimeout(function () { if (sheet) draw(); }, 120); });
    window.addEventListener('scroll', loop, { passive: true });
    doc.addEventListener('visibilitychange', loop);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        near = entries[0].isIntersecting;
        if (!near) wipe();
        loop();
      }).observe(box);
    }
    if (reduce.addEventListener) reduce.addEventListener('change', function () { if (sheet) { laid = ''; draw(); } });
  }

  // ── Wind through the rice (owner, 9 Dec 2026: "make it so that the rice fields are moving with
  // the wind"). The field and the near grain are redrawn by WebGL: gusts roll across the field as
  // lighter bands that bend the grain, stronger nearer the eye and nothing at the horizon, and the
  // near stalks sway from their base. Each picture stays underneath and comes back if WebGL fails,
  // the context is lost or reduced motion is asked for. ──
  var WIND_VS = 'attribute vec2 p;varying vec2 b;void main(){b=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  var WIND_FS = [
    'precision mediump float;varying vec2 b;uniform sampler2D tex;uniform vec2 sc,of;uniform float t,amp,mode,asp,lt;',
    'void main(){',
    ' vec2 uv=b*sc+of;vec2 sh=vec2(0.);float li=1.;vec3 ad=vec3(0.);',
    // The storm sky and the far palms run on one loop: lt turns once every 24 s and every motion below is a
    // whole number of turns, so the scene comes back exactly to where it began and repeats without a seam
    // (owner, 11 Dec 2026: "make the background animated too and have it loop").
    ' if(mode>1.5){',
    '  if(mode<2.5){',
    // The sky: each part of the cloud billows round a small circle of its own, the upper (nearer) cloud the most.
    '   float up=clamp(1.-uv.y/.58,0.,1.);',
    '   float ph=uv.x*asp*3.1+uv.y*4.7+sin(uv.x*asp*1.7-uv.y*2.9+1.1)*1.6;',
    '   float ph2=uv.x*asp*6.3-uv.y*5.1+sin(uv.y*7.3+uv.x*2.2)*1.2;',
    '   sh=amp*(.0042*up+.0012)*vec2(sin(lt+ph)+.45*sin(2.*lt+ph2),.55*cos(lt+ph)+.3*cos(2.*lt-ph2));',
    // The shafts of light from the break in the cloud (upper right) move (owner, 11 Dec 2026: "the god rays of
    // the background should be moving slightly as well"): the fan sways a degree or two, and single shafts drift
    // across it, brightening and fading in turn as if cloud were passing over the sun. A soft warm light rides
    // on the brighter shafts; the dark cloud takes little of it.
    '   vec2 d=(uv-vec2(.91,.07))*vec2(asp,1.);float th=atan(d.y,-d.x)+.03*sin(lt);float L=length(d);',
    '   float r=.5*sin(th*17.-lt+1.3)+.32*sin(th*29.-2.*lt+.4)+.18*sin(th*9.+lt+2.2);',
    '   float fan=smoothstep(.3,.6,th)*smoothstep(1.45,1.15,th);',
    '   float fall=smoothstep(1.3,.25,L)*smoothstep(.04,.2,L);',
    '   float lum=dot(texture2D(tex,clamp(uv,0.,1.)).rgb,vec3(.299,.587,.114));',
    '   li=1.+amp*fall*(.16*r*smoothstep(.25,.7,lum)+.05*sin(lt));',
    '   ad=amp*.055*fan*fall*pow(max(r,0.),1.5)*(.4+.6*smoothstep(.2,.6,lum))*vec3(1.,.86,.64);',
    '  }else{',
    // The far palms: their crowns sway in the storm wind; the foot of the tree line stays put.
    '   float w=pow(clamp((.56-uv.y)/.14,0.,1.),1.5);',
    '   sh=amp*w*vec2(.0016*sin(lt*2.+uv.x*asp*9.)+.0008*sin(lt*5.+uv.x*asp*23.),0.);',
    '  }',
    ' }else if(mode<.5){',
    // The field: d is 0 at the horizon and 1 at the foot; gusts move in ground space, so they
    // crowd together towards the horizon and travel right and away.
    '  float d=clamp((uv.y-.5)/.5,0.,1.);float z=1./(d+.12);float gx=(uv.x-.5)*asp*z;',
    '  float g=.6*sin(gx*1.1+z*.55-t*.8)+.3*sin(gx*2.3-z*1.3-t*1.3+1.7)+.1*sin(gx*5.+z*2.6-t*2.2+.4);',
    '  float gu=smoothstep(-.35,.95,g);',
    // On top of each gust's push, the heads swing back and forth (owner: "make the rice sway more").
    '  float sw=.6*sin(t*1.7+gx*2.6+z*.9)+.4*sin(t*2.9-gx*4.1+z*1.7);',
    '  float fl=.5*sin(uv.x*asp*140.+uv.y*70.+t*4.6)+.5*sin(uv.x*asp*63.-uv.y*31.+t*3.3);',
    '  sh=amp*d*vec2(d*(.010*gu+.005*sw)+.0016*fl,d*.003*gu);',
    '  li=1.+amp*.24*(gu-.45)*sqrt(d);',
    ' }else{',
    // The near grain: rooted at the foot of the picture, the heads move most.
    '  float w=pow(clamp((1.-uv.y)/.6,0.,1.),1.7);',
    '  float s=.6*sin(t*1.3-uv.x*2.2)+.3*sin(t*2.3-uv.x*3.7+1.3)+.1*sin(t*4.1+uv.x*7.);',
    // Swings both ways round a lean downwind; the heads drop a little as they bend.
    '  float k=.35+.65*s;',
    '  sh=amp*w*vec2(.03*k,.008*w*k*k);',
    '  li=1.+amp*.1*s*w;',
    ' }',
    // Past the picture's side edges the grain is mirrored, so a wide swing never smears a stretched strip.
    ' vec2 q=uv-sh;q.x=1.-abs(1.-abs(q.x));',
    ' vec4 c=texture2D(tex,q);',
    ' gl_FragColor=vec4(min(c.rgb*li+ad*c.a,vec3(c.a)),c.a);',
    '}'
  ].join('\n');

  function initWind(hero) {
    var api = { visible: function () {} };
    if (reduce.matches || !window.WebGLRenderingContext) return api;
    var runs = [];
    var raf = 0, t0 = 0, onScreen = true;
    function tick(now) {
      raf = 0;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      // The wind rises over the first three seconds, so the swap from the still picture is unseen.
      var amp = Math.min(1, t / 3); amp = amp * amp * (3 - 2 * amp);
      runs.forEach(function (r) { r.draw(t + 40, amp); });
      loop();
    }
    function loop() { if (!raf && onScreen && !doc.hidden && runs.length) raf = window.requestAnimationFrame(tick); }
    function stopAll() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      runs.slice().forEach(function (r) { r.detach(); });
      runs = [];
    }
    $$('.hero__layer--sky img, .hero__layer--far img, .hero__layer--field img, .hero__layer--near img', hero).forEach(function (img) {
      var mode = img.closest('.hero__layer--near') ? 1 : img.closest('.hero__layer--sky') ? 2 : img.closest('.hero__layer--far') ? 3 : 0;
      function go() {
        // Take over only once the picture's own arrival has settled.
        var a = img.getAnimations ? img.getAnimations() : [];
        Promise.all(a.map(function (x) { return x.finished.catch(function () {}); })).then(function () {
          if (reduce.matches) return;
          var r = windLayer(img, mode, function () { runs = runs.filter(function (x) { return x !== r; }); });
          if (r) { runs.push(r); loop(); }
        });
      }
      if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
    });
    doc.addEventListener('visibilitychange', loop);
    window.addEventListener('resize', function () { runs.forEach(function (r) { r.size(); }); });
    if (reduce.addEventListener) reduce.addEventListener('change', function () { if (reduce.matches) stopAll(); });
    api.visible = function (v) { onScreen = v; loop(); };
    return api;
  }

  function windLayer(img, mode, gone) {
    var pic = img.parentNode;
    var canvas = doc.createElement('canvas');
    canvas.className = 'hero__wind';
    canvas.setAttribute('aria-hidden', 'true');
    var gl;
    try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); } catch (e) { gl = null; }
    if (!gl) return null;
    function shader(type, src) {
      var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }
    var vs = shader(gl.VERTEX_SHADER, WIND_VS), fs = shader(gl.FRAGMENT_SHADER, WIND_FS);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch (e) { return null; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var u = {};
    ['sc', 'of', 't', 'amp', 'mode', 'asp', 'lt'].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1f(u.mode, mode);
    var iw = img.naturalWidth, ih = img.naturalHeight;
    gl.uniform1f(u.asp, iw / ih);

    // The canvas lies exactly over the picture; this repeats its object-fit: cover and object-position.
    function size() {
      var w = img.clientWidth, h = img.clientHeight;
      if (!w || !h) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      var pos = (getComputedStyle(img).objectPosition || '50% 50%').split(' ');
      var pct = function (v) { return /%$/.test(v) ? parseFloat(v) / 100 : 0.5; };
      var k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
      gl.uniform2f(u.sc, w / dw, h / dh);
      gl.uniform2f(u.of, -((w - dw) * pct(pos[0])) / dw, -((h - dh) * pct(pos[1] || '50%')) / dh);
    }
    var shown = false;
    function draw(t, amp) {
      gl.uniform1f(u.t, t); gl.uniform1f(u.amp, amp); gl.uniform1f(u.lt, (t % 24) / 24 * 6.283185307);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!shown) { shown = true; pic.classList.add('is-wind'); }
    }
    function detach() {
      pic.classList.remove('is-wind');
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      gone();
    }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); detach(); });
    pic.appendChild(canvas);
    size();
    return { draw: draw, size: size, detach: detach };
  }

  // ── Dish wheel ──────────────────────────────────────────────────────
  var wheel = $('[data-wheel]');
  if (wheel) initWheel(wheel);

  function initWheel(wheel) {
    var viewport = $('[data-wheel-viewport]', wheel);
    var track = $('[data-wheel-track]', wheel);
    var items = $$('.wheel__item', track);
    var prev = $('[data-wheel-prev]', wheel);
    var next = $('[data-wheel-next]', wheel);
    var count = $('[data-wheel-count]', wheel);
    var live = $('[data-wheel-live]', wheel);
    var ofText = track.getAttribute('data-of');
    var total = items.length;
    var currentId = items[0] && items[0].getAttribute('data-dish');
    if (!total) return;

    $('[data-wheel-controls]', wheel).hidden = false;

    function padStart() { return parseFloat(getComputedStyle(track).paddingLeft) || 0; }
    function targetOf(item) { return item.offsetLeft - padStart(); }
    function indexOf(id) { for (var i = 0; i < total; i++) if (items[i].getAttribute('data-dish') === id) return i; return 0; }

    // Room after the last dish so every dish can come to rest first in line.
    // When every dish fits on the screen the wheel is a still row: no controls, no count.
    var wide = window.matchMedia('(min-width: 72rem)');
    function sizeSpacer() {
      var last = items[total - 1];
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      var each = (viewport.clientWidth - 2 * padStart() - (total - 1) * gap) / total;
      var still = wide.matches && each >= 200;
      wheel.toggleAttribute('data-still', still);
      $('[data-wheel-controls]', wheel).hidden = still;
      viewport.setAttribute('tabindex', still ? '-1' : '0');
      if (still) { track.style.paddingRight = ''; items.forEach(function (it) { it.classList.remove('is-current'); }); return; }
      var room = viewport.clientWidth - last.offsetWidth - padStart();
      track.style.paddingRight = Math.max(room, padStart()) + 'px';
    }

    function nearest() {
      var x = viewport.scrollLeft, best = 0, d = Infinity;
      for (var i = 0; i < total; i++) {
        var di = Math.abs(targetOf(items[i]) - x);
        if (di < d) { d = di; best = i; }
      }
      return best;
    }

    function show(i, announce) {
      currentId = items[i].getAttribute('data-dish');
      if (!wheel.hasAttribute('data-still')) items.forEach(function (it, k) { it.classList.toggle('is-current', k === i); });
      count.textContent = fill(ofText, { n: i + 1, total: total });
      // A control about to be switched off hands focus to its partner, so focus never falls to the page.
      var active = doc.activeElement;
      prev.disabled = i === 0;
      next.disabled = i === total - 1;
      if (active === next && next.disabled && !prev.disabled) prev.focus();
      else if (active === prev && prev.disabled && !next.disabled) next.focus();
      try { history.replaceState(Object.assign({}, history.state, { wheelDish: currentId }), ''); } catch (e) {}
      if (announce) {
        var name = $('.dish__name', items[i]);
        say(live, fill(ofText, { n: i + 1, total: total }) + ': ' + (name ? name.textContent : ''));
      }
    }

    // A dish chosen with a control holds until the scroll reaches it, so a late settle cannot undo it.
    var pending = null;
    ['pointerdown', 'wheel', 'touchstart'].forEach(function (t) {
      viewport.addEventListener(t, function () { pending = null; }, { passive: true });
    });

    function scrollToIndex(i, instant, announce) {
      i = Math.max(0, Math.min(total - 1, i));
      pending = instant ? null : { i: i, until: Date.now() + 1500 };
      viewport.scrollTo({ left: targetOf(items[i]), behavior: instant || reduce.matches ? 'instant' : 'smooth' });
      show(i, announce);
    }

    prev.addEventListener('click', function () { scrollToIndex(indexOf(currentId) - 1, false, true); });
    next.addEventListener('click', function () { scrollToIndex(indexOf(currentId) + 1, false, true); });
    viewport.addEventListener('keydown', function (e) {
      if (e.target !== viewport) return;
      var i = indexOf(currentId);
      if (e.key === 'ArrowRight') { e.preventDefault(); scrollToIndex(i + 1, false, true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); scrollToIndex(i - 1, false, true); }
      else if (e.key === 'Home') { e.preventDefault(); scrollToIndex(0, false, true); }
      else if (e.key === 'End') { e.preventDefault(); scrollToIndex(total - 1, false, true); }
    });

    // Scrolling by hand (touch, trackpad) updates the count quietly once it settles.
    var settle;
    viewport.addEventListener('scroll', function () {
      window.clearTimeout(settle);
      settle = window.setTimeout(function () {
        if (pending) {
          var reached = Math.abs(viewport.scrollLeft - targetOf(items[pending.i])) < 3;
          var maxed = viewport.scrollLeft >= viewport.scrollWidth - viewport.clientWidth - 2;
          if (!reached && !maxed && Date.now() < pending.until) return;
          var held = pending.i; pending = null;
          if (reached || maxed) { if (items[held].getAttribute('data-dish') !== currentId) show(held, false); return; }
        }
        var i = nearest();
        if (items[i].getAttribute('data-dish') !== currentId || count.textContent === '') show(i, false);
      }, 120);
    }, { passive: true });

    // A dish link remembers itself so Back returns to it.
    $$('[data-dish-link]', track).forEach(function (a) {
      a.addEventListener('click', function () {
        try { history.replaceState(Object.assign({}, history.state, { wheelDish: a.getAttribute('data-dish-link') }), ''); } catch (e) {}
      });
    });

    // Mouse drag with a short momentum projection to the nearest dish.
    var drag = null, moved = false;
    viewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { x: e.clientX, left: viewport.scrollLeft, hist: [{ x: e.clientX, t: e.timeStamp }] };
      moved = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) { moved = true; viewport.classList.add('is-dragging'); }
      viewport.scrollLeft = drag.left - dx;
      drag.hist.push({ x: e.clientX, t: e.timeStamp });
      if (drag.hist.length > 5) drag.hist.shift();
    });
    window.addEventListener('pointerup', function () {
      if (!drag) return;
      var h = drag.hist, v = 0;
      if (h.length > 1) {
        var a = h[0], b = h[h.length - 1], dt = Math.max(1, b.t - a.t);
        v = -(b.x - a.x) / dt * 1000; // px per second, in scroll direction
      }
      drag = null;
      if (!moved) return;
      viewport.classList.remove('is-dragging');
      var projected = viewport.scrollLeft + (v / 1000) * 0.99 / (1 - 0.99);
      var best = 0, d = Infinity;
      for (var i = 0; i < total; i++) {
        var di = Math.abs(targetOf(items[i]) - projected);
        if (di < d) { d = di; best = i; }
      }
      scrollToIndex(best, false, true);
    });
    viewport.addEventListener('click', function (e) {
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);

    // Keep the same dish in place when the width changes.
    var lastWidth = viewport.clientWidth;
    function onResize() {
      if (viewport.clientWidth === lastWidth) return;
      lastWidth = viewport.clientWidth;
      sizeSpacer();
      scrollToIndex(indexOf(currentId), true, false);
    }
    if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(viewport);
    else window.addEventListener('resize', onResize);

    sizeSpacer();
    var restored = history.state && history.state.wheelDish;
    var start = restored ? indexOf(restored) : 0;
    scrollToIndex(start, true, false);
    // Browsers may restore scroll after load; put the remembered dish back once more.
    window.addEventListener('pageshow', function () {
      var id = history.state && history.state.wheelDish;
      if (id) scrollToIndex(indexOf(id), true, false);
    });
  }

  // ── Contact: topic from the link, copy the address ──────────────────
  var topicsEl = $('[data-topics]');
  if (topicsEl) {
    var data = readJson(topicsEl);
    var params = new URLSearchParams(location.search);
    var key = params.get('topic');
    var topic = (data && key && Object.prototype.hasOwnProperty.call(data.topics, key)) ? data.topics[key] : (data && data.general);
    if (topic) {
      var line = $('[data-topic-line]');
      if (line) line.textContent = fill(data.line, { topic: topic.name });
      $$('a[data-mail]').forEach(function (a) {
        var addr = a.getAttribute('href').split('?')[0];
        a.setAttribute('href', addr + '?subject=' + encodeURIComponent(topic.subject));
      });
    }
  }
  var copyBtn = $('[data-copy-address]');
  if (copyBtn && navigator.clipboard && window.isSecureContext) {
    copyBtn.hidden = false;
    copyBtn.addEventListener('click', function () {
      var text = $('[data-address]').innerText.replace(/\s*\n\s*/g, ', ');
      navigator.clipboard.writeText(text).then(function () {
        say($('[data-copy-live]'), copyBtn.getAttribute('data-copied'));
        var label = copyBtn.textContent;
        copyBtn.textContent = copyBtn.getAttribute('data-copied');
        window.setTimeout(function () { copyBtn.textContent = label; }, 1800);
      }, function () {
        say($('[data-copy-live]'), copyBtn.getAttribute('data-copy-failed'));
      });
    });
  }
})();

// Inside SPINE's preview frame (?spine-preview=1) the page also loads cms/preview.js. A visitor's page never does.
(function (me) {
  if (window.parent === window || !me || !/[?&]spine-preview=1(&|$)/.test(location.search)) return;
  var s = document.createElement('script');
  s.type = 'module'; s.src = new URL('cms/preview.js', me.src).href;
  document.head.appendChild(s);
})(document.currentScript);
