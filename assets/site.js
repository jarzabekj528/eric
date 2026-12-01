
  /* ── Mobile menu toggle ── */
  (function () {
    var toggle = document.querySelector('.nav__toggle');
    var menu = document.getElementById('mobile-menu');
    if (toggle && menu) {
      toggle.addEventListener('click', function () {
        var open = document.body.classList.toggle('menu-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      });
      // close menu when a link is tapped
      menu.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () {
          document.body.classList.remove('menu-open');
          toggle.setAttribute('aria-expanded', 'false');
          toggle.setAttribute('aria-label', 'Open menu');
        });
      });
    }
  })();

  /* ── Project Starter quiz ── */
  (function () {
    var form = document.getElementById('estimate-form');
    if (!form) return;

    var steps = form.querySelectorAll('.quiz-step');
    var backBtn = form.querySelector('.quiz__back');
    var stepNum = document.getElementById('quiz-step-num');
    var dots = form.querySelectorAll('.quiz__dot');
    var projectInput = document.getElementById('quiz-project-type');
    var widgetContainer = document.getElementById('estimate-turnstile');
    var turnstileReady;
    var current = 1;

    function loadTurnstile() {
      if (!turnstileReady) {
        turnstileReady = fetch(form.action)
          .then(function (response) {
            if (!response.ok) throw new Error('Verification unavailable');
            return response.json();
          })
          .then(function (config) {
            if (!config.siteKey) throw new Error('Verification unavailable');
            if (window.turnstile) return config.siteKey;
            return new Promise(function (resolve, reject) {
              var script = document.createElement('script');
              var timeout = window.setTimeout(fail, 15000);
              function fail() {
                window.clearTimeout(timeout);
                script.remove();
                reject(new Error('Verification unavailable'));
              }
              script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
              script.onload = function () {
                if (!window.turnstile) return fail();
                window.clearTimeout(timeout);
                resolve(config.siteKey);
              };
              script.onerror = fail;
              document.head.appendChild(script);
            });
          })
          .catch(function (error) {
            turnstileReady = undefined;
            throw error;
          });
      }
      return turnstileReady;
    }

    async function verifyVisitor() {
      var siteKey = await loadTurnstile();
      var widget;
      var timeout;
      try {
        return await new Promise(function (resolve, reject) {
          function fail() { reject(new Error('Verification failed')); }
          timeout = window.setTimeout(fail, 120000);
          widget = window.turnstile.render(widgetContainer, {
            sitekey: siteKey,
            action: 'estimate_request',
            appearance: 'interaction-only',
            size: 'flexible',
            'response-field': false,
            callback: resolve,
            'error-callback': fail,
            'timeout-callback': fail,
          });
        });
      } finally {
        window.clearTimeout(timeout);
        if (widget !== undefined) window.turnstile.remove(widget);
      }
    }

    function showStep(n) {
      current = n;
      steps.forEach(function (step) {
        var num = parseInt(step.getAttribute('data-step'), 10);
        step.hidden = num !== n;
        step.classList.toggle('is-active', num === n);
      });
      if (stepNum) stepNum.textContent = String(n);
      dots.forEach(function (dot, i) {
        dot.classList.toggle('is-active', i < n);
        dot.classList.toggle('is-current', i === n - 1);
      });
      if (backBtn) backBtn.hidden = n === 1;
      if (n === 3) loadTurnstile().catch(function () {});
      if (n > 1) {
        var active = form.querySelector('.quiz-step[data-step="' + n + '"]');
        var focusEl = active && active.querySelector('input, button.quiz__next, .form__submit');
        if (focusEl) focusEl.focus();
      }
    }

    var otherWrap = document.getElementById('quiz-other');
    var otherInput = document.getElementById('f-other');

    form.querySelectorAll('.quiz__choice').forEach(function (btn) {
      btn.addEventListener('click', function () {
        form.querySelectorAll('.quiz__choice').forEach(function (choice) {
          choice.classList.remove('is-selected');
        });
        btn.classList.add('is-selected');
        var value = btn.getAttribute('data-value') || '';
        if (projectInput) projectInput.value = value;

        if (value === 'Other') {
          if (otherWrap) {
            otherWrap.hidden = false;
            window.setTimeout(function () { if (otherInput) otherInput.focus(); }, 180);
          }
          if (otherInput) otherInput.required = true;
          return;
        }

        if (otherWrap) otherWrap.hidden = true;
        if (otherInput) { otherInput.required = false; otherInput.value = ''; }
        window.setTimeout(function () { showStep(2); }, 180);
      });
    });

    var zipNextBtn = form.querySelector('.quiz-step[data-step="2"] .quiz__next');
    if (zipNextBtn) {
      zipNextBtn.addEventListener('click', function () {
        var zip = form.querySelector('#f-zip');
        if (zip && zip.checkValidity()) showStep(3);
        else if (zip) zip.reportValidity();
      });
    }

    var otherNextBtn = form.querySelector('.quiz__other-next');
    if (otherNextBtn) {
      otherNextBtn.addEventListener('click', function () {
        if (otherInput && otherInput.checkValidity()) showStep(2);
        else if (otherInput) otherInput.reportValidity();
      });
    }

    if (backBtn) {
      backBtn.addEventListener('click', function () {
        if (current > 1) showStep(current - 1);
      });
    }

    var zipInput = form.querySelector('#f-zip');
    if (zipInput) {
      zipInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (zipInput.checkValidity()) showStep(3);
          else zipInput.reportValidity();
        }
      });
    }

    if (otherInput) {
      otherInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (otherInput.checkValidity()) showStep(2);
          else otherInput.reportValidity();
        }
      });
    }

    // Reveal + prefill the GHL booking calendar once the lead has submitted the form.
    function revealCalendar() {
      var schedule = document.getElementById('schedule');
      if (!schedule) return;
      schedule.hidden = false;
      if (!document.getElementById('booking-embed-script')) {
        var embed = document.createElement('script');
        embed.id = 'booking-embed-script';
        embed.src = 'https://link.msgsndr.com/js/form_embed.js';
        embed.async = true;
        document.body.appendChild(embed);
      }
      var frame = document.getElementById('CMZB4BRAukTYZCgDlWkY_1783527958611');
      if (frame) {
        var val = function (id) {
          var el = form.querySelector(id);
          return el && el.value ? el.value.trim() : '';
        };
        var nameParts = val('#f-name').split(/\s+/);
        var params = [];
        var first = nameParts.shift() || '';
        var last = nameParts.join(' ');
        if (first) params.push('first_name=' + encodeURIComponent(first));
        if (last) params.push('last_name=' + encodeURIComponent(last));
        var phone = val('#f-phone');
        var email = val('#f-email');
        if (phone) params.push('phone=' + encodeURIComponent(phone));
        if (email) params.push('email=' + encodeURIComponent(email));
        var base = 'https://api.leadconnectorhq.com/widget/booking/CMZB4BRAukTYZCgDlWkY';
        frame.src = base + (params.length ? '?' + params.join('&') : '');
      }
    }

    form.noValidate = true;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (current < 3) {
        var activeStep = form.querySelector('.quiz-step[data-step="' + current + '"]');
        var next = activeStep && activeStep.querySelector('.quiz__next, .quiz__other-next');
        if (next) next.click();
        return;
      }
      var invalid = Array.from(form.querySelectorAll('input')).find(function (input) { return !input.checkValidity(); });
      if (invalid) {
        var invalidStep = invalid.closest('.quiz-step');
        if (invalidStep) showStep(Number(invalidStep.dataset.step));
        invalid.reportValidity();
        return;
      }
      if (!projectInput || !projectInput.value) {
        showStep(1);
        return;
      }
      var btn = form.querySelector('.form__submit');
      if (btn.disabled || form.classList.contains('is-sent')) return;
      var original = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Verifying…';
      form.classList.remove('has-error');
      var body = new FormData(form);
      try {
        body.set('cf-turnstile-response', await verifyVisitor());
        btn.textContent = 'Sending…';
        var response = await fetch(form.action, {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: body,
        });
        var result = await response.json();
        if (response.ok && result.ok) {
          form.classList.add('is-sent');
          revealCalendar();
          // Send the lead straight to the booking step, not the thank-you message.
          var scheduleEl = document.getElementById('schedule');
          window.requestAnimationFrame(function () {
            (scheduleEl || form).scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        } else {
          form.classList.add('has-error');
        }
      } catch (error) {
        form.classList.add('has-error');
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  })();
/* Finished-work filters and a keyboard/touch photo viewer. Links work without JS. */
(function () {
  var gallery = document.querySelector('.work-gallery');
  var filter = 'all';
  var expanded = false;
  var cards = gallery ? Array.from(gallery.querySelectorAll('.work-card')) : [];
  var filters = gallery ? Array.from(gallery.querySelectorAll('[data-filter]')) : [];
  var more = gallery && gallery.querySelector('.work-more');
  var moreButton = more && more.querySelector('button');
  var status = gallery && gallery.querySelector('.work-status');

  function matches(card) {
    return filter === 'all' || card.dataset.category.split(' ').includes(filter);
  }
  function renderGallery() {
    var matching = cards.filter(matches);
    var limit = filter === 'all' && !expanded ? 6 : matching.length;
    cards.forEach(function (card) { card.hidden = !matching.includes(card) || matching.indexOf(card) >= limit; });
    filters.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.filter === filter)); });
    status.textContent = 'Showing ' + Math.min(limit, matching.length) + ' of ' + matching.length + ' photos';
    more.hidden = filter !== 'all' || expanded;
    moreButton.setAttribute('aria-expanded', String(expanded));
  }
  if (gallery) {
    gallery.querySelector('.work-toolbar').hidden = false;
    filters.forEach(function (button) {
      button.addEventListener('click', function () { filter = button.dataset.filter; renderGallery(); });
    });
    moreButton.addEventListener('click', function () {
      expanded = true;
      renderGallery();
      cards[6].querySelector('[data-photo]').focus({ preventScroll: true });
    });
    renderGallery();
  }

  var viewer = document.querySelector('.photo-viewer');
  if (!viewer || typeof viewer.showModal !== 'function') return;
  var viewerImage = viewer.querySelector('.photo-viewer__image');
  var title = viewer.querySelector('#photo-title');
  var project = viewer.querySelector('.photo-viewer__project');
  var projectLink = viewer.querySelector('.photo-viewer__project-link');
  var position = viewer.querySelector('#photo-position');
  var activePhotos = [];
  var current = 0;
  var opener;

  function showPhoto(index) {
    current = (index + activePhotos.length) % activePhotos.length;
    var link = activePhotos[current];
    var image = link.querySelector('img');
    var reviewUrl = link.closest('[data-photo-group]').dataset.reviewUrl;
    viewerImage.src = link.href;
    viewerImage.alt = link.dataset.alt || (image ? image.alt : '');
    title.textContent = link.dataset.title;
    project.textContent = link.dataset.project;
    projectLink.href = reviewUrl || link.dataset.projectUrl;
    projectLink.textContent = reviewUrl ? 'Read this review on Google' : 'View this project';
    if (reviewUrl) {
      projectLink.target = '_blank';
      projectLink.rel = 'noopener noreferrer';
    } else {
      projectLink.removeAttribute('target');
      projectLink.removeAttribute('rel');
    }
    projectLink.hidden = !reviewUrl && location.pathname === link.dataset.projectUrl;
    position.textContent = (current + 1) + ' / ' + activePhotos.length;
  }
  document.querySelectorAll('[data-photo]').forEach(function (link) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      var group = link.closest('[data-photo-group]');
      activePhotos = Array.from(group.querySelectorAll('[data-photo]')).filter(function (photo) {
        return group.dataset.photoGroup !== 'finished' || matches(photo.closest('.work-card'));
      });
      showPhoto(activePhotos.indexOf(link));
      viewer.showModal();
      document.body.classList.add('photo-viewer-open');
    });
  });
  viewer.querySelector('.photo-viewer__close').addEventListener('click', function () { viewer.close(); });
  viewer.querySelector('[data-photo-prev]').addEventListener('click', function () { showPhoto(current - 1); });
  viewer.querySelector('[data-photo-next]').addEventListener('click', function () { showPhoto(current + 1); });
  viewer.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  viewer.addEventListener('click', function (event) {
    if (event.target !== viewer) return;
    var rect = viewer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
  });
  viewer.addEventListener('close', function () {
    document.body.classList.remove('photo-viewer-open');
    viewerImage.removeAttribute('src');
    if (opener) opener.focus({ preventScroll: true });
  });
  var touchStart;
  viewerImage.addEventListener('touchstart', function (event) {
    touchStart = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  viewerImage.addEventListener('touchend', function (event) {
    if (!touchStart || !event.changedTouches.length) return;
    var dx = event.changedTouches[0].clientX - touchStart.x;
    var dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) showPhoto(current + (dx < 0 ? 1 : -1));
    touchStart = null;
  }, { passive: true });
  viewerImage.addEventListener('touchcancel', function () { touchStart = null; }, { passive: true });
})();
