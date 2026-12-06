/* Kravexempel: rörelsen på sidan med de tre exemplen.
   Utan JavaScript, eller när besökaren har bett om reducerad rörelse, står allt i slutläget. */
(function () {
  'use strict';

  var root = document.documentElement;
  var motionOK = root.classList.contains('motion');
  var canObserve = 'IntersectionObserver' in window;

  /* Kör fn en gång när el syns till en viss andel */
  var whenSeen = function (el, threshold, fn) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.disconnect();
        fn();
      });
    }, { threshold: threshold });
    io.observe(el);
  };

  /* Sidhuvudets höjd, som CSS-variabeln --header-h anger den (noll på små skärmar) */
  var headerOffset = function () {
    var style = getComputedStyle(root);
    return (parseFloat(style.getPropertyValue('--header-h')) || 0) * (parseFloat(style.fontSize) || 16);
  };

  /* Allt som följer scrollningen samlas i en uppdatering per bildruta */
  var onScroll = [];
  var queued = false;
  var runScroll = function () { queued = false; onScroll.forEach(function (fn) { fn(); }); };
  var queueScroll = function () { if (!queued) { queued = true; requestAnimationFrame(runScroll); } };
  window.addEventListener('scroll', queueScroll, { passive: true });
  window.addEventListener('resize', queueScroll);

  /* ---------- Kapitelnavigeringen: aktivt exempel och hur långt man har läst ---------- */

  var nav = document.querySelector('[data-kx-nav]');
  if (nav) {
    var links = [].slice.call(nav.querySelectorAll('a[href^="#"]'));
    var chapters = links.map(function (link) { return document.querySelector(link.getAttribute('href')); });
    var progress = nav.querySelector('.kx-nav-progress');

    onScroll.push(function () {
      var top = headerOffset() + nav.offsetHeight;
      var reading = top + (window.innerHeight - top) * 0.35;
      var first = chapters[0].getBoundingClientRect();
      var last = chapters[chapters.length - 1].getBoundingClientRect();
      var share = Math.min(1, Math.max(0, (reading - first.top) / (last.bottom - first.top)));
      progress.style.transform = 'scaleX(' + share.toFixed(4) + ')';

      chapters.forEach(function (chapter, i) {
        var box = chapter.getBoundingClientRect();
        if (box.top <= reading && box.bottom > reading) links[i].setAttribute('aria-current', 'true');
        else links[i].removeAttribute('aria-current');
      });
    });

    if (motionOK) {
      links.forEach(function (link) {
        link.addEventListener('click', function (event) {
          var target = document.querySelector(link.getAttribute('href'));
          if (!target) return;
          event.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (history.pushState) history.pushState(null, '', link.getAttribute('href'));
        });
      });
    }
  }

  /* ---------- Tråden i kapitel tre fylls i takt med läsningen ---------- */

  var thread = document.querySelector('[data-kx-thread]');
  if (thread && motionOK) {
    var threadItems = [].slice.call(thread.children);
    thread.classList.add('is-live');
    onScroll.push(function () {
      var line = window.innerHeight * 0.62;
      threadItems.forEach(function (item) {
        item.classList.toggle('is-on', item.getBoundingClientRect().top < line);
      });
    });
  }

  queueScroll();

  /* ---------- Det otydliga ordet får sin våglinje, sedan kommer läsarterna ---------- */

  if (motionOK && canObserve) {
    [].forEach.call(document.querySelectorAll('[data-kx-flag]'), function (figure) {
      figure.classList.add('is-live');
      whenSeen(figure, 0.6, function () { figure.classList.add('is-on'); });
    });
  }

  /* ---------- Klockan räknar från noll till svarstiden ---------- */

  var clock = document.querySelector('[data-kx-clock]');
  if (clock && motionOK && canObserve) {
    var minutes = clock.querySelector('[data-kx-min]');
    var target = parseInt(minutes.textContent, 10) || 19;
    clock.classList.add('is-live');
    minutes.textContent = '0';
    whenSeen(clock, 0.55, function () {
      clock.classList.add('is-on');
      var delay = 250;
      var duration = 2400;
      var start = null;
      /* Samma kurva som stapeln i CSS: cubic-bezier(.33, 1, .68, 1) */
      var tick = function (now) {
        if (start === null) start = now + delay;
        var k = Math.min(1, Math.max(0, (now - start) / duration));
        minutes.textContent = String(Math.round((1 - Math.pow(1 - k, 3)) * target));
        if (k < 1) requestAnimationFrame(tick);
        else setTimeout(function () { clock.classList.add('is-done'); }, 150);
      };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- Granskningen: kommentarerna placeras i höjd med sitt stycke ---------- */

  var review = document.querySelector('[data-kx-review]');
  if (review) {
    var doc = review.querySelector('.kx-review-doc');
    var list = review.querySelector('.kx-comments');
    var marks = [].slice.call(review.querySelectorAll('.kx-mark'));
    var comments = [].slice.call(review.querySelectorAll('.kx-comment'));
    var svg = review.querySelector('.kx-review-lines');
    var NS = 'http://www.w3.org/2000/svg';
    var wide = window.matchMedia('(min-width: 56.01rem)');
    var paths = [];
    var dots = [];

    comments.forEach(function (comment, i) {
      var path = document.createElementNS(NS, 'path');
      var dot = document.createElementNS(NS, 'circle');
      path.setAttribute('pathLength', '1');
      dot.setAttribute('r', '3.5');
      path.style.setProperty('--k', i);
      dot.style.setProperty('--k', i);
      svg.appendChild(path);
      svg.appendChild(dot);
      paths.push(path);
      dots.push(dot);

      /* Peka på en kommentar eller ett stycke, så lyser paret upp */
      var focus = function (on) {
        marks[i].classList.toggle('is-focus', on);
        path.classList.toggle('is-focus', on);
      };
      [comment, marks[i]].forEach(function (el) {
        el.addEventListener('mouseenter', function () { focus(true); });
        el.addEventListener('mouseleave', function () { focus(false); });
      });
    });

    var place = function () {
      if (!wide.matches) {
        review.classList.remove('is-placed');
        list.style.height = '';
        comments.forEach(function (comment) { comment.style.top = ''; });
        return;
      }
      review.classList.add('is-placed');
      var box = review.getBoundingClientRect();
      var docBox = doc.getBoundingClientRect();
      var listBox = list.getBoundingClientRect();
      var gap = 16;
      var lift = 24;
      var tops = [];
      var heights = [];
      var anchors = [];

      comments.forEach(function (comment, i) {
        var line = marks[i].getClientRects()[0];
        var middle = line.top + line.height / 2;
        anchors.push(middle - box.top);
        heights.push(comment.offsetHeight);
        tops.push(middle - listBox.top - lift);
      });
      /* Ingen kommentar får överlappa den ovanför */
      tops.forEach(function (top, i) {
        tops[i] = i === 0 ? Math.max(0, top) : Math.max(top, tops[i - 1] + heights[i - 1] + gap);
      });
      /* Sticker de ut nedanför dokumentet flyttas hela raden upp så långt det går */
      var bottom = tops[tops.length - 1] + heights[heights.length - 1];
      var over = bottom - (docBox.bottom - listBox.top);
      if (over > 0) {
        var shift = Math.min(over, tops[0]);
        tops = tops.map(function (top) { return top - shift; });
        bottom -= shift;
      }
      comments.forEach(function (comment, i) { comment.style.top = tops[i] + 'px'; });
      list.style.height = bottom + 'px';

      var x1 = docBox.right - box.left;
      var x2 = listBox.left - box.left;
      var mx = x1 + (x2 - x1) / 2;
      paths.forEach(function (path, i) {
        var y1 = anchors[i];
        var y2 = tops[i] + (listBox.top - box.top) + lift;
        path.setAttribute('d', 'M' + x1 + ' ' + y1 + ' C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2);
        dots[i].setAttribute('cx', x1);
        dots[i].setAttribute('cy', y1);
      });
    };

    var placeQueued = false;
    var queuePlace = function () {
      if (placeQueued) return;
      placeQueued = true;
      requestAnimationFrame(function () { placeQueued = false; place(); });
    };
    window.addEventListener('resize', queuePlace);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queuePlace);
    place();

    if (motionOK && canObserve) {
      review.classList.add('is-live');
      whenSeen(review, 0.3, function () {
        review.classList.add('is-on');
        /* Texten glider på plats under första sekunden; mät om innan linjerna ritas */
        setTimeout(queuePlace, 1500);
      });
    }
  }

  /* ---------- Användartestet: en handläggare går igenom fem steg, om och om igen ---------- */

  var test = document.querySelector('[data-kx-test]');
  var protocol = document.querySelector('[data-kx-protocol]');
  if (test && motionOK && canObserve) {
    var screen = test.querySelector('.kx-test-window');
    var views = [].slice.call(test.querySelectorAll('[data-view]'));
    var bars = [].slice.call(test.querySelectorAll('.kx-test-dots li'));
    var counter = test.querySelector('[data-kx-count]');
    var cursor = test.querySelector('.kx-cursor');
    var fields = [].slice.call(test.querySelectorAll('[data-type]'));
    var texts = fields.map(function (field) { return field.textContent; });
    var rows = protocol ? [].slice.call(protocol.querySelectorAll('li')) : [];
    var timers = [];
    var running = false;
    var visible = false;

    var later = function (fn, ms) { timers.push(setTimeout(fn, ms)); };
    var stopAll = function () { timers.forEach(clearTimeout); timers = []; };
    var show = function (n) {
      views.forEach(function (view) { view.classList.toggle('is-current', Number(view.getAttribute('data-view')) === n); });
    };
    var setCount = function (n) {
      counter.textContent = n >= 5 ? 'Klart på 5 steg' : 'Steg ' + n + ' av högst 5';
      bars.forEach(function (bar, i) { bar.classList.toggle('is-done', i < n); });
    };
    var park = function () {
      var area = screen.getBoundingClientRect();
      cursor.style.transform = 'translate(' + (area.width * 0.8).toFixed(1) + 'px,' + (area.height * 0.85).toFixed(1) + 'px)';
    };
    var moveTo = function (el) {
      var area = screen.getBoundingClientRect();
      var box = el.getBoundingClientRect();
      var x = box.left - area.left + Math.min(box.width * 0.62, box.width - 10);
      var y = box.top - area.top + box.height * 0.55;
      cursor.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    };
    var click = function (el) {
      cursor.classList.remove('is-click');
      void cursor.offsetWidth;
      cursor.classList.add('is-click');
      el.classList.add('is-pressed');
      later(function () { el.classList.remove('is-pressed'); }, 240);
    };
    var finalState = function () {
      show(5);
      setCount(5);
      fields.forEach(function (field, i) { field.textContent = texts[i]; field.classList.remove('is-typing'); });
      rows.forEach(function (row) { row.classList.add('is-on'); });
      cursor.classList.add('is-hidden');
      park();
    };

    /* Steg för steg: visa vyn, för markören dit, klicka (och skriv där det behövs) */
    var steps = [
      { view: 0, click: '[data-click="1"]' },
      { view: 1, click: '[data-click="2"]' },
      { view: 2, type: 0, click: '[data-click="3"]' },
      { view: 3, type: 1, click: '[data-click="4"]' },
      { view: 4, click: '[data-click="5"]' }
    ];

    var typeInto = function (field, text, done) {
      var i = 0;
      field.classList.add('is-typing');
      var step = function () {
        i += 1;
        field.textContent = text.slice(0, i);
        if (i < text.length) later(step, 45);
        else later(function () { field.classList.remove('is-typing'); done(); }, 260);
      };
      later(step, 180);
    };

    var run = function () {
      running = true;
      stopAll();
      show(0);
      setCount(0);
      fields.forEach(function (field) { field.textContent = ''; field.classList.remove('is-typing'); });
      rows.forEach(function (row) { row.classList.remove('is-on'); });
      cursor.classList.remove('is-hidden');
      park();

      var index = 0;
      var finish = function () {
        show(5);
        park();
        later(function () { cursor.classList.add('is-hidden'); }, 450);
        rows.forEach(function (row, k) { later(function () { row.classList.add('is-on'); }, 700 + k * 380); });
        later(function () {
          if (visible) run();
          else { running = false; finalState(); }
        }, 700 + rows.length * 380 + 3800);
      };
      var next = function () {
        if (index >= steps.length) { finish(); return; }
        var step = steps[index];
        show(step.view);
        later(function () {
          var press = function () {
            var button = test.querySelector(step.click);
            moveTo(button);
            later(function () {
              click(button);
              later(function () {
                index += 1;
                setCount(index);
                next();
              }, 300);
            }, 760);
          };
          if (typeof step.type === 'number') {
            var field = fields[step.type];
            moveTo(field);
            later(function () { click(field); typeInto(field, texts[step.type], press); }, 760);
          } else {
            press();
          }
        }, 500);
      };
      later(next, 500);
    };

    test.classList.add('is-live');
    if (protocol) protocol.classList.add('is-live');
    finalState();

    var testObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visible = entry.isIntersecting;
        if (visible && !running) run();
        if (!visible && running) { stopAll(); running = false; finalState(); }
      });
    }, { threshold: 0.35 });
    testObserver.observe(test);
  }
})();
