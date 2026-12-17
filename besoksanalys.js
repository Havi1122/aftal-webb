(() => {
  'use strict';
  if (location.origin !== 'https://aftal.se') return;
  const key = 'aftal.besoksanalys.v1';
  const journeyKey = 'aftal.spejo.journey.v3';
  const lifetime = 90 * 86400000;
  const button = document.querySelector('[data-analysval]');
  const notice = document.querySelector('#analysval');
  const extra = notice?.querySelector('[data-extra]');
  if (!button || !extra) return;
  const status = notice.querySelector('[data-lage]');
  const yes = notice.querySelector('[data-yes]');
  const no = notice.querySelector('[data-no]');
  button.hidden = false;

  // Match a published document to its canonical path, never a submitted URL or 404.
  const areas = new Map([
    ['/', 'Startsida'], ['/for-bestallare', 'Beställare'],
    ['/for-leverantorer', 'Leverantörer'], ['/om-oss', 'Om oss'],
    ['/kontakt', 'Kontakt'], ['/kravexempel', 'Övrigt'], ['/integritetspolicy', 'Övrigt']
  ]);
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const path = [...areas.keys()].find(p => canonical === location.origin + p);
  const publicPage = () => path && !/^#!?\//.test(location.hash) &&
    [path, path === '/' ? '/index.html' : path + '.html', path === '/' ? '/' : path + '/'].includes(location.pathname);
  const testHash = () => ['#spejo-test', '#speja-test'].includes(location.hash);
  let test = testHash(), testSent = false, testMessage = '';
  const blocked = () => navigator.globalPrivacyControl === true ||
    [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(v => /^(1|yes)$/i.test(v));

  // v1 and v2 grants did not cover session grouping. Keep valid refusals.
  let fallback;
  function read() {
    try {
      const choice = fallback || JSON.parse(localStorage.getItem(key));
      if (!choice || typeof choice.ok !== 'boolean' || !Number.isSafeInteger(choice.at)) return null;
      const age = Date.now() - choice.at;
      if (age < 0 || age >= lifetime || (choice.ok && choice.version !== 3)) return null;
      return {ok:choice.ok, at:choice.at, external:choice.ok && choice.external === true};
    } catch { return null; }
  }
  const allowed = () => !blocked() && read()?.ok;
  const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, '0')).join('');
  function journey(grant) {
    // The local grant timestamp prevents reusing an earlier choice after a tab wakes up.
    try {
      const now = Date.now();
      let old;
      try { old = JSON.parse(sessionStorage.getItem(journeyKey)); } catch {}
      const valid = old && old.grant === grant && typeof old.k === 'string' && /^[a-f0-9]{32}$/.test(old.k) &&
        Number.isSafeInteger(old.b) && Number.isSafeInteger(old.t) && old.b <= old.t && old.t <= now &&
        now - old.b < 7200000 && now - old.t < 1800000;
      const group = {grant, k:valid ? old.k : randomKey(), b:valid ? old.b : now, t:now};
      sessionStorage.setItem(journeyKey, JSON.stringify(group));
      return group.k;
    } catch { return undefined; } // A single, ungrouped view when tab storage is unavailable.
  }
  function channel() {
    try {
      const host = new URL(document.referrer).hostname;
      if (host === location.hostname) return 'Internt';
      const sources = [
        ['Google', /(^|\.)google\.(com|se|nu|de|dk|fi|no|co\.uk)$/], ['Ecosia', /(^|\.)ecosia\.org$/],
        ['Bing', /(^|\.)bing\.com$/], ['DuckDuckGo', /(^|\.)duckduckgo\.com$/], ['Yahoo', /(^|\.)yahoo\.com$/],
        ['LinkedIn', /(^|\.)(linkedin\.com|lnkd\.in)$/], ['Facebook', /(^|\.)facebook\.com$/],
        ['Instagram', /(^|\.)instagram\.com$/], ['YouTube', /(^|\.)(youtube\.com|youtu\.be)$/],
        ['X', /(^|\.)(twitter\.com|x\.com|t\.co)$/]
      ];
      return sources.find(([,pattern]) => pattern.test(host))?.[0] || 'Annan webbplats';
    } catch { return 'Direkt eller okänt'; }
  }

  // Simple, credential-free POSTs. Only the original aggregate report may request ipapi.
  const post = (url, body) => fetch(url, {
    method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
    cache:'no-store', redirect:'error', body
  });
  const send = fields => post('https://spejo.se/api/visit-aftal', JSON.stringify({consent:true, path, ...fields}));
  const aggregate = (area, external) => post(
    'https://speja-besok.alebak1122.chatgpt.site/4d732cfc-f300-4a64-a83f-913ff3da0f71/view',
    area + (external ? '|ipapi' : '')
  );

  let view, pulse, since, measured = false, parked = false, restored = false;
  function pause() {
    clearInterval(pulse);
    since = undefined;
  }
  function stop() {
    pause();
    view = undefined;
    testSent = false;
    testMessage = '';
    try { sessionStorage.removeItem(journeyKey); } catch {}
  }
  function time(hide) {
    if (!view || since === undefined) return;
    if (!allowed() || !publicPage() || test || testHash()) return stop();
    const now = performance.now();
    view.ms += Math.max(0, now - since);
    const seconds = Math.min(3600, Math.floor(view.ms / 1000));
    if (seconds > view.seconds) {
      view.seconds = seconds;
      send({key:view.key, seconds}).catch(() => {});
    }
    if (hide || seconds >= 3600) pause();
    else since = now;
  }
  async function check(external) {
    if (testSent) return;
    const sent = Symbol();
    testSent = sent;
    testMessage = 'Test pågår. Ingen sidvisning räknas.';
    show();
    const ok = await Promise.all([send({test:true}), aggregate('Test', external)].map(
      result => result.then(r => r.status === 204, () => false)
    ));
    if (sent !== testSent || !allowed() || parked) return;
    testMessage = ok.every(Boolean) ? 'Test mottaget av båda rapporterna. Ingen sidvisning räknades.'
      : 'Kunde inte bekräfta testet för ' + (!ok[0] && !ok[1] ? 'någon av rapporterna' :
        !ok[0] ? 'besökshistoriken' : 'dagssummorna') + '. Ingen sidvisning räknades.';
    status.textContent = testMessage;
  }
  function start() {
    const choice = read();
    if (blocked() || !choice?.ok) return stop();
    if (!publicPage() || parked || document.visibilityState !== 'visible' || document.prerendering) return;
    if (test || testHash()) {
      test = true;
      pause();
      return check(choice.external);
    }
    if (!measured) {
      measured = true;
      view = {key:randomKey(), ms:0, seconds:0};
      send({key:view.key, channel:restored ? 'Internt' : channel(), journey:journey(choice.at)}).catch(() => {});
      aggregate(areas.get(path), choice.external).catch(() => {});
    }
    if (!view || since !== undefined || view.seconds >= 3600) return;
    since = performance.now();
    pulse = setInterval(() => time(document.visibilityState !== 'visible'), 30000);
  }

  let reopened = false;
  function show() {
    const current = read();
    status.textContent = blocked() ? 'Analys är avstängd enligt din webbläsares integritetsval.'
      : test ? testMessage || 'Testläge. Ingen sidvisning räknas.'
      : current === null ? '' : !current.ok ? 'Du har tackat nej till analys.'
      : current.external ? 'Du tillåter analys med extra uppslag.' : 'Du tillåter analys utan extra uppslag.';
    extra.checked = !blocked() && current?.external === true;
    extra.disabled = blocked();
    yes.disabled = blocked();
    yes.textContent = current?.ok && !blocked() ? 'Spara val' : 'Tillåt analys';
    no.textContent = current?.ok && !blocked() ? 'Återkalla' : 'Nej tack';
    notice.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function close() {
    notice.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (reopened) button.focus({preventScroll:true});
  }
  button.addEventListener('click', () => {
    reopened = true;
    show();
    notice.focus({preventScroll:true});
  });
  function choose(ok) {
    if (ok && blocked()) return;
    const previous = read();
    if (!ok || !previous?.ok) stop();
    const choice = {ok, at:ok && previous?.ok ? previous.at : Date.now(), external:ok && extra.checked, version:3};
    try {
      localStorage.setItem(key, JSON.stringify(choice));
      fallback = undefined;
    } catch {
      fallback = choice;
      try { localStorage.removeItem(key); } catch {}
    }
    close();
    if (ok) start();
  }
  no.addEventListener('click', () => choose(false));
  yes.addEventListener('click', () => choose(true));
  notice.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    fallback = undefined;
    if (!allowed()) stop();
    if (!notice.hidden) close();
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? start() : time(true));
  window.addEventListener('pagehide', () => {
    parked = true;
    time(true);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      pause();
      view = undefined;
      measured = false;
      parked = false;
      restored = true;
      if (!allowed() && !notice.hidden) close();
    }
    start();
  });
  window.addEventListener('hashchange', () => {
    if (testHash() && !test) {
      test = true;
      pause();
      if (allowed()) start();
      else if (!blocked()) show();
    }
  });
  if (allowed()) start();
  else if (blocked() || read()?.ok === false) stop();
  else if (publicPage()) show();
})();
