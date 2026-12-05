/* Aftal – interaktion och rörelse. Inga beroenden. */
(function () {
  'use strict';

  var root = document.documentElement;
  var motionOK = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches);
  var wait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
  var EASE_INOUT = 'cubic-bezier(.65,0,.25,1)';
  var EASE_LAND = 'cubic-bezier(.18,.74,.16,1)';

  /* ---------- Gemensam scroll- och resize-loop ---------- */

  var scrollSubs = [];
  var resizeSubs = [];
  var ticking = false;

  function runScrollSubs() {
    ticking = false;
    for (var i = 0; i < scrollSubs.length; i++) scrollSubs[i]();
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(runScrollSubs); }
  }, { passive: true });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      for (var i = 0; i < resizeSubs.length; i++) resizeSubs[i]();
      runScrollSubs();
    }, 120);
  });

  /* ---------- Sidhuvud ---------- */

  var header = document.querySelector('[data-header]');
  if (header) {
    var setHeader = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    scrollSubs.push(setHeader);
    setHeader();
  }

  /* ---------- Mobilmenyn ---------- */

  var navToggle = header ? header.querySelector('.nav-toggle') : null;
  if (navToggle) {
    var setMenu = function (open) {
      header.classList.toggle('nav-open', open);
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    navToggle.addEventListener('click', function () {
      setMenu(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && header.classList.contains('nav-open')) {
        setMenu(false);
        navToggle.focus();
      }
    });
    if (window.matchMedia) {
      var wideMenu = window.matchMedia('(min-width: 42.01rem)');
      var closeWhenWide = function () { if (wideMenu.matches) setMenu(false); };
      if (wideMenu.addEventListener) wideMenu.addEventListener('change', closeWhenWide);
      else if (wideMenu.addListener) wideMenu.addListener(closeWhenWide);
    }
  }

  /* ---------- Räkneverk ---------- */

  function formatNumber(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function buildOdo(el, cycles) {
    var value = el.getAttribute('data-odo');
    var text = /^\d+$/.test(value) ? formatNumber(value) : value;
    var cols = [];
    el.textContent = '';
    el.classList.add('is-built');
    el.setAttribute('aria-hidden', 'true');
    Array.prototype.forEach.call(text, function (ch) {
      if (/\d/.test(ch)) {
        var col = document.createElement('span');
        var reel = document.createElement('span');
        col.className = 'odo-col';
        reel.className = 'odo-reel';
        for (var c = 0; c < cycles; c++) {
          for (var d = 0; d <= 9; d++) {
            var digit = document.createElement('span');
            digit.textContent = d;
            reel.appendChild(digit);
          }
        }
        col.appendChild(reel);
        el.appendChild(col);
        cols.push({ reel: reel, digit: Number(ch) });
      } else {
        var sep = document.createElement('span');
        sep.className = 'odo-sep';
        el.appendChild(sep);
      }
    });
    el._odo = { cols: cols, cycles: cycles };
    return el._odo;
  }

  function setReel(reel, index, duration, delay, easing) {
    reel.style.transition = duration ? 'transform ' + duration + 'ms ' + (easing || EASE_LAND) + ' ' + (delay || 0) + 'ms' : 'none';
    reel.style.transform = 'translateY(calc(' + (-index) + ' * var(--lh, 1.1em)))';
  }

  function resetOdo(el) {
    if (!el._odo) return;
    clearTimeout(el._odo.timer);
    el.classList.remove('is-settled');
    el._odo.cols.forEach(function (col) { setReel(col.reel, 0, 0); });
    void el.offsetWidth;
  }

  function runOdo(el) {
    if (!el._odo) return;
    var cols = el._odo.cols;
    var n = cols.length;
    var maxSpins = el._odo.cycles - 1;
    var longest = 0;
    cols.forEach(function (col, i) {
      var spins = Math.min(maxSpins, 1 + Math.floor((n - 1 - i) / 4));
      var duration = 950 + i * 95;
      var delay = i * 35;
      longest = Math.max(longest, duration + delay);
      setReel(col.reel, spins * 10 + col.digit, duration, delay);
    });
    clearTimeout(el._odo.timer);
    el._odo.timer = setTimeout(function () { el.classList.add('is-settled'); }, longest);
  }

  /* Räkneverk som rullar en gång när de syns (t.ex. affärsvärdet). */
  var standaloneOdos = Array.prototype.filter.call(document.querySelectorAll('.odo[data-odo]'), function (el) {
    return !el.closest('[data-story]');
  });
  if (motionOK && 'IntersectionObserver' in window && standaloneOdos.length) {
    var odoObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        odoObserver.unobserve(entry.target);
        setTimeout(function () { runOdo(entry.target); }, 150);
      });
    }, { threshold: 0.6 });
    standaloneOdos.forEach(function (el) {
      buildOdo(el, 3);
      resetOdo(el);
      odoObserver.observe(el);
    });
  }

  /* ---------- Rubriken som redigeras ---------- */

  function heroRedline() {
    var h1 = document.querySelector('[data-redline]');
    if (!h1) return;
    if (!motionOK || !root.classList.contains('redline-pending')) {
      root.classList.remove('redline-pending');
      return;
    }
    window.__aftalRedline = true;
    h1.classList.add('is-editing');
    root.classList.remove('redline-pending');

    var fontsReady = (document.fonts && document.fonts.load)
      ? Promise.race([document.fonts.load('600 1em Newsreader').then(function () { return document.fonts.ready; }), wait(1500)])
      : wait(200);

    fontsReady.catch(function () {}).then(function () {
      var lines = Array.prototype.slice.call(h1.querySelectorAll('.hl'));
      var runs = lines.map(function (line, i) {
        var was = line.querySelector('.was');
        var now = line.querySelector('.now');
        var wasWidth = was.getBoundingClientRect().width;
        var gap = parseFloat(getComputedStyle(was).marginRight) || 0;
        now.style.width = 'auto';
        var nowWidth = now.getBoundingClientRect().width;
        now.style.width = '0px';

        return wait(450 + i * 620).then(function () {
          line.classList.add('is-struck');
          return wait(420);
        }).then(function () {
          line.classList.add('is-inserted');
          var out = was.animate(
            [{ width: wasWidth + 'px', marginRight: gap + 'px', opacity: 1 }, { width: '0px', marginRight: '0px', opacity: 0 }],
            { duration: 560, easing: EASE_INOUT, fill: 'forwards' }
          );
          var into = now.animate(
            [{ width: '0px' }, { width: nowWidth + 'px' }],
            { duration: 620, easing: EASE_INOUT, fill: 'forwards' }
          );
          return Promise.all([out.finished, into.finished]);
        });
      });

      return Promise.all(runs).then(function () { return wait(700); }).then(function () {
        h1.classList.add('is-clean');
        return wait(700);
      }).then(function () {
        lines.forEach(function (line) {
          var was = line.querySelector('.was');
          var now = line.querySelector('.now');
          was.getAnimations().forEach(function (a) { a.cancel(); });
          now.getAnimations().forEach(function (a) { a.cancel(); });
          now.style.width = '';
          line.classList.remove('is-struck', 'is-inserted');
        });
        h1.classList.remove('is-editing', 'is-clean');
      });
    }).catch(function () {
      h1.classList.remove('is-editing', 'is-clean');
    });
  }
  heroRedline();

  /* ---------- Ett krav, tre frågor ---------- */

  function splitWords(el) {
    var index = 0;
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        var parts = node.textContent.match(/\S+\s*|\s+/g) || [];
        var frag = document.createDocumentFragment();
        parts.forEach(function (part) {
          if (!part.trim()) { frag.appendChild(document.createTextNode(part)); return; }
          var span = document.createElement('span');
          span.className = 'w';
          span.style.setProperty('--i', index++);
          span.textContent = part;
          frag.appendChild(span);
        });
        el.replaceChild(frag, node);
      } else if (node.nodeType === 1) {
        var wrap = document.createElement('span');
        wrap.className = 'w';
        wrap.style.setProperty('--i', index++);
        el.insertBefore(wrap, node);
        wrap.appendChild(node);
        var next = wrap.nextSibling;
        if (next && next.nodeType === 3 && /^\s/.test(next.textContent)) {
          wrap.appendChild(document.createTextNode(' '));
          next.textContent = next.textContent.replace(/^\s+/, '');
        }
      }
    });
  }

  function initStory() {
    var story = document.querySelector('[data-story]');
    if (!story || !motionOK) return;
    story.classList.add('is-live');

    var reqNew = story.querySelector('[data-words]');
    if (reqNew) splitWords(reqNew);
    var odo = story.querySelector('.req-new .odo');
    if (odo) { buildOdo(odo, 3); resetOdo(odo); }

    var steps = Array.prototype.slice.call(story.querySelectorAll('[data-step]'));
    var links = Array.prototype.slice.call(story.querySelectorAll('[data-goto]'));
    var state = -1;
    var odoTimer;

    function setState(next) {
      if (next === state) return;
      var previous = state;
      state = next;
      for (var i = 1; i <= 4; i++) story.classList.toggle('s' + i, next >= i);
      steps.forEach(function (step) { step.classList.toggle('is-active', Number(step.getAttribute('data-step')) === next); });
      links.forEach(function (link) {
        var goto = Number(link.getAttribute('data-goto'));
        link.classList.toggle('is-active', goto === next);
        link.classList.toggle('is-done', goto < next);
        if (goto === next) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
      if (odo) {
        clearTimeout(odoTimer);
        if (next >= 4 && previous < 4) odoTimer = setTimeout(function () { runOdo(odo); }, 1150);
        else if (next < 4) resetOdo(odo);
      }
    }

    var reqWrap = story.querySelector('.req-new-wrap');
    var docBox = story.querySelector('.doc');
    var stepList = story.querySelector('.story-steps');

    /* På smala skärmar ligger dokumentet ovanför frågorna i samma kolumn.
       När det nya kravet fälls ut trycks frågorna nedåt. Räkna bort den
       höjden, annars hoppar läget fram och tillbaka mellan steg 3 och 4. */
    function flowOffset() {
      if (!reqWrap || !docBox || !stepList) return 0;
      var d = docBox.getBoundingClientRect();
      var s = stepList.getBoundingClientRect();
      var sameColumn = d.right > s.left + 1 && d.left < s.right - 1;
      return sameColumn ? reqWrap.getBoundingClientRect().height : 0;
    }

    function update() {
      var line = window.innerHeight * 0.58;
      var offset = flowOffset();
      var current = 0;
      steps.forEach(function (step) {
        if (step.getBoundingClientRect().top - offset < line) current = Number(step.getAttribute('data-step'));
      });
      setState(current);
    }

    links.forEach(function (link) {
      link.addEventListener('click', function (event) {
        var target = document.getElementById(link.getAttribute('href').slice(1));
        if (!target) return;
        event.preventDefault();
        var y = target.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.32;
        window.scrollTo({ top: y, behavior: 'smooth' });
        if (history.replaceState) history.replaceState(null, '', link.getAttribute('href'));
      });
    });

    scrollSubs.push(update);
    update();
  }
  initStory();

  /* ---------- Lämna anbud eller avstå ---------- */

  /* Bladet fylls i steg för steg. Ryms det bredvid frågorna står det still och
     följer scrollen. Annars spelas hela förloppet upp en gång när bladet syns. */
  function initBid() {
    var bid = document.querySelector('[data-bid]');
    if (!bid || !motionOK) return;
    var sheet = bid.querySelector('.bid-sheet');
    var steps = Array.prototype.slice.call(bid.querySelectorAll('[data-bid-step]'));
    var links = Array.prototype.slice.call(bid.querySelectorAll('[data-bid-goto]'));
    if (!sheet || !steps.length) return;
    bid.classList.add('is-live');

    var state = -1;
    var scrollMode = null;
    var played = false;
    var timers = [];

    function setState(next) {
      if (next === state) return;
      state = next;
      for (var i = 1; i <= 4; i++) bid.classList.toggle('s' + i, next >= i);
      steps.forEach(function (step) { step.classList.toggle('is-active', Number(step.getAttribute('data-bid-step')) === next); });
      links.forEach(function (link) {
        var goto = Number(link.getAttribute('data-bid-goto'));
        link.classList.toggle('is-active', goto === next);
        link.classList.toggle('is-done', goto < next);
        if (goto === next) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
    }

    function fits() {
      var besideSteps = sheet.getBoundingClientRect().left > steps[0].getBoundingClientRect().right - 1;
      var stickyTop = parseFloat(getComputedStyle(sheet).top) || 0;
      return besideSteps && sheet.offsetHeight + stickyTop + 12 <= window.innerHeight;
    }

    function play() {
      if (played) return;
      played = true;
      [0, 1150, 2500, 3500].forEach(function (ms, i) {
        timers.push(setTimeout(function () { if (!scrollMode) setState(i + 1); }, ms));
      });
    }

    var observer = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || scrollMode) return;
        observer.unobserve(sheet);
        play();
      });
    }, { threshold: 0.4 }) : null;

    function update() {
      if (!scrollMode) return;
      /* Första steget ligger under rubriken och får börja tidigare, medan bladet är på väg in. */
      var line = window.innerHeight * 0.58;
      var firstLine = window.innerHeight * 0.78;
      var current = 0;
      steps.forEach(function (step, i) {
        if (step.getBoundingClientRect().top < (i === 0 ? firstLine : line)) current = Number(step.getAttribute('data-bid-step'));
      });
      setState(current);
    }

    function setMode() {
      var next = fits();
      if (next === scrollMode) return;
      scrollMode = next;
      bid.classList.toggle('is-scroll', next);
      if (next) {
        timers.forEach(clearTimeout);
        timers = [];
        update();
      } else if (played || !observer) {
        setState(4);
      } else {
        setState(0);
        observer.observe(sheet);
      }
    }

    links.forEach(function (link) {
      link.addEventListener('click', function (event) {
        var target = document.getElementById(link.getAttribute('href').slice(1));
        if (!target) return;
        event.preventDefault();
        var y = target.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.32;
        window.scrollTo({ top: y, behavior: 'smooth' });
        if (history.replaceState) history.replaceState(null, '', link.getAttribute('href'));
      });
    });

    scrollSubs.push(update);
    resizeSubs.push(setMode);
    setMode();
  }
  initBid();

  /* ---------- Fyrstegsprocessen ---------- */

  function initProcess() {
    if (!motionOK) return;
    Array.prototype.forEach.call(document.querySelectorAll('.process-list'), function (list) {
      var steps = Array.prototype.slice.call(list.querySelectorAll('.process-step'));
      var markers = steps.map(function (step) { return step.querySelector('.process-number'); });
      if (markers.length < 2) return;
      var layout = list.closest('.process-layout');
      var counter = layout ? layout.querySelector('[data-step-counter]') : null;
      var counterReel = null;
      list.classList.add('is-live');
      if (layout) layout.classList.add('is-live');

      if (counter) {
        counter.setAttribute('data-odo', '0');
        var built = buildOdo(counter, 1);
        counterReel = built.cols[0].reel;
        setReel(counterReel, 1, 0);
      }

      var reached = -2;

      function measure() {
        var box = list.getBoundingClientRect();
        var first = markers[0].getBoundingClientRect();
        var last = markers[markers.length - 1].getBoundingClientRect();
        list.style.setProperty('--track-top', (first.top + first.height / 2 - box.top) + 'px');
        list.style.setProperty('--track-h', (last.top - first.top) + 'px');
      }

      function update() {
        var anchor = window.innerHeight * 0.62;
        var first = markers[0].getBoundingClientRect();
        var last = markers[markers.length - 1].getBoundingClientRect();
        var y0 = first.top + first.height / 2;
        var y1 = last.top + last.height / 2;
        var progress = Math.min(1, Math.max(0, (anchor - y0) / (y1 - y0)));
        list.style.setProperty('--progress', progress.toFixed(4));

        var current = -1;
        markers.forEach(function (marker, i) {
          var r = marker.getBoundingClientRect();
          if (r.top + r.height / 2 <= anchor + 1) current = i;
        });
        if (current === reached) return;
        steps.forEach(function (step, i) {
          step.classList.toggle('is-reached', i <= current);
          step.classList.toggle('is-current', i === current);
        });
        if (counterReel) setReel(counterReel, Math.max(1, current + 1), 650, 0, EASE_INOUT);
        reached = current;
      }

      resizeSubs.push(function () { measure(); update(); });
      scrollSubs.push(update);
      measure();
      update();
    });
  }
  initProcess();

  /* ---------- Om oss: vinsten som delas ---------- */

  /* Figuren spelas upp en gång när den syns ordentligt. Utan rörelse står slutläget kvar. */
  var win = document.querySelector('[data-win]');
  if (win && motionOK && 'IntersectionObserver' in window) {
    win.classList.add('is-live');
    var winObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        winObserver.unobserve(win);
        win.classList.add('is-on');
      });
    }, { threshold: 0.4 });
    winObserver.observe(win);
  }

  /* ---------- Bilder och linjer som tecknas fram ---------- */

  if (motionOK && 'IntersectionObserver' in window) {
    root.classList.add('reveal-ready');
    /* Bilden själv är dold med clip-path, så vi bevakar dess ram i stället. */
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        if (el._revealTarget) el._revealTarget.classList.add('is-revealed');
        else el.classList.add('is-in');
        revealObserver.unobserve(el);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });

    Array.prototype.forEach.call(document.querySelectorAll('[data-reveal-media], [data-rules], [data-reveal]'), function (el) {
      if (el.hasAttribute('data-reveal')) {
        revealObserver.observe(el);
      } else if (el.hasAttribute('data-rules')) {
        Array.prototype.forEach.call(el.children, function (row, i) { row.style.setProperty('--d', (i * 0.11) + 's'); });
        revealObserver.observe(el);
      } else {
        var frame = el.parentElement;
        frame._revealTarget = el;
        revealObserver.observe(frame);
      }
    });
  }

  /* ---------- Parallax på startsidans foto ---------- */

  var photo = document.querySelector('[data-parallax]');
  if (photo && motionOK) {
    var wide = window.matchMedia('(min-width: 52.01rem)');
    scrollSubs.push(function () {
      if (!wide.matches) { photo.style.transform = ''; return; }
      var y = window.scrollY;
      if (y > window.innerHeight * 1.5) return;
      photo.style.transform = 'translate3d(0,' + Math.min(y * 0.1, 44).toFixed(1) + 'px,0)';
    });
  }

  /* Mät om när typsnitten laddats, eftersom radbrytningar kan ändras. */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      resizeSubs.forEach(function (fn) { fn(); });
      runScrollSubs();
    });
  }
  runScrollSubs();
})();
