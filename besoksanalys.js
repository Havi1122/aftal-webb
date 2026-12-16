(() => {
  'use strict';
  if (location.origin !== 'https://aftal.se') return;
  const key = 'aftal.besoksanalys.v1';
  const lifetime = 90 * 86400000;
  const button = document.querySelector('[data-analysval]');
  const notice = document.querySelector('#analysval');
  if (!button || !notice) return;
  button.hidden = false;
  const blocked = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const read = () => {
    try {
      const choice = JSON.parse(localStorage.getItem(key));
      const age = Date.now() - choice.at;
      if (age >= 0 && age < lifetime && typeof choice.ok === 'boolean') return choice.ok;
      localStorage.removeItem(key);
    } catch {}
    return null;
  };
  let loaded = false;
  function start() {
    if (loaded || blocked()) return;
    loaded = true;
    const tracker = document.createElement('script');
    tracker.async = true;
    tracker.referrerPolicy = 'no-referrer';
    tracker.crossOrigin = 'anonymous';
    tracker.src = 'https://speja-besok.alebak1122.chatgpt.site/4d732cfc-f300-4a64-a83f-913ff3da0f71/s.js';
    document.head.appendChild(tracker);
  }
  function show() {
    const current = read();
    notice.querySelector('[data-lage]').textContent = blocked()
      ? 'Analys är avstängd enligt din webbläsares integritetsval.'
      : current === null ? '' : current ? 'Ditt val just nu är att tillåta analys.' : 'Du har tackat nej till analys.';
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
    try { localStorage.setItem(key, JSON.stringify({ok, at:Date.now()})); } catch {}
    close();
    if (ok) start();
    else {
      const active = document.querySelector('script[src^="https://speja-besok.alebak1122.chatgpt.site/"]');
      if (active) { active.dataset.spejaDisabled = '1'; active.remove(); }
    }
  };
  notice.querySelector('[data-no]').addEventListener('click', () => choose(false));
  notice.querySelector('[data-yes]').addEventListener('click', () => choose(true));
  notice.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.addEventListener('storage', e => { if (e.key === key || !e.key) close(); });
  const choice = read();
  if (choice === true) start();
  else if (choice === null && !blocked()) show();
})();
