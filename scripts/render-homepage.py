"""Refresh catalogue-backed sections inside the approved public homepage."""
import json
import re
from datetime import date, timedelta
from html import escape
from pathlib import Path
from urllib.parse import urlencode

from holiday_calendar_2027 import FEATURED, SOURCES, WINDOWS

ROOT = Path(__file__).resolve().parents[1]
APPROVED_HOME = ROOT / 'index.html'
DESKTOP_TEMPLATE = ROOT / 'homepage-prototype.html'
CATALOGUE = {
    int(p['id'].split('-')[1]): p
    for p in json.loads((ROOT / 'assets/packages.json').read_text())
    if p.get('published', True)
}
PHOTOS = json.loads((ROOT / 'assets/image-manifest.json').read_text())
WHATSAPP_NUMBER = '917666018401'
DURATIONS = (5, 7, 10, 12)
# Editorial ordering and sightseeing excerpts from the package day-by-day itineraries.
HIGHLIGHTS = {
    87: ('Sonamarg meadows', 'Gulmarg meadow'),
    103: ('Fort Aguada', 'Basilica of Bom Jesus'),
    80: ('Hadimba Temple', 'Solang Valley'),
    70: ('Mandawa Fort', 'Nawalgarh havelis'),
    107: ('Phi Phi Islands', 'Railay Beach'),
    111: ('Mount Batur viewpoints', 'Seminyak beaches'),
    1: ('Dal Lake', 'Nishat Bagh', 'Lidder River promenade'),
    9: ('Cellular Jail', 'Corbyn’s Cove beach'),
    11: ('Zangto Pelri Lhakhang', 'Paro'),
    43: ('Kamakhya Temple', 'Brahmaputra riverfront'),
    54: ('Tiger Hill', 'Ghoom Monastery', 'Batasia Loop'),
    56: ('Amber Fort', 'City Palace', 'Jantar Mantar'),
    12: ('Kamakhya Temple', 'Umananda Temple'),
    18: ('Golden Temple', 'Jallianwala Bagh'),
    20: ('Fort Kochi', 'Chinese fishing nets', 'Jew Town'),
    32: ('Hatu Peak approach', 'Tabo'),
    55: ('Shanti Stupa', 'Leh Palace'),
    61: ('Mayureshwar Ganpati Temple', 'Siddhivinayak Ganpati Temple'),
    31: ('Tiger Hill', 'Ghoom Monastery', 'Batasia Loop'),
    33: ('Kamakhya Temple', 'Brahmaputra riverfront'),
    59: ('Har Ki Pauri', 'Mansa Devi Temple'),
    15: ('Har Ki Pauri', 'Mansa Devi Temple'),
    22: ('Fort Kochi', 'Mattancherry Palace', 'Jew Town'),
}
TRENDING = (
    ('Kashmir', 1, 'Lakes, Himalayan meadows and unhurried valley stays.'),
    ('Kerala', 3, 'Backwaters, tea country and coastal journeys.'),
    ('Himachal Pradesh', 2, 'Hill towns, mountain scenery and scenic drives.'),
    ('Thailand', 107, 'Island viewpoints, beaches and limestone coastlines.'),
    ('Bali', 111, 'Ubud, volcanic viewpoints and Seminyak sunsets.'),
    ('Dubai', 104, 'City sightseeing and family escapes in the Emirates.'),
)


def days(package):
    return int(re.fullmatch(r'(\d+) Days? / \d+ Nights?', package['duration'])[1])


def duration_label(duration):
    return '12+ Days' if duration == 12 else f'{duration} Days'


def duration_matches(duration):
    matches = {key: p for key, p in CATALOGUE.items() if days(p) == duration or duration == 12 and days(p) >= 12}
    order = dict.fromkeys([*HIGHLIGHTS, *matches])
    return [(key, matches[key]) for key in order if key in matches]


def whatsapp(message):
    return 'https://wa.me/' + WHATSAPP_NUMBER + '?' + urlencode({'text': message})


