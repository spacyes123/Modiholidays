'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const { POLICY_FILES, evaluatePolicyApproval, sha256File } = require('./legal-policy-approval.cjs');

const root = path.resolve(__dirname, '..');
const dist = process.env.MH_PUBLIC_ARTIFACT_DIR || path.join(root, 'dist');
const measurementId = 'G-ZVD0HEJK06';
const approvedHashes = {
  'privacy.html': '45474b306e2ea53af36829e1e5f2ebf7e281635b9d0025f1dec758a49608e913',
  'terms.html': '2fefd0d88a23002de53c88fe4ec5a8322489eee75dc4890eead38923cde27419',
  'cancellation.html': '40f8372ef7cdaf71e50501c7e18362f36dd1a70224df7ceecd88e94fe50a495f'
};

function sitemapPages() {
  const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => {
    const url = new URL(match[1]);
    const rel = url.pathname === '/' ? 'index.html' : `${decodeURIComponent(url.pathname.slice(1))}.html`;
    return { url, rel, html: fs.readFileSync(path.join(dist, rel), 'utf8') };
  });
}

test('GA4 bootstrap appears exactly once on every indexable sitemap page and nowhere else', () => {
  assert.ok(fs.existsSync(dist), 'build the Cloudflare artifact before analytics tests');
  const pages = sitemapPages();
  assert.equal(pages.length, 153, 'approved public sitemap currently contains 153 URLs');
  for (const { url, html } of pages) {
    assert.equal([...html.matchAll(/src=["']\/assets\/ga4-consent\.js["']/gi)].length, 1, url.href);
    assert.equal([...html.matchAll(/data-measurement-id=["']G-ZVD0HEJK06["']/g)].length, 1, url.href);
    assert.match(html, /data-analytics-preferences/, `privacy choice control missing: ${url.href}`);
    assert.match(html, /Cookie Preferences/, `footer preference label missing: ${url.href}`);
    assert.doesNotMatch(html, /googletagmanager\.com\/gtag\/js|google-analytics\.com/, `unconsented external tag in HTML: ${url.href}`);
    assert.doesNotMatch(html.match(/<meta\s+name=["']robots["'][^>]*>/i)?.[0] || '', /noindex/i, `sitemap page should be indexable: ${url.href}`);
  }
  const source = fs.readFileSync(path.join(dist, 'assets/ga4-consent.js'), 'utf8');
  assert.match(pages[0].html, /data-measurement-id=["']G-ZVD0HEJK06["']/);
  assert.doesNotMatch(source, /localStorage|sessionStorage/);
  assert.match(source, /mh_analytics_consent/);
  assert.match(source, /Max-Age=\$\{CONSENT_MAX_AGE\}/);
  assert.match(source, /CONSENT_MAX_AGE\s*=\s*60\s*\*\s*60\s*\*\s*24\s*\*\s*180/);
  const allHtml = fs.readdirSync(dist, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.html'))
    .map(entry => fs.readFileSync(path.join(dist, entry.name), 'utf8'));
  for (const html of allHtml) {
    const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)/i)?.[1];
    if (!canonical) assert.doesNotMatch(html, /src=["']\/assets\/ga4-consent\.js["']/i, 'noncanonical utility pages are not instrumented');
  }
});

test('approved GA4 Privacy Policy wording and exact policy hashes are recorded', () => {
  const approval = evaluatePolicyApproval(root);
  assert.equal(approval.approved, true);
  for (const page of POLICY_FILES) assert.equal(sha256File(path.join(root, 'owner-review-legal', 'publication-staging', page)), approvedHashes[page], page);
  const privacy = fs.readFileSync(path.join(root, 'owner-review-legal', 'publication-staging', 'privacy.html'), 'utf8');
  assert.match(privacy, /We configure Google Analytics 4 to avoid automatic collection of outbound-link clicks, form interactions and site-search terms\./);
  assert.match(privacy, /Our Google Analytics 4 property is configured with a 14-month retention period for event-level and user-level data\./);
  assert.match(privacy, /This revision takes effect on the date it is first published on modiholidays\.in\./);
  assert.doesNotMatch(privacy, /does not use analytics or advertising scripts|does not include analytics or advertising scripts or code that sets browser cookies or uses local storage/i);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'owner-review-legal', 'publication-staging', 'approval.json'), 'utf8'));
  assert.equal(manifest.revisionApprovalEvidence[0].document, 'privacy.html');
  assert.equal(manifest.revisionApprovalEvidence[0].sha256, approvedHashes['privacy.html']);
  assert.equal(manifest.documentEffectiveDates['privacy.html'], 'The date this revision is first published on modiholidays.in');
});

function fakeElement(shadow, panel, message, actions) {
  return {
    hidden: false, children: [], listeners: {}, dataset: {},
    setAttribute() {}, addEventListener(name, fn) { this.listeners[name] = fn; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    attachShadow() { return shadow; },
    querySelector(selector) { return selector === '.panel' ? panel : selector === '.message' ? message : actions; }
  };
}

function harness({ cookieWritable = true, initialCookie = '', protocol = 'https:' } = {}) {
  const listeners = {};
  const appendedScripts = [];
  const elements = new Map();
  const panel = { hidden: false };
  const message = { textContent: '' };
  const actions = { children: [], replaceChildren(...items) { this.children = items; }, append(...items) { this.children.push(...items); } };
  const shadow = { innerHTML: '', querySelector(selector) { return selector === '.panel' ? panel : selector === '.message' ? message : actions; } };
  const cookies = new Map();
  const cookieWrites = [];
  if (initialCookie) {
    const [name, value] = initialCookie.split('=');
    cookies.set(name, value);
  }
  const googleScript = () => ({ dataset: {}, setAttribute() {}, addEventListener(name, fn) { this.listeners ||= {}; this.listeners[name] = fn; } });
  const currentScript = { dataset: {
    measurementId, pageType: 'tour', tourId: 'MH-001', destination: 'Kashmir',
    tourCategory: 'Domestic', tourDuration: '7 Days / 6 Nights'
  } };
  const doc = {
    currentScript, title: 'Kashmir Family Discovery | Modi Holidays',
    referrer: 'https://search.example/search?q=private%40example.com',
    head: { append(node) { appendedScripts.push(node); } },
    body: { append(node) { elements.set('ui', node); } },
    createElement(tag) { return tag === 'div' ? fakeElement(shadow, panel, message, actions) : googleScript(); },
    getElementById(id) {
      if (id === 'holiday-destination') return { options: [{ value: '' }, { value: 'Delhi & Agra' }], value: 'Delhi & Agra' };
      if (id === 'holiday-category') return { value: 'Domestic' };
      if (id === 'holiday-duration') return { value: '7' };
      return null;
    },
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn); }
  };
  Object.defineProperty(doc, 'cookie', {
    get() {
      if (!cookieWritable) throw new Error('cookies unavailable');
      return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    },
    set(value) {
      if (!cookieWritable) throw new Error('cookies unavailable');
      cookieWrites.push(value);
      const [pair, ...attributes] = value.split(';');
      const [name, cookieValue] = pair.trim().split('=');
      if (/Max-Age=0/i.test(attributes.join(';'))) cookies.delete(name);
      else cookies.set(name, cookieValue);
    }
  });
  const win = { dataLayer: [], reloads: 0, location: { origin: `${protocol}//modiholidays.in`, protocol, hostname: 'modiholidays.in', pathname: '/tours/kashmir-family-discovery-mh-001', href: `${protocol}//modiholidays.in/tours/kashmir-family-discovery-mh-001?email=private@example.com`, reload() { win.reloads += 1; } } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/ga4-consent.js'), 'utf8'), {
    window: win, document: doc, location: win.location, URL, encodeURIComponent,
    setTimeout, clearTimeout, Date, Set, Number, String, RegExp
  });
  return { win, doc, listeners, appendedScripts, elements, actions, message, panel, cookies, cookieWrites };
}

function openCookiePreferences(harnessState) {
  const link = { dataset: { analyticsPreferences: '' } };
  const event = {
    target: { closest: selector => selector === '[data-analytics-preferences]' ? link : null },
    prevented: false,
    preventDefault() { this.prevented = true; }
  };
  for (const listener of harnessState.listeners.click || []) listener(event);
  assert.equal(event.prevented, true, 'footer Cookie Preferences opens the privacy controls without navigation');
}

test('GA4 is blocked before explicit consent, persists choices for 180 days, sends one page_view after opt-in, and allowlists non-PII parameters', () => {
  const { win, doc, listeners, appendedScripts, elements, actions, message, panel, cookies, cookieWrites } = harness();
  assert.equal(appendedScripts.length, 0, 'no Google request before a choice');
  assert.equal(win.dataLayer.length, 0, 'no pre-consent event queue');
  assert.equal(panel.hidden, true, 'no automatic popup on the initial visit');
  assert.equal(actions.children.length, 0, 'consent choices wait for the visitor to open footer preferences');
  const ui = elements.get('ui');
  assert.ok(ui);
  openCookiePreferences({ listeners });
  assert.equal(panel.hidden, false, 'the visitor can open choices from Cookie Preferences');
  assert.match(message.textContent, /loads only after you accept/i);
  assert.match(message.textContent, /not sent to Google/i);
  assert.match(message.textContent, /180 days/);
  const initialReject = actions.children.find(button => button.textContent === 'Reject Analytics');
  initialReject.listeners.click();
  assert.equal(appendedScripts.length, 0, 'rejecting analytics still makes no Google request');
  assert.equal(cookies.get('mh_analytics_consent'), 'rejected');
  assert.match(cookieWrites[0], /Max-Age=15552000; Path=\/; SameSite=Lax; Secure/);
  openCookiePreferences({ listeners });
  const accept = actions.children.find(button => button.textContent === 'Accept Analytics');
  accept.listeners.click();
  assert.equal(appendedScripts.length, 1);
  assert.equal(cookies.get('mh_analytics_consent'), 'accepted');
  assert.match(cookieWrites.find(value => value.startsWith('mh_analytics_consent=accepted')), /Secure/);
  assert.match(doc.cookie, /mh_analytics_consent=accepted/);
  assert.match(appendedScripts[0].src, /G-ZVD0HEJK06/);
  const queued = win.dataLayer.map(args => [...args]);
  const pageViews = queued.filter(args => args[0] === 'event' && args[1] === 'page_view');
  const itineraryViews = queued.filter(args => args[0] === 'event' && args[1] === 'itinerary_view');
  assert.equal(pageViews.length, 1);
  assert.equal(itineraryViews.length, 1);
  assert.equal(pageViews[0][2].page_location, 'https://modiholidays.in/tours/kashmir-family-discovery-mh-001');
  assert.equal(pageViews[0][2].page_referrer, 'https://search.example/');
  assert.doesNotMatch(pageViews[0][2].page_location, /email=|\?/);
  assert.equal(itineraryViews[0][2].tour_id, 'MH-001');
  assert.equal(itineraryViews[0][2].destination, 'Kashmir');
  assert.equal(itineraryViews[0][2].tour_category, 'Domestic');
  assert.equal(itineraryViews[0][2].tour_duration, '7 Days / 6 Nights');
  win.__mhGa4Controller.emit('quote_request', {
    destination: 'Delhi & Agra', tour_category: 'Domestic', requested_duration: '7',
    tour_id: 'MH-007', source_section: 'holiday-search', name: 'Private Name',
    email: 'private@example.com', phone: '+91 9000000000', message: 'private free text'
  });
  const quote = win.dataLayer.map(args => [...args]).find(args => args[0] === 'event' && args[1] === 'quote_request');
  assert.ok(quote);
  assert.deepEqual(Object.keys(quote[2]).sort(), ['destination', 'requested_duration', 'source_section', 'tour_category', 'tour_id'].sort());
  assert.doesNotMatch(JSON.stringify(quote), /Private Name|private@example\.com|9000000000|private free text/);
  win.dataLayer = [];
  const searchForm = { id: 'catalogue-search', tagName: 'FORM', closest: selector => selector === '#holiday-search' ? {} : null };
  for (const fn of listeners.submit) fn({ target: searchForm });
  const searchEvent = [...win.dataLayer].map(args => [...args]).find(args => args[0] === 'event' && args[1] === 'holiday_search');
  assert.ok(searchEvent);
  assert.equal(searchEvent[2].destination, 'Delhi & Agra');
  assert.equal(searchEvent[2].requested_duration, '7');
  win.__mhGa4Controller.emit('holiday_search', { destination: 'private@example.com', tour_category: 'Jane Doe', requested_duration: 'Call me' });
  const last = [...win.dataLayer].at(-1);
  assert.deepEqual(Object.keys(last[2]), []);
  win.dataLayer = [];
  function clickLink({ href, analyticsEvent, section = 'contact' }) {
    const link = { dataset: { analyticsEvent }, getAttribute: name => name === 'href' ? href : null,
      closest: selector => selector === 'section[id]' ? { id: section } : null };
    const event = { target: { closest: selector => selector === 'a' ? link : null }, preventDefault() {} };
    for (const fn of listeners.click) fn(event);
  }
  clickLink({ href: 'https://wa.me/917666018401?text=Name%3A%20Private%20Name%20phone%209000000000', section: 'package-aside' });
  clickLink({ href: 'https://wa.me/917666018401?text=Hello', section: 'floating-contact' });
  clickLink({ href: 'https://wa.me/917666018401?text=Hello', section: 'mobile-contact' });
  clickLink({ href: 'tel:+917666018401', section: 'mobile-contact' });
  clickLink({ href: '/plan-my-holiday?destination=private%40example.com', section: 'header' });
  clickLink({ href: 'https://wa.me/917666018401?text=Private%20enquiry', analyticsEvent: 'custom_itinerary_click', section: 'holiday-search' });
  const eventQueue = win.dataLayer.map(args => [...args]).filter(args => args[0] === 'event');
  for (const name of ['call_click', 'quote_request', 'custom_itinerary_click']) {
    assert.equal(eventQueue.filter(args => args[1] === name).length, 1, `${name} should fire exactly once`);
  }
  const whatsappEvents = eventQueue.filter(args => args[1] === 'whatsapp_click');
  assert.equal(whatsappEvents.length, 3, 'package, desktop floating, and mobile sticky WhatsApp actions each fire once');
  assert.deepEqual(whatsappEvents.map(args => args[2].source_section), ['package-aside', 'floating-contact', 'mobile-contact']);
  assert.doesNotMatch(JSON.stringify(eventQueue), /Private Name|private@example\.com|9000000000|Private%20enquiry/);
  win.__mhGa4Controller.open();
  const keep = actions.children.find(button => button.textContent === 'Keep Analytics');
  assert.ok(keep, 'Cookie Preferences can retain the current accepted choice');
  keep.listeners.click();
  assert.equal(panel.hidden, true);
  win.__mhGa4Controller.open();
  cookies.set('_ga', 'test-analytics-cookie');
  const stop = actions.children.find(button => button.textContent === 'Reject Analytics');
  stop.listeners.click();
  assert.equal(win.__mhGa4Controller.enabled, false);
  assert.equal(cookies.get('mh_analytics_consent'), 'rejected');
  assert.equal(cookies.has('_ga'), false, 'withdrawal clears first-party GA cookies');
  assert.equal(win.reloads, 1, 'withdrawal unloads the already-loaded tag immediately');
  const updates = [...win.dataLayer].filter(args => args[0] === 'consent' && args[1] === 'update');
  assert.equal(updates.length, 1, 'withdrawal after opt-in is reflected');
  assert.equal(updates[0][2].analytics_storage, 'denied');
  const eventCountAfterWithdrawal = win.dataLayer.filter(args => args[0] === 'event').length;
  win.__mhGa4Controller.emit('whatsapp_click', { destination: 'Kashmir' });
  assert.equal(win.dataLayer.filter(args => args[0] === 'event').length, eventCountAfterWithdrawal, 'withdrawal blocks subsequent custom events');
});

test('saved acceptance is honored on a later page, saved rejection remains analytics-free, and unavailable cookies fail closed', () => {
  const accepted = harness({ initialCookie: 'mh_analytics_consent=accepted' });
  assert.equal(accepted.appendedScripts.length, 1, 'prior affirmative consent loads GA on the next page');
  assert.equal(accepted.win.dataLayer.filter(args => args[0] === 'event' && args[1] === 'page_view').length, 1);
  assert.equal(accepted.panel.hidden, true, 'a returning accepted visitor sees no automatic popup');
  const rejected = harness({ initialCookie: 'mh_analytics_consent=rejected' });
  assert.equal(rejected.appendedScripts.length, 0, 'saved rejection does not request Google scripts');
  assert.equal(rejected.win.dataLayer.length, 0);
  assert.equal(rejected.panel.hidden, true, 'a returning rejected visitor sees no automatic popup');
  const unavailable = harness({ cookieWritable: false });
  assert.equal(unavailable.panel.hidden, true, 'storage-unavailable visitors are not interrupted');
  openCookiePreferences(unavailable);
  const accept = unavailable.actions.children.find(button => button.textContent === 'Accept Analytics');
  accept.listeners.click();
  assert.equal(unavailable.appendedScripts.length, 0, 'storage failure keeps analytics off');
  assert.match(unavailable.message.textContent, /will stay off/i);
  assert.equal(unavailable.win.__mhGa4Controller.enabled, false);
  const rejectWithoutStorage = harness({ cookieWritable: false });
  openCookiePreferences(rejectWithoutStorage);
  rejectWithoutStorage.actions.children.find(button => button.textContent === 'Reject Analytics').listeners.click();
  assert.equal(rejectWithoutStorage.appendedScripts.length, 0, 'reject works without browser storage');
  assert.match(rejectWithoutStorage.message.textContent, /Analytics remain off/i);
  assert.equal(rejectWithoutStorage.win.__mhGa4Controller.enabled, false);
});

test('all six required event names are declared and the GA config disables auto page_view and ads signals', () => {
  const source = fs.readFileSync(path.join(root, 'assets/ga4-consent.js'), 'utf8');
  for (const event of ['whatsapp_click', 'call_click', 'quote_request', 'itinerary_view', 'holiday_search', 'custom_itinerary_click']) {
    assert.match(source, new RegExp(`['"]${event}['"]`));
  }
  assert.match(source, /send_page_view:\s*false/);
  assert.match(source, /allow_google_signals:\s*false/);
  assert.match(source, /allow_ad_personalization_signals:\s*false/);
  assert.match(source, /analytics_storage:\s*'denied'/);
  const builder = fs.readFileSync(path.join(root, 'scripts/build-cloudflare-pages.cjs'), 'utf8');
  assert.match(builder, /Cookie Preferences/);
});
