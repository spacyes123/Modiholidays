/*
 * Modi Holidays GA4: Basic Consent Mode.
 * The first-party consent cookie lasts 180 days. No Google request or event is
 * created without a saved affirmative choice; storage failures fail closed.
 */
(() => {
  'use strict';
  if (window.__mhGa4Controller) return;
  const bootstrap = document.currentScript;
  const measurementId = bootstrap?.dataset.measurementId || '';
  if (!/^G-[A-Z0-9]{6,}$/.test(measurementId)) return;

  const EVENT_NAMES = new Set([
    'whatsapp_click', 'call_click', 'quote_request', 'itinerary_view',
    'holiday_search', 'custom_itinerary_click'
  ]);
  const CATEGORIES = new Set(['Domestic', 'International', 'Pilgrimage', 'Group']);
  const tourId = /^MH-\d{3}$/.test(bootstrap.dataset.tourId || '') ? bootstrap.dataset.tourId : '';
  const tourCategory = CATEGORIES.has(bootstrap.dataset.tourCategory || '') ? bootstrap.dataset.tourCategory : '';
  const tourDestination = (bootstrap.dataset.destination || '').slice(0, 70);
  const tourDuration = (bootstrap.dataset.tourDuration || '').slice(0, 40);
  const CONSENT_COOKIE = 'mh_analytics_consent';
  const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
  let enabled = false;
  let choice = readChoice();
  let loaded = false;
  let pageViewSent = false;
  let panel;
  let shadow;

  function readChoice() {
    try {
      const entry = document.cookie.split(';').map(part => part.trim())
        .find(part => part.startsWith(`${CONSENT_COOKIE}=`));
      const value = entry ? decodeURIComponent(entry.slice(CONSENT_COOKIE.length + 1)) : '';
      return value === 'accepted' || value === 'rejected' ? value : '';
    } catch { return ''; }
  }

  function storeChoice(value) {
    try {
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
      return readChoice() === value;
    } catch { return false; }
  }

  function clearAnalyticsCookies() {
    try {
      const names = document.cookie.split(';').map(item => item.trim().split('=')[0])
        .filter(name => /^_ga(?:_|$)|^_gid$|^_gat(?:_|$)/.test(name));
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      for (const name of names) {
        document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
        if (location.hostname === 'modiholidays.in' || location.hostname.endsWith('.modiholidays.in')) {
          document.cookie = `${name}=; Max-Age=0; Path=/; Domain=modiholidays.in; SameSite=Lax${secure}`;
        }
      }
    } catch { /* The consent denial still blocks subsequent app events. */ }
  }

  function cleanDestination(value) {
    const select = document.getElementById('holiday-destination');
    if (select && [...select.options].some(option => option.value === value)) return value.slice(0, 70);
    return value === tourDestination ? tourDestination : undefined;
  }

  function cleanCategory(value) {
    return CATEGORIES.has(value) ? value : undefined;
  }

  function cleanDuration(value) {
    if (!/^(?:\d{1,2}|\d{1,2}\+)$/.test(value)) return undefined;
    return Number.parseInt(value, 10) <= 30 ? value : undefined;
  }

  function cleanTourDuration(value) {
    return /^\d{1,2} Days? \/ \d{1,2} Nights?$/.test(value) ? value : undefined;
  }

  function sourceSection(element) {
    const section = element?.closest?.('section[id]');
    const raw = section?.id || (element?.closest?.('.mobile-contact') ? 'mobile-contact'
      : element?.closest?.('.whatsapp-float,.home-whatsapp-float') ? 'floating-contact' : '');
    return /^[a-z][a-z0-9-]{0,39}$/i.test(raw) ? raw : undefined;
  }

  function safeReferrer() {
    try { return document.referrer ? `${new URL(document.referrer).origin}/` : ''; }
    catch { return ''; }
  }

  function pageContext(element) {
    const params = {};
    const destination = cleanDestination(element?.closest?.('#holiday-search')
      ? document.getElementById('holiday-destination')?.value || '' : tourDestination);
    const category = cleanCategory(element?.closest?.('#holiday-search')
      ? document.getElementById('holiday-category')?.value || '' : tourCategory);
    const duration = cleanDuration(element?.closest?.('#holiday-search')
      ? document.getElementById('holiday-duration')?.value || '' : '');
    if (destination) params.destination = destination;
    if (category) params.tour_category = category;
    if (duration) params.requested_duration = duration;
    const actualDuration = cleanTourDuration(tourDuration);
    if (actualDuration) params.tour_duration = actualDuration;
    if (tourId) params.tour_id = tourId;
    const section = sourceSection(element);
    if (section) params.source_section = section;
    return params;
  }

  function loadTag() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied',
      ad_personalization: 'denied', wait_for_update: 0
    });
    window.gtag('consent', 'update', {
      analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    const googleTag = document.createElement('script');
    googleTag.async = true;
    googleTag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    googleTag.referrerPolicy = 'strict-origin-when-cross-origin';
    document.head.append(googleTag);
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: `${location.origin}${location.pathname}`,
      page_referrer: safeReferrer()
    });
    if (!pageViewSent) {
      pageViewSent = true;
      window.gtag('event', 'page_view', {
        page_location: `${location.origin}${location.pathname}`,
        page_referrer: safeReferrer(),
        page_title: document.title.slice(0, 100)
      });
      if (bootstrap.dataset.pageType === 'tour' && tourId) {
        emit('itinerary_view', pageContext(null));
      }
    }
  }

  function emit(name, raw = {}) {
    if (!enabled || !EVENT_NAMES.has(name) || typeof window.gtag !== 'function') return;
    const safe = {};
    const destination = cleanDestination(raw.destination || '');
    const category = cleanCategory(raw.tour_category || '');
    const duration = cleanDuration(raw.requested_duration || '');
    const actualDuration = cleanTourDuration(raw.tour_duration || '');
    const id = /^MH-\d{3}$/.test(raw.tour_id || '') ? raw.tour_id : '';
    const section = /^[a-z][a-z0-9-]{0,39}$/i.test(raw.source_section || '') ? raw.source_section : '';
    if (destination) safe.destination = destination;
    if (category) safe.tour_category = category;
    if (duration) safe.requested_duration = duration;
    if (actualDuration) safe.tour_duration = actualDuration;
    if (id) safe.tour_id = id;
    if (section) safe.source_section = section;
    window.gtag('event', name, safe);
  }

  function preferencesMarkup() {
    const root = document.createElement('div');
    root.setAttribute('data-mh-analytics-ui', '');
    shadow = root.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host{all:initial;font-family:Manrope,Arial,sans-serif;color:#252126}
        .panel{position:fixed;z-index:10000;left:16px;bottom:16px;width:min(390px,calc(100vw - 32px));box-sizing:border-box;background:#fffdf8;border:1px solid #cbb18b;border-radius:12px;padding:16px;box-shadow:0 8px 32px #0003;font:14px/1.5 Manrope,Arial,sans-serif}
        .panel[hidden]{display:none}.panel p{margin:0 0 12px}.panel a{color:#55234b;text-decoration:underline}
        .actions{display:flex;flex-wrap:wrap;gap:8px}.actions button{font:600 13px/1.3 Manrope,Arial,sans-serif;border:1px solid #55234b;border-radius:6px;padding:9px 12px;cursor:pointer;background:#fff;color:#55234b}
        .actions button:first-child{background:#55234b;color:white}.actions button:focus-visible,.manage:focus-visible{outline:3px solid #f39a24;outline-offset:3px}
        @media(max-width:700px){.panel{left:12px;bottom:calc(68px + env(safe-area-inset-bottom));width:calc(100vw - 24px);padding:13px}}
      </style>
      <aside class="panel" hidden role="region" aria-label="Optional analytics choices" aria-live="polite">
        <p class="message"></p><p><a href="/privacy">Read the Privacy Policy</a></p><div class="actions"></div>
      </aside>`;
    document.body.append(root);
    panel = shadow.querySelector('.panel');
    return root;
  }

  function showPreferences() {
    const message = shadow.querySelector('.message');
    const actions = shadow.querySelector('.actions');
    message.textContent = 'Optional analytics help us understand which pages and catalogue features are used. Google Analytics loads only after you accept and may use analytics cookies. We store your choice in a first-party preference cookie for 180 days. Form details, contact information and enquiry messages are not sent to Google.';
    actions.replaceChildren();
    if (enabled) {
      const keep = document.createElement('button');
      keep.type = 'button'; keep.textContent = 'Keep Analytics';
      keep.addEventListener('click', () => { panel.hidden = true; });
      const stop = document.createElement('button');
      stop.type = 'button'; stop.textContent = 'Reject Analytics';
      stop.addEventListener('click', revoke);
      actions.append(keep, stop);
    } else {
      const allow = document.createElement('button');
      allow.type = 'button'; allow.textContent = 'Accept Analytics';
      allow.addEventListener('click', () => {
        if (!storeChoice('accepted')) {
          choice = '';
          showStorageUnavailable();
          return;
        }
        choice = 'accepted';
        enabled = true;
        loadTag();
        panel.hidden = true;
      });
      const reject = document.createElement('button');
      reject.type = 'button'; reject.textContent = 'Reject Analytics';
      reject.addEventListener('click', () => {
        enabled = false;
        choice = storeChoice('rejected') ? 'rejected' : '';
        clearAnalyticsCookies();
        if (!choice) { showStorageUnavailable(true); return; }
        panel.hidden = true;
      });
      actions.append(allow, reject);
    }
    panel.hidden = false;
  }

  function showStorageUnavailable(rejected = false) {
    const message = shadow.querySelector('.message');
    const actions = shadow.querySelector('.actions');
    message.textContent = rejected
      ? 'Analytics remain off for this visit, but your browser could not save the preference. You can continue using the website.'
      : 'Your browser could not save this choice, so analytics will stay off. You can continue using the website without analytics.';
    actions.replaceChildren();
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = 'Continue without analytics';
    close.addEventListener('click', () => { panel.hidden = true; });
    actions.append(close);
    panel.hidden = false;
  }

  function revoke() {
    enabled = false;
    choice = storeChoice('rejected') ? 'rejected' : '';
    if (loaded && typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    }
    clearAnalyticsCookies();
    if (choice && loaded) {
      // Unload the already-consented Google tag immediately. The next page
      // reads the saved rejection and does not request or initialize Google.
      window.location.reload();
      return;
    }
    showPreferences();
    const message = shadow.querySelector('.message');
    message.textContent = choice
      ? 'Analytics are off. Your preference is saved for 180 days.'
      : 'Analytics are off for this visit, but your browser could not save the preference.';
    const actions = shadow.querySelector('.actions');
    actions.replaceChildren();
    const done = document.createElement('button');
    done.type = 'button'; done.textContent = 'Continue';
    done.addEventListener('click', () => { panel.hidden = true; });
    actions.append(done);
    panel.hidden = false;
  }

  preferencesMarkup();
  if (choice === 'accepted') {
    enabled = true;
    panel.hidden = true;
    loadTag();
  } else if (choice === 'rejected') {
    enabled = false;
    panel.hidden = true;
  } else {
    // Consent is opt-in from the footer only; never interrupt the first visit.
    enabled = false;
    panel.hidden = true;
  }
  document.addEventListener('click', event => {
    const preferences = event.target.closest?.('[data-analytics-preferences]');
    if (preferences) { event.preventDefault(); showPreferences(); return; }
    const element = event.target.closest?.('a');
    if (!element) return;
    const explicit = element.dataset.analyticsEvent;
    if (explicit === 'custom_itinerary_click') { emit(explicit, pageContext(element)); return; }
    const href = element.getAttribute('href') || '';
    if (/^https:\/\/wa\.me\/\d+(?:\?|$)/i.test(href)) { emit('whatsapp_click', pageContext(element)); return; }
    if (/^tel:/i.test(href)) { emit('call_click', pageContext(element)); return; }
    try {
      const target = new URL(href, location.href);
      if (target.origin === location.origin && target.pathname.replace(/\/$/, '').endsWith('/plan-my-holiday')) {
        emit('quote_request', pageContext(element));
      }
    } catch { /* Ignore malformed or non-web links. */ }
  }, true);

  document.addEventListener('submit', event => {
    if (event.target?.id !== 'catalogue-search' || event.target.tagName !== 'FORM') return;
    const values = pageContext(event.target);
    emit('holiday_search', values);
  }, true);

  let searchTimer;
  document.addEventListener('change', event => {
    const target = event.target;
    if (!target?.matches?.('#catalogue-destination,#catalogue-category,#catalogue-days')) return;
    const values = {
      destination: document.getElementById('catalogue-destination')?.value || '',
      tour_category: document.getElementById('catalogue-category')?.value || '',
      requested_duration: document.getElementById('catalogue-days')?.value || ''
    };
    const section = sourceSection(target);
    if (section) values.source_section = section;
    emit('holiday_search', values);
  }, true);
  document.addEventListener('input', event => {
    if (event.target?.id !== 'catalogue-search' || event.target.tagName !== 'INPUT') return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const values = {
        destination: document.getElementById('catalogue-destination')?.value || '',
        tour_category: document.getElementById('catalogue-category')?.value || '',
        requested_duration: document.getElementById('catalogue-days')?.value || ''
      };
      const section = sourceSection(event.target);
      if (section) values.source_section = section;
      emit('holiday_search', values);
    }, 700);
  }, true);

  const controller = {
    get enabled() { return enabled; },
    emit,
    revoke,
    open: showPreferences
  };
  window.__mhGa4Controller = controller;
})();
