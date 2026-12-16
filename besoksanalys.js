(() => {
  'use strict';
  if (location.origin !== 'https://aftal.se') return;
  const key = 'aftal.besoksanalys.v1';
  const lifetime = 90 * 86400000;
  const button = document.querySelector('[data-analysval]');
  const notice = document.querySelector('#analysval');
  const extra = notice?.querySelector('[data-extra]');
  if (!button || !extra) return;
  button.hidden = false;
  const blocked = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const read = () => {
    try {
      const choice = JSON.parse(localStorage.getItem(key));
      if (!choice) return null;
      const age = Date.now() - choice.at;
      if (age >= 0 && age < lifetime && typeof choice.ok === 'boolean') {
        // Ett tidigare ja till lokal analys ger aldrig rätt till externa uppslag.
        return {ok:choice.ok, external:choice.ok && choice.version === 2 && choice.external === true};
      }
      localStorage.removeItem(key);
    } catch {}
    return null;
  };
  let tracker = null;
  function apply(choice) {
    if (!choice?.ok || blocked()) {
      if (tracker) {
        tracker.dataset.spejaDisabled = '1';
        delete tracker.dataset.spejaExtra;
        tracker.remove();
        tracker = null;
      }
      return;
    }
    // Skicka aldrig en extra sidvisning när besökaren ändrar sitt val.
    if (window.spejaCounted) return;
    if (tracker) {
      if (!choice.external) delete tracker.dataset.spejaExtra;
      return;
    }
    tracker = document.createElement('script');
    tracker.async = true;
    tracker.referrerPolicy = 'no-referrer';
    tracker.crossOrigin = 'anonymous';
    if (choice.external) tracker.dataset.spejaExtra = 'ipapi';
    tracker.src = 'https://speja-besok.alebak1122.chatgpt.site/4d732cfc-f300-4a64-a83f-913ff3da0f71/s.js';
    document.head.appendChild(tracker);
  }
  function show() {
    const current = read();
    notice.querySelector('[data-lage]').textContent = blocked()
      ? 'Analys är avstängd enligt din webbläsares integritetsval.'
      : current === null ? '' : !current.ok ? 'Du har tackat nej till analys.'
      : current.external ? 'Du tillåter analys med extra uppslag.' : 'Du tillåter endast lokal analys.';
    extra.checked = !blocked() && current?.external === true;
    extra.disabled = blocked();
    notice.querySelector('[data-yes]').disabled = blocked();
    notice.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function close() {
    notice.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (reopened) button.focus({preventScroll:true});
  }
  let reopened = false;
  button.addEventListener('click', () => {
    reopened = true;
    show();
    notice.focus({preventScroll:true});
  });
  const choose = ok => {
    if (ok && blocked()) return;
    const choice = {ok, at:Date.now(), external:ok && extra.checked, version:2};
    try { localStorage.setItem(key, JSON.stringify(choice)); } catch {}
    close();
    apply(choice);
  };
  notice.querySelector('[data-no]').addEventListener('click', () => choose(false));
  notice.querySelector('[data-yes]').addEventListener('click', () => choose(true));
  notice.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    const choice = read();
    if (tracker) apply(choice);
    if (!notice.hidden) close();
  });
  const choice = read();
  if (choice?.ok) apply(choice);
  else if (choice === null && !blocked()) show();
})();
