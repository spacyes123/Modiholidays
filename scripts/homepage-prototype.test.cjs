const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const prototype=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.js'),'utf8');
const styles=fs.readFileSync(path.join(__dirname,'../assets/bespoke/prototype.css'),'utf8');
const discovery=fs.readFileSync(path.join(__dirname,'../assets/bespoke/holiday-discovery.js'),'utf8');
const homepageRenderer=fs.readFileSync(path.join(__dirname,'render-homepage.py'),'utf8');
const packages=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/packages.json'),'utf8'));
const imageManifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/image-manifest.json'),'utf8'));
const planner=fs.readFileSync(path.join(__dirname,'../plan-my-holiday.html'),'utf8');

test('Desktop homepage composition retains all catalogue-backed Cloud duration choices',()=>{
  assert.equal(packages.length,140);
  const ids=[...html.matchAll(/<section[^>]* id="([^"]+)"/g)].map(match=>match[1]);
  const required=['home','styles','story','holiday-search','holiday-duration-discovery','worlds','trending-escapes','holiday-calendar','scheduled-holidays','concierge','contact'];
  const positions=required.map(id=>ids.indexOf(id));
  assert.ok(positions.every(index=>index>=0),`missing sections: ${required.filter((id,i)=>positions[i]<0).join(', ')}`);
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),'Desktop and Cloud sections should follow the planned reading order');
  assert.ok(html.indexOf('<footer')>html.indexOf('id="contact"'));
  assert.deepEqual([...html.matchAll(/name="holiday-length" value="(\d+)"/g)].map(match=>+match[1]),[5,7,10,12]);
  assert.match(html,/name="holiday-length" value="5"[^>]* checked/);
  const durationIds=[5,7,10,12];
  for(const duration of [5,7,10,12]){
    const start=html.indexOf(`id="discovery-${duration}"`);
    const nextStarts=durationIds.filter(value=>value!==duration).map(value=>html.indexOf(`id="discovery-${value}"`,start+1)).filter(index=>index>=0);
    const linksStart=html.indexOf('<p class="discovery-links"',start);
    const end=Math.min(...nextStarts,linksStart);
    assert.ok(start>=0&&end>start,`missing ${duration}-day panel`);
    const panel=html.slice(start,end);
    const cards=[...panel.matchAll(/data-tour="([^"]+)" data-days="(\d+)"/g)];
    const matches=days=>duration===12?days>=12:days===duration;
    assert.equal(cards.length,Math.min(6,packages.filter(p=>p.published!==false&&matches(parseInt(p.duration,10))).length));
    const firstGroup=panel.split('<details class="duration-more">')[0];
    assert.ok(firstGroup.includes('duration-results'),`missing first-three group for ${duration} days`);
    assert.equal((firstGroup.match(/data-tour=/g)||[]).length,Math.min(3,cards.length));
    if(cards.length>3){
      assert.match(panel,/class="duration-more"[^>]*><summary>View \d+ more matching tours?<\/summary>/);
      assert.equal((panel.match(/class="duration-more"/g)||[]).length,1);
    }else assert.doesNotMatch(panel,/class="duration-more"/);
    for(const [,id,displayedDays] of cards){
      const row=packages.find(p=>p.id===id);
      assert.ok(row&&row.published!==false,`unknown or unpublished package ${id}`);
      assert.equal(+displayedDays,parseInt(row.duration,10));
      assert.ok(matches(+displayedDays));
    }
  }
  const nav=html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0]||'';
  for(const item of ['Domestic','International','Group Tours','About Us','Contact','Get a Quote']) assert.ok(nav.includes(item),`navigation missing ${item}`);
  const cataloguePage=fs.readFileSync(path.join(__dirname,'../packages.html'),'utf8');
  for(const n of [6,8,9,11]) assert.ok(cataloguePage.includes(`<option value="${n}">${n} Days</option>`));
});

test('World, India and Groups editorial cards use existing routes and always render',()=>{
  for(const name of ['The World by Modi','India by Modi','Groups by Modi']) assert.ok(html.includes(name),`missing category ${name}`);
  assert.match(html,/href="\/international-holidays"[^>]*>[\s\S]*?The World by Modi/);
  assert.match(html,/href="\/domestic-holidays"[^>]*>[\s\S]*?India by Modi/);
  assert.match(html,/href="\/group-tours"[^>]*>[\s\S]*?Groups by Modi/);
  assert.match(html,/Memorable journeys, better together/);
  for(const audience of ['college','NGO','mandal','customised private group holidays']) assert.match(html,new RegExp(audience,'i'));
  assert.match(html,/Explore Group Tours/);
  assert.match(html,/Simsa Manali East Himachal Oct22 A7C 03328/);
  assert.ok(fs.existsSync(path.join(__dirname,'../group-tours.html')));
  assert.match(fs.readFileSync(path.join(__dirname,'../group-tours.html'),'utf8'),/rel="canonical"[^>]+\/group-tours/);
});

