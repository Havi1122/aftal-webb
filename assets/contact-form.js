/* Kontaktformuläret på /kontakt.
   Skickas till kontakt@aftal.se via FormSubmit (formsubmit.co). Utan JavaScript
   postas formuläret direkt dit och besökaren skickas tillbaka hit efteråt. */
(function () {
  'use strict';

  var form = document.querySelector('[data-contact-form]');
  if (!form) return;

  var success = document.querySelector('[data-success]');
  var statusEl = form.querySelector('[data-status]');
  var submitBtn = form.querySelector('[data-submit]');
  var topic = form.querySelector('[data-topic]');
  var endpoint = form.getAttribute('data-endpoint');
  var submitLabel = submitBtn ? submitBtn.textContent : '';
  var fallbackMail = 'kontakt@aftal.se';

  function showSuccess(focus) {
    form.hidden = true;
    if (success) {
      success.hidden = false;
      if (focus) success.focus();
    }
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

  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? 'Skickar …' : submitLabel;
  }

  form.addEventListener('submit', function (event) {
    if (!window.fetch || !window.FormData || !endpoint) return; // låt webbläsaren posta som vanligt
    event.preventDefault();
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

    setBusy(true);
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (!res.ok || String(body.success) !== 'true') {
            if (window.console) console.warn('Kontaktformulär: FormSubmit svarade', res.status, body);
            throw new Error(body.message || 'Fel vid sändning');
          }
          return body;
        });
      })
      .then(function () {
        form.reset();
        filterTopics('');
        showSuccess(true);
      })
      .catch(function () {
        setStatus('Det gick inte att skicka just nu. Försök igen om en stund eller mejla oss på ' + fallbackMail + '.', true);
      })
      .then(function () { setBusy(false); });
  });
})();
