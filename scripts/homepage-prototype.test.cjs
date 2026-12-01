const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const prototype=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.js'),'utf8');
const styles=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.css'),'utf8');
const homepageRenderer=fs.readFileSync(path.join(__dirname,'render-homepage.py'),'utf8');
const packages=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/packages.json'),'utf8'));
const planner=fs.readFileSync(path.join(__dirname,'../plan-my-holiday.html'),'utf8');
test('homepage starts with exact-day discovery backed by all 140 catalogue records', () => {
  assert.equal(packages.length, 140);
  const ids = [...html.matchAll(/<section[^>]* id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids, ['home', 'holiday-search', 'worlds', 'holiday-calendar', 'scheduled-holidays', 'story', 'contact']);
  assert.ok(html.indexOf('<footer') > html.indexOf('id="contact"'));
  assert.deepEqual([...html.matchAll(/name="holiday-length" value="(\d+)"/g)].map(match => +match[1]), [5, 7, 10, 12]);
  assert.match(html, /name="holiday-length" value="5"[^>]* checked/);
  for (const duration of [5, 7, 10, 12]) {
    const cards = [...html.match(new RegExp(`id="discovery-${duration}"[\\s\\S]*?(?=<div id="discovery-|<p class="discovery-links")`))[0]
      .matchAll(/data-tour="([^"]+)" data-days="(\d+)"/g)];
    const matches = days => duration === 12 ? days >= 12 : days === duration;
    assert.equal(cards.length, Math.min(6, packages.filter(p => p.published !== false && matches(parseInt(p.duration))).length));
    for (const [, id, displayedDays] of cards) {
      const row = packages.find(p => p.id === id);
      assert.ok(row && row.published !== false);
      assert.equal(+displayedDays, parseInt(row.duration));
      assert.ok(matches(+displayedDays));
    }
  }
  for (const item of ['Group Tours', 'About Us', 'Contact', 'Get a Quote']) {
    assert.ok(html.includes(`>${item}</a>`), `primary navigation missing ${item}`);
  }
  const cataloguePage = fs.readFileSync(path.join(__dirname, '../packages.html'), 'utf8');
  for (const n of [6, 8, 9, 11]) assert.ok(cataloguePage.includes(`<option value="${n}">${n} Days</option>`));
});

test('the rendered holiday calendar has sourced dates and a bounded initial view', () => {
  const calendar = html.split('id="holiday-calendar"')[1].split('</section>')[0];
  const [initial, expanded] = calendar.split('<details');
  assert.equal(initial.match(/<article/g).length, 6);
  assert.equal(expanded.match(/<article/g).length, 9);
  const dates = [...calendar.matchAll(/<time datetime="([^"]+)">([^,]+),/g)];
  assert.equal(dates.length, 14);
  for (const [, date, weekday] of dates) {
    const actual = new Intl.DateTimeFormat('en', {weekday: 'long', timeZone: 'UTC'}).format(new Date(date));
    assert.equal(actual, weekday);
  }
  assert.equal(calendar.match(/Holiday reference<\/a>/g).length, 15);
  assert.match(calendar, /Provisional · moon sighting/);
  assert.match(calendar, /Indicative school break/);
  assert.match(html, /Upcoming Group Tours · Gathering Interest/);
  assert.doesNotMatch(html, /Confirmed Departure/);
});

test('catalogue build renders discovery while keeping the approved homepage shell', () => {
  assert.match(homepageRenderer, /Preserved the approved index\.html shell/);
  assert.doesNotMatch(homepageRenderer, /build-homepage-review\.cjs|homepage-prototype\.html/);
  assert.doesNotMatch(html, /\.hero-image\{[^}]*transform:scale\(1\.01\)/);
  assert.match(styles, /\.btn/);
});

test('enquiry requires consent and a reply channel, then prepares WhatsApp and copy fallback',()=>{
 assert.match(html,/id="consent"[^>]*required/);assert.match(html,/id="email"/);assert.match(html,/id="mobile"/);
 assert.match(html,/Send Enquiry via WhatsApp/);assert.match(html,/id="copy-enquiry"/);assert.match(prototype,/Enter an email or mobile number/);
 assert.match(html,/I agree to share these details with Modi Holidays in WhatsApp/);
 for(const id of ['departure-city','budget'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(planner,/id="whatsapp-consent"[^>]*required/);assert.match(planner,/Send enquiry via WhatsApp/);
 assert.match(prototype,/window\.open\(url,'_blank'\)/);assert.match(prototype,/Open WhatsApp if it did not open/);
 assert.match(prototype,/Email: /);assert.match(prototype,/Mobile: /);assert.match(html,/wa\.me\/917666018401/);
});
test('approved logo variants, typography, colours and SEO tags remain present',()=>{
 assert.match(html,/assets\/brand\/approved\/modi-holidays-logo-dark-background\.png/);assert.match(html,/assets\/brand\/approved\/modi-holidays-logo-light-background\.png/);assert.match(html,/social-sharing-approved\.png/);assert.match(html,/floating-whatsapp[^]*?href="https:\/\/wa\.me\/917666018401"/);assert.match(html,/Cormorant\+Garamond/);assert.match(html,/Manrope/);
 for(const c of ['#55234B','#F39A24','#FFF8F0','#FFFFFF','#29232B','#6C5968'])assert.ok(html.toLowerCase().includes(c.toLowerCase()),`missing palette value ${c}`);
 assert.doesNotMatch(html,/name="robots" content="noindex/);assert.match(html,/rel="canonical"/);assert.match(html,/<meta name="description"/);
});