test('2027 calendar and proposed group interest stay distinct from confirmed departures',()=>{
  const calendar=html.split('id="holiday-calendar"')[1].split('</section>')[0];
  const [initial,expanded]=calendar.split('<details');
  assert.equal(initial.match(/<article/g).length,3);
  assert.equal(expanded.match(/<article/g).length,12);
  assert.match(calendar,/<summary>View All 2027 Holidays<\/summary>/);
  for(const holiday of ['Republic Day','Good Friday','Diwali']) assert.ok(initial.includes(`<h3>${holiday}</h3>`),`featured holiday missing: ${holiday}`);
  assert.equal((calendar.match(/class="discovery-card"/g)||[]).length,15);
  const dates=[...calendar.matchAll(/<time datetime="([^"]+)">([^,]+),/g)];
  assert.equal(dates.length,14);
  for(const [,date,weekday] of dates){
    const actual=new Intl.DateTimeFormat('en',{weekday:'long',timeZone:'UTC'}).format(new Date(date));
    assert.equal(actual,weekday);
  }
  assert.equal(calendar.match(/Holiday reference<\/a>/g).length,15);
  assert.match(calendar,/Provisional · moon sighting/);
  assert.match(calendar,/Indicative school break/);
  const destinations=html.split('id="trending-escapes"')[1].split('</section>')[0];
  const [shown,additional]=destinations.split('<details');
  assert.equal((shown.match(/class="discovery-card"/g)||[]).length,3);
  assert.equal((additional.match(/class="discovery-card"/g)||[]).length,3);
  assert.match(destinations,/<summary>Explore More Destinations<\/summary>/);
  const visibleHeading=destinations.match(/<h2[^>]*>(.*?)<\/h2>/s)?.[1]||'';
  assert.doesNotMatch(visibleHeading,/trending|most popular|popular bookings/i);
  const departures=html.split('id="scheduled-holidays"')[1].split('</section>')[0];
  assert.match(departures,/<h2>Upcoming Group Departures<\/h2>/);
  assert.doesNotMatch(departures,/cruise|cordelia/i);
  assert.equal((departures.match(/class="discovery-card"/g)||[]).length,1);
  assert.match(departures,/Proposed Group Tour · Gathering Interest/);
  assert.match(departures,/Upcoming Group Departures/);
  assert.match(departures,/8–14 May 2027/);
  assert.match(html,/expression of interest/);
  assert.doesNotMatch(html,/Confirmed Departure/);
  assert.doesNotMatch(html,/cruise|cordelia/i);
  assert.ok(html.indexOf('Groups by Modi')<html.indexOf('id="scheduled-holidays"'),'Group Tours category must not depend on a scheduled departure');
});

test('premium footer provides the four approved navigation groups and verified contact links',()=>{
  const footer=html.slice(html.indexOf('<footer'),html.indexOf('</footer>'));
  for(const group of ['Explore','Company','Contact','Legal']) assert.match(footer,new RegExp(`aria-label="${group}"`),`missing ${group} group`);
  for(const [label,href] of [
    ['Domestic Tours','/domestic-holidays'],['International Tours','/international-holidays'],['Group Tours','/group-tours'],
    ['About Us','/about'],['Contact Us','/contact'],['Privacy Policy','/privacy'],['Terms &amp; Conditions','/terms'],
    ['Cancellation Policy','/cancellation'],['+91 76660 18401','tel:+917666018401'],['WhatsApp','https://wa.me/917666018401'],
    ['modiholidays15@gmail.com','mailto:modiholidays15@gmail.com']
  ]) assert.ok(footer.includes(`href="${href}"`)&&footer.includes(label),`footer link missing ${label} → ${href}`);
  assert.match(footer,/approved\/modi-holidays-logo-dark-background\.png/);
  assert.match(footer,/Curated journeys since 2009/);
});

test('redundant homepage package inspiration is removed while tour routes remain intact',()=>{
  assert.doesNotMatch(html,/Find your kind of extraordinary/i);
  for(const slug of ['kashmir-family-discovery-mh-001','royal-rajasthan-heritage-mh-004','bhutan-himalayan-discovery-mh-011']){
    assert.ok(fs.existsSync(path.join(__dirname,`../tours/${slug}.html`)),`tour route was removed: ${slug}`);
  }
});

