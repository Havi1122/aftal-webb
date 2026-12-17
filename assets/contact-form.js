/* Kontaktformuläret på /kontakt.
   Skickas till kontakt@aftal.se via FormSubmit (formsubmit.co). Utan JavaScript
   postas formuläret direkt dit och besökaren skickas tillbaka hit efteråt.

   Besökaren ska aldrig bli stående med en knapp som bara väntar. Dröjer kvittot
   från formulärtjänsten visas ett besked om att meddelandet är på väg. Kommer
   kvittot senare byts beskedet mot tackrutan, och blir det fel kommer formuläret
   tillbaka med texten kvar. */
(function () {
  'use strict';

  var form = document.querySelector('[data-contact-form]');
  if (!form) return;

  var success = document.querySelector('[data-success]');
  var pending = document.querySelector('[data-pending]');
  var statusEl = form.querySelector('[data-status]');
  var submitBtn = form.querySelector('[data-submit]');
  var topic = form.querySelector('[data-topic]');
  var endpoint = form.getAttribute('data-endpoint');
  var submitLabel = submitBtn ? submitBtn.textContent : '';
  var fallbackMail = 'kontakt@aftal.se';
  var SLOW_MS = 8000; // så länge väntar vi på kvittot innan beskedet visas
  var busy = false;

  function showSuccess(focus) {
    form.hidden = true;
    if (pending) pending.hidden = true;
    if (success) {
      success.hidden = false;
      if (focus) success.focus();
    }
  }

  // Meddelandet har gått iväg, men kvittot har inte kommit än.
  function showPending() {
    if (!pending) return false;
    form.hidden = true;
    pending.hidden = false;
    pending.focus();
    return true;
  }

  function showForm() {
    if (pending) pending.hidden = true;
    form.hidden = false;
  }

  // Tillbaka från FormSubmit utan JavaScript-läget, eller efter omladdning.
  if (/[?&]skickat=1/.test(window.location.search)) showSuccess(false);

  /* ---------- Ärendelistan följer vald roll ---------- */

  var groups = topic ? Array.prototype.map.call(topic.querySelectorAll('optgroup'), function (g) {
    return g.cloneNode(true);
  }) : [];

  function filterTopics(role) {
    if (!topic) return;
    var current = topic.value;
    while (topic.options.length > 1) topic.remove(1);
    Array.prototype.slice.call(topic.querySelectorAll('optgroup')).forEach(function (g) { g.remove(); });
    groups.forEach(function (g) {
      var r = g.getAttribute('data-role');
      if (!role || role === 'Annat' || r === 'alla' || r === role) topic.appendChild(g.cloneNode(true));
    });
    var stillThere = Array.prototype.some.call(topic.options, function (o) { return o.value === current; });
    topic.value = stillThere ? current : '';
  }

  form.addEventListener('change', function (event) {
    var t = event.target;
    if (t.name === 'Roll') {
      filterTopics(t.value);
      clearError(t);
    }
    if (t.matches('select, input[type="radio"]')) validateField(t);
  });

  /* ---------- Validering ---------- */

  function errorFor(field) {
    var ids = (field.closest('fieldset') && field.type === 'radio'
      ? field.closest('fieldset').getAttribute('aria-describedby')
      : field.getAttribute('aria-describedby')) || '';
    var found = null;
    ids.split(/\s+/).forEach(function (id) {
      var el = id && document.getElementById(id);
      if (el && el.classList.contains('field-error')) found = el;
    });
    return found;
  }

  function markTarget(field) {
    return field.type === 'radio' ? field.closest('fieldset') : field;
  }

  function clearError(field) {
    var err = errorFor(field);
    if (err) err.hidden = true;
    markTarget(field).removeAttribute('aria-invalid');
  }

  function validateField(field) {
    if (!field.willValidate) return true;
    var valid = field.type === 'radio'
      ? !!form.querySelector('input[name="' + field.name + '"]:checked')
      : field.checkValidity() && !(field.required && !field.value.trim());
    var err = errorFor(field);
    if (err) err.hidden = valid;
    if (valid) markTarget(field).removeAttribute('aria-invalid');
    else markTarget(field).setAttribute('aria-invalid', 'true');
    // Ta bort "fält behöver fyllas i" när allt är rättat.
    if (valid && statusEl && statusEl.classList.contains('is-error') && !form.querySelector('[aria-invalid="true"]')) setStatus('');
    return valid;
  }

  // Rätta felmarkeringar medan man skriver, men visa inga nya förrän man lämnat fältet.
  form.addEventListener('input', function (event) {
    var t = event.target;
    if (markTarget(t) && markTarget(t).getAttribute('aria-invalid') === 'true') validateField(t);
  });
  form.addEventListener('focusout', function (event) {
    var t = event.target;
    if (t.matches('input:not([type="radio"]):not([type="hidden"]), textarea') && t.value.trim()) validateField(t);
  });

  function validateAll() {
    var firstInvalid = null;
    var seenRadio = {};
    Array.prototype.forEach.call(form.elements, function (field) {
      if (!field.name || field.type === 'hidden' || field.name === '_honey' || !field.required) return;
      if (field.type === 'radio') {
        if (seenRadio[field.name]) return;
        seenRadio[field.name] = true;
      }
      if (!validateField(field) && !firstInvalid) firstInvalid = field;
    });
    return firstInvalid;
  }

  /* ---------- Skicka ---------- */

  function setStatus(text, isError) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('is-error', !!isError);
  }

  function setBusy(on) {
    busy = on;
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.textContent = on ? 'Skickar …' : submitLabel;
  }

  form.addEventListener('submit', function (event) {
    if (!window.fetch || !window.FormData || !endpoint) return; // låt webbläsaren posta som vanligt
    event.preventDefault();
    if (busy) return; // ett meddelande är redan på väg
    setStatus('');

    var firstInvalid = validateAll();
    if (firstInvalid) {
      setStatus('Några fält behöver fyllas i innan du kan skicka.', true);
      firstInvalid.focus();
      return;
    }

    // Botar fyller ofta i dolda fält. Låtsas att allt gick bra och skicka ingenting.
    var honey = form.querySelector('input[name="_honey"]');
    if (honey && honey.value) {
      showSuccess(true);
      return;
    }

    var payload = {};
    new FormData(form).forEach(function (value, key) {
      if (key !== '_next' && key !== '_honey') payload[key] = value;
    });
    payload._subject = 'Ny förfrågan via aftal.se: ' + (payload.Roll || '') + ', ' + (payload.Organisation || '');

    var settled = false; // kvitto eller fel har kommit
    var waited = false;  // beskedet om att kvittot dröjer har visats

    setBusy(true);
    var slowTimer = setTimeout(function () {
      if (settled) return;
      waited = showPending();
    }, SLOW_MS);

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true // anropet får gå klart även om besökaren lämnar sidan
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (!res.ok || String(body.success) !== 'true') {
            if (window.console) console.warn('Kontaktformulär: FormSubmit svarade', res.status, body);
            var refused = new Error(body.message || 'Fel vid sändning');
            refused.logged = true;
            throw refused;
          }
          return body;
        });
      })
      .then(function () {
        settled = true;
        clearTimeout(slowTimer);
        setBusy(false);
        form.reset();
        filterTopics('');
        showSuccess(true);
      }, function (err) {
        settled = true;
        clearTimeout(slowTimer);
        setBusy(false);
        if (window.console && !(err && err.logged)) console.warn('Kontaktformulär: anropet till FormSubmit misslyckades', err);
        if (waited) {
          // Vi har redan sagt att meddelandet är på väg. Nu vet vi inte om det kom fram:
          // visa formuläret igen med texten kvar, så att besökaren kan skicka om eller mejla.
          showForm();
          setStatus('Vi fick ingen bekräftelse på att meddelandet kom fram. Skicka gärna igen, eller mejla oss på ' + fallbackMail + '.', true);
          if (submitBtn) submitBtn.focus();
        } else {
          setStatus('Det gick inte att skicka just nu. Försök igen om en stund eller mejla oss på ' + fallbackMail + '.', true);
        }
      });
  });
})();