def browser_catalogue():
    """Send the search UI published package facts and display image paths."""
    rows = []
    for package in CATALOGUE.values():
        photo = PHOTOS.get(package['id'])
        if not photo:
            raise SystemExit(f"Published package {package['id']} has no image manifest entry.")
        rows.append({
            'id': package['id'], 'name': package['name'], 'category': package['category'],
            'destination': package['destination'], 'duration': package['duration'],
            'durationDays': days(package), 'slug': package['slug'],
            'image': '/' + photo['small'].lstrip('/'), 'imageAlt': photo['alt'],
        })
    return json.dumps(rows, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')


def enquiry(label, message, **context):
    attrs = ''.join(f' data-{key.replace("_", "-")}="{escape(str(value))}"' for key, value in context.items())
    return (f'<a class="btn btn-dark discovery-cta" href="{escape(whatsapp(message))}"'
            f' data-enquiry="{escape(message)}"{attrs}>{escape(label)}</a>')


def picture(package):
    p = PHOTOS[package['id']]
    return (f'<figure class="discovery-photo"><img src="{escape(p["small"])}" '
            f'srcset="{escape(p["small"])} 640w, {escape(p["image"])} 1280w" sizes="(max-width: 560px) 100vw, '
            f'(max-width: 900px) 50vw, 400px" width="1280" height="850" alt="{escape(p["alt"])}" '
            f'loading="lazy" decoding="async"></figure>')


def package_card(key, p):
    message = (f'Hello Modi Holidays, I am interested in {p["name"]} ({p["id"]}) in {p["destination"]}, '
               f'{p["duration"]}. Please share the itinerary, inclusions and available travel dates.')
    return (f'<article class="discovery-card" data-tour="{p["id"]}" data-days="{days(p)}">{picture(p)}'
            f'<div class="discovery-body"><p class="discovery-meta">{escape(p["destination"])} · {escape(p["duration"])}</p>'
            f'<h3><a href="/tours/{escape(p["slug"])}">{escape(p["name"])}</a></h3>'
            f'<p>{escape(" · ".join(HIGHLIGHTS.get(key, p["route"][:3])))}</p>'
            f'{enquiry("Get My Itinerary", message, kind="package")}</div></article>')


def duration_section():
    tabs, panels = [], []
    for duration in DURATIONS:
        label = duration_label(duration)
        selected = duration == DURATIONS[0]
        tabs.append(f'<label><input type="radio" name="holiday-length" value="{duration}"'
                    f' aria-controls="discovery-{duration}"{" checked" if selected else ""}><span>{label}</span></label>')
        matches = duration_matches(duration)[:6]
        cards = [package_card(k, p) for k, p in matches]
        if not cards:
            cards = ['<p>We can plan a custom itinerary for this duration.</p>'
                     + enquiry('Request a custom itinerary', f'Hello Modi Holidays, please help plan a {label} holiday.', kind='package')]
        initial = ''.join(cards[:3])
        more = cards[3:]
        reveal = ''
        if more:
            count = len(more)
            noun = 'tour' if count == 1 else 'tours'
            reveal = (f'<details class="duration-more"><summary>View {count} more matching {noun}</summary>'
                      f'<div class="discovery-grid">{"".join(more)}</div></details>')
        panels.append(f'<div id="discovery-{duration}" class="duration-panel"{" hidden" if not selected else ""}>'
                      f'<div class="discovery-grid duration-results">{initial}</div>{reveal}</div>')
    return f'''<section class="section discovery" id="holiday-duration-discovery" aria-labelledby="duration-heading">
    <h2 id="duration-heading">Your Next Holiday Starts Here</h2>
    <p class="sub">Featured discovery focuses on journeys of 5 days and longer. For 4-day trips and other actual package durations, use the full-catalogue search above.</p>
    <fieldset class="discovery-tabs"><legend class="discovery-sr">Trip duration in days</legend>{''.join(tabs)}</fieldset>
    <p id="duration-status" class="discovery-sr" role="status"></p>
    {''.join(panels)}
    <p class="discovery-links"><a id="view-all-tours" href="/packages">View All Tours</a></p>
    </section>'''


def callback_section():
    destinations = sorted({p['destination'] for p in CATALOGUE.values()}, key=str.casefold)
    suggestions = ''.join(f'<option value="{escape(destination, quote=True)}">' for destination in destinations)
    fallback_message = 'Hello Modi Holidays, please contact me about a holiday enquiry.'
    return f'''<section class="section discovery callback-section" id="callback-request" aria-labelledby="callback-heading">
    <div class="callback-inner">
      <p class="eyebrow">A PERSONAL TOUCH</p>
      <h2 id="callback-heading">Get a personalised holiday plan</h2>
      <p class="sub">Share your travel preference and number so our team can contact you with itinerary options.</p>
      <p class="callback-readiness" id="callback-readiness" role="status" aria-live="polite"><span id="callback-status-message">The callback form is not active yet. Details are not sent or saved.</span> <span id="callback-fallback-copy">You can</span> <a id="callback-whatsapp-fallback" data-home-whatsapp data-message="{escape(fallback_message, quote=True)}" href="{escape(whatsapp(fallback_message), quote=True)}">contact us on WhatsApp</a><span id="callback-fallback-ending"> instead.</span></p>
      <form id="homepage-callback-form" class="callback-form">
        <label for="callback-destination">Preferred destination <span>(optional)</span>
          <input id="callback-destination" name="destination" type="text" list="callback-destination-options" maxlength="100" autocomplete="off" placeholder="e.g. Kerala">
          <datalist id="callback-destination-options">{suggestions}</datalist>
        </label>
        <label for="callback-mobile">Mobile number <span>(required, India)</span>
          <input id="callback-mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel" required pattern="(?:\\+?91[\\x20\\x2d]?)?[6-9][0-9]{{4}}[\\x20\\x2d]?[0-9]{{5}}" maxlength="16" placeholder="+91 98765 43210" title="Enter a valid Indian mobile number, with or without the +91 country code.">
        </label>
        <label class="callback-consent" for="callback-consent"><input id="callback-consent" name="contactConsent" type="checkbox" required> <span>Contact me about my holiday enquiry.</span></label>
        <div id="callback-captcha" class="callback-captcha" hidden aria-label="Callback request verification"></div>
        <input id="callback-website" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" class="callback-honeypot">
        <button class="btn btn-dark callback-submit" type="submit" disabled aria-describedby="callback-readiness">Get a Callback</button>
      </form>
    </div>
    </section>'''


def trending_section():
    cards = []
    for name, key, description in TRENDING:
        package = CATALOGUE[key]
        destination = package['destination']
        lengths = sorted({days(p) for p in CATALOGUE.values() if p['destination'] == destination})
        link = '/packages?' + urlencode({'destination': destination})
        cards.append(f'<article class="discovery-card">{picture(package)}<div class="discovery-body"><h3>{escape(name)}</h3>'
                     f'<p>{escape(description)}</p><p class="discovery-meta">{", ".join(map(str, lengths))} days</p>'
                     f'<a class="btn btn-dark discovery-cta" href="{escape(link)}">Explore Holidays'
                     f'<span class="discovery-sr"> in {escape(name)}</span></a></div></article>')
    first = ''.join(cards[:3])
    more = ''.join(cards[3:])
    additional = (f'<details class="discovery-more"><summary>Explore More Destinations</summary>'
                  f'<div class="discovery-grid">{more}</div></details>') if more else ''
    return f'''<section class="section discovery" id="trending-escapes" aria-labelledby="trending-heading">
    <h2 id="trending-heading">Destination Inspiration for 2027</h2>
    <div class="discovery-grid">{first}</div>{additional}</section>'''


def window_card(window):
    name, holiday, start, end, classification, ids = window
    first, last = date.fromisoformat(start), date.fromisoformat(end)
    length = (last - first).days + 1
    weekdays = sum((first + timedelta(days=i)).weekday() < 5 for i in range(length))
    holiday_weekday = bool(holiday and date.fromisoformat(holiday).weekday() < 5)
    baseline = weekdays - (holiday_weekday and classification == 'statutory')
    leave = f'{baseline} days'
    if holiday_weekday and classification not in ('statutory', 'school'):
        leave += f' · {baseline - 1} if you have the holiday off'
    options = [CATALOGUE[key] for key in ids]
    assert all(5 <= days(p) <= length for p in options), name
    names = ['Bali' if p['destination'] == 'Indonesia' else p['destination'] for p in options]
    suggestions = ' · '.join(f'{dest} ({days(p)} days)' for dest, p in zip(names, options))
    when = f'{first:%d %b %Y} – {last:%d %b %Y}'
    classification_label, source = SOURCES[classification]
    if holiday:
        observed = f'<time datetime="{holiday}">{date.fromisoformat(holiday):%A, %d %b %Y}</time>'
    else:
        observed = 'Typically May–June'
    message = (f'Hello Modi Holidays, I am interested in the {name} holiday window ({when}, {length} travel days). '
               f'Please share suitable tours: {suggestions}.')
    return (f'<article class="discovery-card"><div class="discovery-body"><h3>{escape(name)}</h3>'
            f'<p class="discovery-meta">{observed} · {classification_label}</p><p><strong>{when}</strong> · {length} days</p>'
            f'<p>Additional leave · {leave}</p><p>{escape(suggestions)}</p>'
            f'{enquiry("I\'m Interested in These Dates", message, kind="window", destinations="|".join(names), durations="|".join(p["duration"] for p in options))}'
            f'<small><a href="{escape(source)}">Holiday reference</a> · Checked 1 Dec 2026</small></div></article>')


def calendar_section():
    indexed = {window[0]: window for window in WINDOWS}
    featured = ''.join(window_card(indexed[name]) for name in FEATURED)
    more = ''.join(window_card(window) for window in WINDOWS if window[0] not in FEATURED)
    return f'''<section class="discovery-band" id="holiday-calendar"><div class="section discovery">
    <h2>Turn Public Holidays Into Memorable Journeys</h2>
    <p class="sub">Suggested 2027 travel windows. Leave assumes Saturday and Sunday off and counts only the named holiday where it applies. Check your employer or school calendar. Ask us about itinerary availability for your dates.</p>
    <div class="discovery-grid">{featured}</div>
    <details class="discovery-calendar"><summary>View All 2027 Holidays</summary><div class="discovery-grid">{more}</div></details>
    </div></section>'''


def scheduled_section():
    group_message = ('Hello Modi Holidays, I would like to register interest in a proposed 7-day Kashmir Family Discovery '
                     'group trip during 8–14 May 2027. I understand this is an expression of interest.')
    return f'''<section class="section discovery" id="scheduled-holidays"><h2>Upcoming Group Departures</h2>
    <div class="discovery-grid discovery-pair">
      <article class="discovery-card"><div class="discovery-body">
        <p class="discovery-meta">Proposed Group Tour · Gathering Interest</p><h3>Kashmir Family Discovery</h3>
        <p><strong>Proposed window</strong> · 8–14 May 2027<br>7 Days / 6 Nights</p>
        <p>Share your preferred dates and traveller count. This is an expression of interest. A booking requires written confirmation.</p>
        {enquiry('Register My Interest', group_message, kind='group', destination='Kashmir', package='MH-001', window='8–14 May 2027', duration='7 Days / 6 Nights', source='homepage', departure_status='gathering_interest')}
        <small><a href="/group-tours">Explore group holidays</a></small>
      </div></article>
    </div></section>'''


TRUST_AND_CTA = '''<section class="story discovery-story" id="story">
    <div class="story-copy"><p class="eyebrow">Since 2009</p><h2>Why Travel With Modi Holidays</h2>
    <p>We curate holidays across India and beyond for families, couples and private groups. Tell us what you enjoy and how you like to travel. We’ll shape a clear itinerary and help you work through the practical details.</p>
    <a class="text-link" href="/about">Our Story</a></div>
    <div class="story-image"><img loading="lazy" decoding="async" src="assets/photos/mh-002.webp" alt="Himalayan hills above Manali" width="1280" height="850"></div>
    </section>
    <section class="quote" id="contact"><h2 class="serif">Your Perfect Holiday Is Just One Conversation Away</h2>
    <p>Tell us where you want to go. We'll help you plan the journey.</p>
    <button class="btn btn-dark" onclick="openEnquiry()">Plan My Holiday</button></section>'''

DIALOG = '''<dialog class="discovery-dialog" id="discovery-enquiry" aria-labelledby="discovery-enquiry-title">
    <form id="discovery-enquiry-form">
      <button type="button" class="discovery-close" aria-label="Close enquiry">×</button>
      <h2 id="discovery-enquiry-title">Plan My Holiday</h2>
      <p id="discovery-enquiry-context"></p>
      <label id="discovery-choice-label">Preferred destination
        <select id="discovery-choice"></select>
      </label>
      <label id="discovery-dates-label">Preferred travel dates <span>(optional)</span>
        <input id="discovery-dates" type="text" maxlength="100" placeholder="e.g. 8–14 May 2027">
      </label>
      <label id="discovery-travellers-label">Number of travellers <span>(optional)</span>
        <input id="discovery-travellers" type="number" inputmode="numeric" min="1" max="100" step="1">
      </label>
      <label class="discovery-consent"><input type="checkbox" required> I agree to share these details with Modi Holidays in WhatsApp.</label>
      <p>Review your message and press Send in WhatsApp.</p>
      <button type="submit" class="btn btn-dark">Continue to WhatsApp</button>
    </form>
    </dialog>'''


if __name__ == '__main__':
    if not DESKTOP_TEMPLATE.exists() or not APPROVED_HOME.exists():
        raise SystemExit('Desktop homepage template or SEO source page is missing.')

    page = DESKTOP_TEMPLATE.read_text(encoding='utf-8')
    seo_source = APPROVED_HOME.read_text(encoding='utf-8')
    head_pattern = re.compile(
        r'<title\b.*?</title>|<meta\b[^>]*>|'
        r'<link\b(?=[^>]*\brel=["\'](?:canonical|icon|apple-touch-icon|manifest)["\'])[^>]*>|'
        r'<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>.*?</script>',
        re.IGNORECASE | re.DOTALL,
    )
    seo_tags = head_pattern.findall(seo_source)
    if not seo_tags:
        raise SystemExit('Approved homepage SEO metadata could not be recovered.')
    page = head_pattern.sub('', page)
    discovery_stylesheet = '<link rel="stylesheet" href="/assets/bespoke/holiday-discovery.css">'
    catalogue_data = f'<script id="catalogue-data" type="application/json">{browser_catalogue()}</script>'
    if page.count('id="catalogue-data"') == 1:
        page = re.sub(r'<script\b(?=[^>]*\bid="catalogue-data")[^>]*>.*?</script>',
                      lambda _: catalogue_data, page, count=1, flags=re.S)
        catalogue_insertion = ''
    elif 'id="catalogue-data"' not in page:
        catalogue_insertion = catalogue_data
    else:
        raise SystemExit('Homepage template contains duplicate catalogue-data blocks.')
    head_additions = ''.join(seo_tags) + discovery_stylesheet + catalogue_insertion
    page = page.replace('</head>', f'{head_additions}</head>', 1)

    slots = {
        '<!-- cloud-discovery:duration -->': duration_section() + callback_section(),
        '<!-- cloud-discovery:trending -->': trending_section(),
        '<!-- cloud-discovery:calendar -->': calendar_section(),
        '<!-- cloud-discovery:scheduled -->': scheduled_section(),
        '<!-- cloud-discovery:dialog -->': (
            DIALOG + '\n<script defer src="/assets/bespoke/holiday-discovery.js"></script><script defer src="/assets/main.js"></script>'
        ),
    }
    for slot, content in slots.items():
        if page.count(slot) != 1:
            raise SystemExit(f'Expected exactly one Desktop discovery insertion point: {slot}')
        page = page.replace(slot, content, 1)

    float_cta = (f'<a class="whatsapp-float home-whatsapp-float" data-home-whatsapp '
                 f'data-message="Hello Modi Holidays, please help me plan a holiday." '
                 f'href="{escape(whatsapp("Hello Modi Holidays, please help me plan a holiday."))}" '
                 f'aria-label="Contact Modi Holidays on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
                 f'<path d="M20.52 3.48A11.8 11.8 0 0 0 12.12 0C5.58 0 .25 5.32.25 11.87c0 2.09.55 4.13 1.59 5.92L.15 24l6.36-1.67a11.9 11.9 0 0 0 5.6 1.42h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.23-6.15-3.48-8.39ZM12.12 21.7a9.8 9.8 0 0 1-4.99-1.37l-.36-.21-3.77.99 1.01-3.67-.24-.38a9.8 9.8 0 1 1 8.35 4.64Zm5.38-7.34c-.29-.15-1.72-.85-1.99-.95-.27-.1-.46-.15-.65.15-.2.29-.75.95-.92 1.14-.2.29-.22.31-.51.16-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.65-1.57-.9-2.15-.24-.57-.48-.49-.65-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.43s1.05 2.82 1.2 3.01c.2.2 2.06 3.15 4.99 4.42.7.3 1.25.48 1.68.61.71.23 1.36.2 1.87.12.57-.08 1.72-.7 1.97-1.38.24-.68.17-1.26.1-1.38-.07-.12-.27-.2-.56-.34Z"/></svg>'
                 f'<span class="wa-label">WhatsApp us</span></a>')
    if page.count('class="mobile-contact"') != 1:
        raise SystemExit('Expected the approved mobile Call / WhatsApp / Enquire bar exactly once.')
    page = page.replace('<div class="mobile-contact">', float_cta + '<div class="mobile-contact">', 1)

    route_aliases = {
        'about.html': '/about',
        'domestic-holidays.html': '/domestic-holidays',
        'international-holidays.html': '/international-holidays',
        'group-tours.html': '/group-tours',
        'packages.html': '/packages',
        'package.html': '/package',
        'pilgrimage-tours.html': '/pilgrimage-tours',
        'plan-my-holiday.html': '/plan-my-holiday',
        'contact.html': '/contact',
        'privacy.html': '/privacy',
        'terms.html': '/terms',
        'cancellation.html': '/cancellation',
    }
    local_route = re.compile(
        r'(?P<attribute>href|action)=(?P<quote>["\'])'
        r'(?P<url>(?:\./)?(?:index|about|domestic-holidays|international-holidays|group-tours|'
        r'packages|package|pilgrimage-tours|plan-my-holiday|contact|privacy|terms|cancellation|'
        r'tours/[^?#]+)\.html(?P<suffix>[?#][^"\']*)?)'
        r'(?P=quote)',
        re.IGNORECASE,
    )

    def extensionless_route(match):
        url = match.group('url')
        route_name = url.removeprefix('./').split('?', 1)[0].split('#', 1)[0]
        suffix = match.group('suffix') or ''
        if route_name == 'index.html':
            route = '/'
        elif route_name.startswith('tours/'):
            route = '/' + route_name[:-5]
        else:
            route = route_aliases.get(route_name)
        if not route:
            return match.group(0)
        return f'{match.group("attribute")}={match.group("quote")}{route}{suffix}{match.group("quote")}'

    rendered = local_route.sub(extensionless_route, page)
    if rendered != page:
        APPROVED_HOME.write_text(rendered, encoding='utf-8')
    print('Rendered the Desktop homepage design with catalogue-backed Cloud holiday discovery.')