test('narrow mobile hero and trust columns can shrink instead of causing page overflow',()=>{
  assert.ok(styles.includes('.hero-content{width:calc(100% - 46px);min-width:0'));
  assert.ok(styles.includes('.trust{grid-template-columns:repeat(2,minmax(0,1fr))'));
  assert.ok(styles.includes('.trust>div{min-width:0'));
  assert.ok(styles.includes('@media(max-width:350px){.hero h1{font-size:48px}}'));
});

test('short desktop hero keeps its primary CTA in a compact readable layout',()=>{
  assert.match(styles,/@media\(min-width:701px\) and \(max-height:820px\)/);
  assert.match(styles,/\.hero-actions \.btn\{white-space:nowrap;line-height:1\.25;flex:0 0 auto\}/);
  assert.match(styles,/\.footer-top\{display:grid;grid-template-columns:minmax\(220px,1\.45fr\) repeat\(4,minmax\(112px,1fr\)\)/);
  assert.match(styles,/@media\(max-width:700px\)\{\.footer-top\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('homepage section spacing stays measured and the single group card has no empty grid columns',()=>{
  assert.match(styles,/\.section:not\(\.discovery\)\{padding-block:clamp\(64px,5\.5vw,80px\)\}/);
  assert.match(styles,/\.section:not\(\.discovery\) \.section-head\{margin-bottom:30px\}/);
  assert.match(styles,/\.quote\{padding:clamp\(64px,5\.5vw,80px\) 24px\}/);
  assert.match(styles,/#scheduled-holidays \.discovery-grid\{grid-template-columns:minmax\(0,1fr\);max-width:620px;margin-inline:auto\}/);
  assert.match(styles,/#scheduled-holidays>h2\{text-align:center\}/);
  assert.match(styles,/#worlds,#scheduled-holidays\{padding-bottom:0\}/);
  assert.match(styles,/@media\(max-width:700px\)\{[\s\S]*?#scheduled-holidays>h2\{text-align:left\}/);
  assert.match(styles,/@media\(max-width:700px\)\{[\s\S]*?\.section:not\(\.discovery\)\{padding:52px 20px\}[\s\S]*?\.quote\{padding:52px 20px\}/);
  assert.match(html,/id="scheduled-holidays"[\s\S]*?class="discovery-grid\b/);
});

test('catalogue build renders Cloud modules into the Desktop template and keeps extensionless links',()=>{
  assert.match(homepageRenderer,/DESKTOP_TEMPLATE/);
  for(const slot of ['duration','trending','calendar','scheduled','dialog']) assert.ok(homepageRenderer.includes(`cloud-discovery:${slot}`));
  assert.match(homepageRenderer,/holiday-discovery\.css/);
  const visibleText=html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ');
  assert.match(visibleText,/The World, Exceptionally Yours\./);
  assert.match(html,/assets\/brand\/approved\/modi-holidays-logo-dark-background\.png/);
  assert.match(html,/d3ecc59c78c187be\.webp/);
  assert.match(styles,/\.two-gate\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
  assert.match(html,/id="discovery-enquiry"/);
  assert.match(html,/assets\/bespoke\/holiday-discovery\.js/);
  assert.doesNotMatch(html,/href="(?:\.\/)?(?:index|about|domestic-holidays|international-holidays|group-tours|packages|plan-my-holiday|tours\/[^"?]+)\.html/);
});

test('enquiry consent, contact validation, copy fallback and WhatsApp handoff preserve entered details',()=>{
  assert.match(html,/id="consent"[^>]*required/);
  assert.match(html,/id="email"/);assert.match(html,/id="mobile"/);
  assert.match(html,/Send Enquiry via WhatsApp/);assert.match(html,/id="copy-enquiry"/);
  for(const id of ['departure-city','budget','holiday-month','when','details']) assert.match(html,new RegExp(`id="${id}"`));
  assert.match(html,/I agree to share these details with Modi Holidays in WhatsApp/);
  assert.match(prototype,/Enter an email or mobile number/);
  assert.match(prototype,/window\.location\.assign\(url\)/);
  for(const field of ['Email:','Mobile:','Departure city:','Preferred travel month:','Dates:','Approximate budget per person:']) assert.ok(prototype.includes(field),`WhatsApp draft missing ${field}`);
  assert.match(html,/wa\.me\/917666018401/);
  assert.match(discovery,/917666018401/);
  assert.match(planner,/id="whatsapp-consent"[^>]*required/);
  assert.match(planner,/Send enquiry via WhatsApp/);
});

test('homepage search embeds all published packages with their audited photos and a persistent accessible contact action',()=>{
  const data=html.match(/<script id="catalogue-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(data,'catalogue data must be rendered into the approved homepage template');
  const catalogue=JSON.parse(data[1]);
  assert.equal(catalogue.length,140);
  const delhi=catalogue.find(p=>p.id==='MH-077');
  assert.equal(delhi.image,'/'+imageManifest['MH-077'].small);
  assert.equal(delhi.imageAlt,imageManifest['MH-077'].alt);
  assert.equal(delhi.durationDays,5);
  assert.equal(delhi.imageSource, undefined, 'source credits belong on the dedicated Photography Credits page, not in the search payload');
  assert.equal(delhi.licenseUrl, undefined, 'licence details belong on the dedicated Photography Credits page, not in the search payload');
  const float=html.match(/<a class="whatsapp-float home-whatsapp-float"[\s\S]*?<\/a>/)?.[0]||'';
  assert.match(float,/aria-label="Contact Modi Holidays on WhatsApp"/);
  assert.match(float,/data-home-whatsapp/);assert.match(float,/wa-label/);
  assert.match(float,/\.svg|<svg/);
  assert.equal((html.match(/class="mobile-contact"/g)||[]).length,1,'keep the existing single Call / WhatsApp / Enquire mobile bar');
  assert.match(styles,/\.home-whatsapp-float\{display:none!important\}/,'do not duplicate the home mobile contact bar');
  assert.match(html,/id="catalogue-reset"[^>]*>Reset filters/);
});

test('general search explains shorter catalogue durations while featured discovery starts at five days',()=>{
  const durationSelect=html.match(/<select id="holiday-duration">([\s\S]*?)<\/select>/)?.[1]||'';
  for(const [value,label] of [['4','4 days'],['5','5 days'],['7','7 days'],['10','10 days'],['12+','12+ days']]){
    assert.ok(durationSelect.includes(`<option value="${value}">${label}</option>`),`${value} duration option is missing`);
  }
  assert.match(html,/Search the full catalogue, including 4-day trips/);
  assert.match(html,/Featured duration discovery below focuses on journeys of 5 days and longer/);
  assert.match(homepageRenderer,/Featured discovery focuses on journeys of 5 days and longer/);
  assert.match(html,/id="search-whatsapp-help"[^>]+aria-label="Ask Modi Holidays for help choosing a holiday on WhatsApp"/);
  assert.match(html,/href="https:\/\/wa\.me\/917666018401"/);
});

test('zero-result alternatives use compact landscape cards and a responsive tablet grid',()=>{
  assert.match(prototype,/<h3|search-results-heading/);
  assert.match(styles,/\.search-result-photo img\{[^}]*width:100%;height:auto;aspect-ratio:16\/9;object-fit:cover/);
  assert.match(styles,/#search-results\.has-search-results\{display:grid;width:100%;max-width:990px/);
  assert.match(styles,/@media\(min-width:701px\) and \(max-width:1000px\)\{#search-results\.has-search-results\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
  assert.match(styles,/\.search-result-body\{display:flex;flex:1;flex-direction:column/);
  assert.match(styles,/\.search-result-link\{[^}]*margin-top:auto/);
});

test('tour-page builder supplies one contextual WhatsApp contact link on every generated public tour page',()=>{
  const builder=fs.readFileSync(path.join(__dirname,'../build_site.py'),'utf8');
  assert.match(builder,/def whatsapp_float\(path, message=None\)/);
  assert.match(builder,/data-floating-whatsapp="true"/);
  const sample=fs.readFileSync(path.join(__dirname,'../tours/delhi-agra-heritage-mh-077.html'),'utf8');
  const widgets=[...sample.matchAll(/class="whatsapp-float"/g)];assert.equal(widgets.length,1);
  assert.match(sample,/aria-label="Contact Modi Holidays on WhatsApp"/);
  assert.match(sample,/Delhi Agra Heritage \(MH-077\)/);
  assert.match(sample,/assets\/launch\.css/);
});

test('approved Desktop logo, typography, palette and SEO metadata remain present',()=>{
  assert.match(html,/assets\/brand\/approved\/modi-holidays-logo-dark-background\.png/);
  assert.match(html,/assets\/brand\/approved\/modi-holidays-logo-light-background\.png/);
  assert.match(html,/social-sharing-approved\.png/);
  assert.match(html,/Cormorant\+Garamond/);assert.match(html,/Manrope/);
  for(const color of ['#371722','#CBB18B','#F6F2EB','#FEFDF8','#252126','#756D6A']) assert.ok(html.toLowerCase().includes(color.toLowerCase()),`missing Desktop color ${color}`);
  assert.doesNotMatch(html,/name="robots" content="noindex/);
  assert.match(html,/rel="canonical"/);assert.match(html,/<meta name="description"/);
});
