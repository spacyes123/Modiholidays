"""Deterministic static GitHub Pages build. Never edits the source catalogue."""
import json, re, html
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT / 'assets/packages.json').read_text(encoding='utf-8'))
PHOTOS = json.loads((ROOT / 'assets/image-manifest.json').read_text(encoding='utf-8'))
LIVE = [p for p in DATA if p.get('published', True)]
E = html.escape
DOMAIN = 'https://modiholidays.in/'
SETTINGS = json.loads((ROOT/'assets/site-settings.json').read_text(encoding='utf-8'))

def brand_image(prefix='', footer=False):
    size=192 if footer else 160
    cls='footer-brand' if footer else 'brand-artwork'
    return (f'<img class="{cls}" src="{prefix}assets/brand/logo-256.png" '
            f'srcset="{prefix}assets/brand/logo-256.png 256w, {prefix}assets/brand/logo-512.png 512w" '
            f'sizes="{size}px" alt="Modi Holidays" width="{size}" height="{size}" decoding="async">')

def contacts(text):
    text=text.replace('Email setup pending','modiholidays15@gmail.com').replace('Phone setup pending','+91 76660 18401')
    text=re.sub(r'<a\s+data-email>', '<a href="mailto:modiholidays15@gmail.com" data-email>', text)
    text=text.replace('<span data-phone>+91 76660 18401</span>','<a href="tel:+917666018401" data-phone>+91 76660 18401</a>')
    # Emit real links, including each tour's message, before JavaScript runs.
    def whatsapp_anchor(match):
        tag=match[0]
        message=re.search(r'\bdata-message="([^"]*)"',tag)
        message=html.unescape(message[1]) if message else 'Hello Modi Holidays, I would like help planning a holiday.'
        href='https://wa.me/917666018401?'+urlencode({'text':message})
        tag=re.sub(r'\s+target="[^"]*"','',tag)
        if re.search(r'\bhref="[^"]*"',tag):
            return re.sub(r'\bhref="[^"]*"',lambda _:f'href="{E(href,quote=True)}"',tag,count=1)
        return tag[:-1]+f' href="{E(href,quote=True)}">'
    text=re.sub(r'<a\b[^>]*\bdata-whatsapp\b[^>]*>',whatsapp_anchor,text)
    return text

WHATSAPP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.52 3.48A11.8 11.8 0 0 0 12.12 0C5.58 0 .25 5.32.25 11.87c0 2.09.55 4.13 1.59 5.92L.15 24l6.36-1.67a11.9 11.9 0 0 0 5.6 1.42h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.23-6.15-3.48-8.39ZM12.12 21.7a9.8 9.8 0 0 1-4.99-1.37l-.36-.21-3.77.99 1.01-3.67-.24-.38a9.8 9.8 0 1 1 8.35 4.64Zm5.38-7.34c-.29-.15-1.72-.85-1.99-.95-.27-.1-.46-.15-.65.15-.2.29-.75.95-.92 1.14-.2.29-.22.31-.51.16-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.65-1.57-.9-2.15-.24-.57-.48-.49-.65-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.43s1.05 2.82 1.2 3.01c.2.2 2.06 3.15 4.99 4.42.7.3 1.25.48 1.68.61.71.23 1.36.2 1.87.12.57-.08 1.72-.7 1.97-1.38.24-.68.17-1.26.1-1.38-.07-.12-.27-.2-.56-.34Z"/></svg>'

def whatsapp_float(path, message=None):
    if message is None and path.parent.name == 'tours':
        package = next((p for p in LIVE if p['slug'] == path.stem), None)
        if package:
            message = (f"Hello Modi Holidays, I am interested in {package['name']} ({package['id']}) in "
                       f"{package['destination']}, {package['duration']}. Please help me plan this journey.")
    message = message or 'Hello Modi Holidays, I would like help planning a holiday.'
    href = 'https://wa.me/917666018401?' + urlencode({'text': message})
    return (f'<a class="whatsapp-float" href="{E(href, quote=True)}" data-whatsapp '
            f'data-message="{E(message, quote=True)}" aria-label="Contact Modi Holidays on WhatsApp">'
            f'{WHATSAPP_ICON}<span class="wa-label">WhatsApp us</span></a>')

def ensure_photography_credits_link(text):
    if 'href="/photography-credits"' in text:
        return text
    def add_link(match):
        footer_html = match[0]
        item = '<li><a href="/photography-credits">Photography Credits</a></li>'
        list_end = footer_html.rfind('</ul>')
        if list_end >= 0:
            return footer_html[:list_end] + item + footer_html[list_end:]
        return footer_html.replace('</footer>', '<a href="/photography-credits">Photography Credits</a></footer>', 1)
    return re.sub(r'<footer\b[\s\S]*?</footer>', add_link, text, count=1, flags=re.I)

def write(path, text):
    # Replace any legacy widget so every generated public route has one working CTA.
    # Photo attribution is presented on the dedicated credits page, not beside imagery.
    text = re.sub(r'<(figcaption|p|small)\b(?=[^>]*\bclass="[^"]*(?:photo-credit|image-credit))[^>]*>[\s\S]*?</\1>', '', text, flags=re.I)
    text = re.sub(r'<details\b(?=[^>]*\bclass="[^"]*photo-credits)[^>]*>[\s\S]*?</details>', '', text, flags=re.I)
    if path.name != 'admin.html':
        text = ensure_photography_credits_link(text)
    private_policy_routes = {'privacy.html', 'terms.html', 'cancellation.html'}
    if path.name not in ({'admin.html'} | private_policy_routes) and '</body>' in text:
        existing = re.search(r'<a\b[^>]*class="[^"]*\bwhatsapp-float\b[^"]*"[^>]*>.*?</a>', text, re.S)
        message_match = re.search(r'\bdata-message="([^"]*)"', existing[0]) if existing else None
        message = html.unescape(message_match[1]) if message_match else None
        text = re.sub(r'<a\b[^>]*class="[^"]*\bwhatsapp-float\b[^"]*"[^>]*>.*?</a>', '', text, count=1, flags=re.S)
        text = text.replace('</body>', whatsapp_float(path, message) + '</body>', 1)
        text = re.sub(r'<body\b', '<body data-floating-whatsapp="true"', text, count=1)
    path.write_text(contacts(text), encoding='utf-8')

def photo(p, prefix='', hero=False):
    m = PHOTOS.get(p['id'])
    if not m:
        return f'<p class="note">Destination photograph awaiting verification: {E(p["destination"])}</p>'
    return (f'<figure class="destination-photo-wrap" data-package-photo="{p["id"]}"><img class="{"detail-photo" if hero else "card-image"}" '
            f'src="{prefix}{E(m["image"])}" srcset="{prefix}{E(m["small"])} 640w, {prefix}{E(m["image"])} 1280w" '
            f'sizes="{"(max-width: 760px) 100vw, 850px" if hero else "(max-width: 760px) 100vw, (max-width: 1050px) 50vw, 440px"}" '
            f'width="1280" height="850" alt="{E(m["alt"], quote=True)}" '
            f'{"fetchpriority=high" if hero else "loading=lazy"} decoding="async"></figure>')

def photography_credits_page():
    packages = {package['id']: package for package in DATA}
    entries = []
    for package_id, image in sorted(PHOTOS.items(), key=lambda item: int(item[0].split('-')[1])):
        package = packages.get(package_id)
        title = image.get('alt') or image['source']
        author = ' '.join((image.get('author') or 'Wikimedia Commons contributor').split())
        entries.append(
            f'<article class="photo-credit-entry" id="{E(package_id.lower())}" data-photo-id="{E(package_id)}">'
            f'<h2>{E(package_id)} · {E(package["name"] if package else image["destination"])}</h2>'
            f'<dl><dt>Photograph</dt><dd>{E(title)}</dd>'
            f'<dt>Photographer / author</dt><dd>{E(author)}</dd>'
            f'<dt>Source</dt><dd><a href="{E(image["source"])}" target="_blank" rel="noopener noreferrer">{E(image["source"])}</a></dd>'
            f'<dt>Licence</dt><dd><a href="{E(image["licenseUrl"])}" target="_blank" rel="noopener noreferrer">{E(image["license"])}</a></dd>'
            f'<dt>Changes</dt><dd>{E(image["changes"])}</dd></dl></article>')
    page = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width, initial-scale=1">'
            '<title>Photography Credits | Modi Holidays</title>'
            '<meta name="description" content="Photograph sources, creator credits, licences and modifications used across Modi Holidays tour pages.">'
            '<link rel="canonical" href="https://modiholidays.in/photography-credits">'
            '<link rel="stylesheet" href="assets/styles.css"></head><body><a class="skip-link" href="#main">Skip to content</a>'
            f'{navigation()}<main id="main"><section class="page-hero"><div class="container">'
            '<p class="kicker">Image attribution</p><h1>Photography Credits</h1>'
            '<p>Photograph credits, source identification, applicable licences and modification notices for the images used across our public tour catalogue and discovery pages.</p>'
            '</div></section><section class="section"><div class="container photography-credits-list">'
            + ''.join(entries) + '</div></section></main>' + footer()
            + '<script src="assets/config.js"></script><script src="assets/main.js"></script></body></html>')
    write(ROOT/'photography-credits.html', metadata(page, 'photography-credits.html'))

def trip_days(p):
    return int(p["duration"].split()[0])

def card(p, prefix='', *, duration_filter=False):
    duration_attr = f' data-days="{trip_days(p)}"' if duration_filter else ''
    return (f'<article class="card" data-category="{E(p["category"])}" data-destination="{E(p["destination"])}"{duration_attr} '
            f'data-search="{E(" ".join([p["name"],p["destination"],p["summary"],*p["route"]]).lower(), quote=True)}">'
            + photo(p,prefix) + f'<div class="card-body"><div class="card-meta">{E(p["category"])} · {E(p["duration"])}</div>'
            f'<h3>{E(p["name"])}</h3><p>{E(" • ".join(p["route"]))}</p><a class="card-link" '
            f'href="{prefix}tours/{E(p["slug"])}.html">View itinerary <span aria-hidden="true">↗</span></a></div></article>')

def navigation(prefix=''):
    def link(file,label): return f'<a href="{prefix}{file}">{label}</a>'
    items=''
    for category, file in [('Domestic','domestic-holidays.html'),('International','international-holidays.html')]:
        dests=sorted({p['destination'] for p in LIVE if p['category']==category or (category=='Domestic' and p['category']=='Pilgrimage')})
        options=''.join(link(file+'?'+E(urlencode({'destination':d})),E(d)) for d in dests)
        items+=f'<div class="nav-dropdown">{link(file,category)}<button class="destination-toggle" type="button" aria-expanded="false" aria-controls="{category.lower()}-menu" aria-label="Show {category.lower()} destinations">⌄</button><div class="nav-dropdown-menu" id="{category.lower()}-menu">{options}</div></div>'
    items+= ''.join(link(f,l) for f,l in [('group-tours.html','Group Tours'),('about.html','About Us'),('contact.html','Contact')])
    items+=f'<a class="nav-cta" href="{prefix}plan-my-holiday.html">Get a Quote</a>'
    return f'<header class="site-header"><div class="container header-inner"><a class="brand" href="{prefix}index.html" aria-label="Modi Holidays home">{brand_image(prefix)}</a><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open navigation menu">☰ Menu</button><nav class="nav" id="primary-nav" aria-label="Primary navigation">{items}</nav></div></header>'

HOME = (ROOT/'index.html').read_text(encoding='utf-8')
FOOTER = (ROOT/'templates/public-footer.html').read_text(encoding='utf-8-sig')
FOOTER = contacts(FOOTER)
FOOTER = re.sub(r'href="mailto:hello@modiholidays.in"', '', FOOTER)
def footer(prefix=''):
    # Prefix only page-relative references. Root-relative routes (including legal
    # policy routes) and protocol-relative URLs must remain unchanged on tour pages.
    return re.sub(r'(href|src)="(?!https?:|mailto:|tel:|#|/)([^"]+)"',lambda m:f'{m[1]}="{prefix}{m[2]}"',FOOTER)

def metadata(text, file):
    prefix='../' if file.startswith('tours/') else ''
    # Only logo-related metadata changes; catalogue titles, descriptions and canonicals remain intact.
    text=re.sub(r'<link[^>]*rel="(?:icon|apple-touch-icon|manifest)"[^>]*>','',text)
    text=re.sub(r'<meta name="theme-color"[^>]*>','',text)
    text=re.sub(r'<img[^>]*class="footer-brand"[^>]*>',lambda _:brand_image(prefix,True),text)
    brand_head=(f'<meta name="theme-color" content="#55234B">'
        f'<link rel="icon" type="image/png" sizes="32x32" href="{prefix}assets/brand/favicon-light-32.png">'
        f'<link rel="icon" type="image/png" sizes="16x16" href="{prefix}assets/brand/favicon-light-16.png" media="(prefers-color-scheme: light)">'
        f'<link rel="icon" type="image/png" sizes="32x32" href="{prefix}assets/brand/favicon-light-32.png" media="(prefers-color-scheme: light)">'
        f'<link rel="icon" type="image/png" sizes="48x48" href="{prefix}assets/brand/favicon-light-48.png" media="(prefers-color-scheme: light)">'
        f'<link rel="icon" type="image/png" sizes="16x16" href="{prefix}assets/brand/favicon-dark-16.png" media="(prefers-color-scheme: dark)">'
        f'<link rel="icon" type="image/png" sizes="32x32" href="{prefix}assets/brand/favicon-dark-32.png" media="(prefers-color-scheme: dark)">'
        f'<link rel="icon" type="image/png" sizes="48x48" href="{prefix}assets/brand/favicon-dark-48.png" media="(prefers-color-scheme: dark)">'
        f'<link rel="apple-touch-icon" sizes="180x180" href="{prefix}assets/brand/apple-touch-icon.png">'
        f'<link rel="manifest" href="{prefix}assets/brand/site-v2.webmanifest">')
    text=text.replace('</head>',brand_head+'</head>')
    text=re.sub(r'<link rel="stylesheet" href="(?:\.\./)?assets/brand.css">','',text)
    if 'assets/launch.css' not in text:
        prefix='../' if file.startswith('tours/') else ''
        text=text.replace('</head>',f'<link rel="stylesheet" href="{prefix}assets/launch.css"></head>')
    seen=set()
    def dedupe(m):
        key=m[0]
        if key in seen:return ''
        seen.add(key);return key
    text=re.sub(r'<script type="application/ld\+json">.*?</script>',dedupe,text,flags=re.S)
    text=re.sub(r'<meta (?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*>','',text)
    title=re.search(r'<title>(.*?)</title>',text,re.S)
    desc=re.search(r'<meta name="description" content="([^"]*)"',text)
    extra=f'<meta property="og:type" content="website"><meta property="og:url" content="{DOMAIN}{file}"><meta property="og:site_name" content="Modi Holidays"><meta name="twitter:card" content="summary_large_image">'
    if title:extra+=f'<meta property="og:title" content="{title[1]}">'
    if desc:extra+=f'<meta property="og:description" content="{desc[1]}">'
    selected=next((p for p in LIVE if file=='tours/'+p['slug']+'.html'),None)
    image=PHOTOS.get(selected['id'],{}).get('image') if selected else 'assets/brand/social-sharing.png'
    if image:extra+=f'<meta property="og:image" content="{DOMAIN}{image}">'
    return text.replace('</head>',f'<link rel="stylesheet" href="{prefix}assets/brand.css">'+extra+'</head>')

for path in ROOT.glob('*.html'):
    if path.name in ['index.html','homepage-prototype.html','admin.html']:continue
    text=path.read_text(encoding='utf-8')
    if '<header' in text:text=re.sub(r'<header.*?</header>',navigation(),text,count=1,flags=re.S)
    else:text=text.replace('<body>','<body>'+navigation())
    if path.name=='admin.html':
        for tag in ['<meta name="robots" content="noindex,nofollow">','<meta name="description" content="Local package editor for Modi Holidays maintainers. Changes require a GitHub commit.">','<link rel="canonical" href="https://modiholidays.in/admin.html">']:
            key='name="'+('robots' if 'robots' in tag else 'description')+'"' if '<meta' in tag else 'rel="canonical"'
            if key not in text:text=text.replace('</head>',tag+'</head>')
    text=re.sub(r'<script[^>]*src="assets/(?:destination-photos|domestic-catalogue|packages)\.js"[^>]*></script>','',text)
    text=text.replace('+91 XXXXX XXXXX','Phone setup pending').replace('>hello@modiholidays.in<','>Email setup pending<')
    text=text.replace('href="mailto:hello@modiholidays.in"','')
    for script in ['config.js','main.js']:
        if f'src="assets/{script}"' not in text:text=text.replace('</body>',f'<script src="assets/{script}"></script></body>')
    if path.name=='admin.html':text=text.replace('name="image" type="url"','name="image" type="text"')
    text=text.replace('Browse 12 suggested journeys','Browse 140 suggested journeys')
    # Replace the remaining prototype stock photos and illustrations with attributed local assets.
    if path.name in ['index.html','about.html','group-tours.html']:
        def refresh_figure(match):
            id_match=re.search(r'data-package-photo="(MH-\d+)"',match[0]) or re.search(r'photos/(mh-\d+)',match[0])
            p=next((p for p in LIVE if id_match and p['id']==id_match[1].upper()),None)
            return photo(p) if p else ''
        text=re.sub(r'<figure class="destination-photo-wrap".*?</figure>',refresh_figure,text,flags=re.S)
        hero=PHOTOS.get(SETTINGS['homeHeroPackageId'])
        if hero:
            replacement=f'<img class="hero-image" src="{E(hero["image"])}" alt="{E(hero["alt"])}" fetchpriority="high" width="1280" height="850">'
            text=re.sub(r'<img class="hero-image"[^>]*>(?:<p class="photo-credit">.*?</p>)?',lambda _:replacement,text,flags=re.S)
        mapping={'Domestic holidays':'MH-001','International holidays':'MH-126','Group & pilgrimage tours':'MH-010','Travellers enjoying a scenic outdoor holiday':'MH-003','Travellers spending time together outdoors':'MH-003','Private family groups':'MH-001',"Friends’ group tours":'MH-042',"Friends\' group tours":'MH-042','Group itinerary planning':'MH-008','Kerala':'MH-003','Himachal Pradesh':'MH-002','Singapore':'MH-109'}
        def migrate_image(match):
            tag=match[0]
            if 'assets/logo.svg' in tag:return tag
            if 'hero-image' in tag:
                m=PHOTOS.get(SETTINGS['homeHeroPackageId'])
                if not m:return tag
                return f'<img class="hero-image" src="{E(m["image"])}" alt="{E(m["alt"])}" fetchpriority="high" width="1280" height="850">'
            alt=re.search(r'alt="([^"]*)"',tag)
            id=mapping.get(html.unescape(alt[1]) if alt else '', 'MH-003')
            p=next((p for p in LIVE if p['id']==id),None)
            return photo(p) if p else tag
        # Migrate once; subsequent builds refresh the generated featured section below.
        text=re.sub(r'<img[^>]*(?:images.unsplash.com|assets/destinations/)[^>]*>',migrate_image,text)
        if path.name=='index.html':
            featured=[p for id in SETTINGS['featuredPackageIds'] for p in LIVE if p['id']==id]
            section='<section class="section section-soft" id="featured-journeys"><div class="container"><p class="kicker">A little inspiration</p><h2>Journeys worth making time for</h2><p>Start with an itinerary. Make the details your own.</p><div class="grid grid-3">'+''.join(card(p) for p in featured)+'</div><p class="mt-2"><a class="btn btn-outline-dark" href="packages.html">Explore all 140 journeys ↗</a></p></div></section>'
            if 'id="featured-journeys"' in text:text=re.sub(r'<section[^>]*id="featured-journeys".*?</section>',lambda _:section,text,flags=re.S)
            else:text=re.sub(r'<section[^>]*>(?:(?!</section>).)*A little inspiration.*?</section>',lambda _:section,text,flags=re.S|re.I)
    if path.name=='package.html':
        text=text.replace('</body>','<script defer src="assets/package-redirect.js"></script></body>') if 'package-redirect.js' not in text else text
    if path.name in ['packages.html','domestic-holidays.html','international-holidays.html','pilgrimage-tours.html']:
        categories={'domestic-holidays.html':['Domestic','Pilgrimage'],'international-holidays.html':['International'],'pilgrimage-tours.html':['Pilgrimage']}.get(path.name,['Domestic','Pilgrimage','International'])
        packages=[p for p in LIVE if p['category'] in categories]
        label={'packages.html':'All holiday packages','domestic-holidays.html':'Domestic holidays & pilgrimages','international-holidays.html':'International holidays','pilgrimage-tours.html':'Pilgrimage journeys'}[path.name]
        options=''.join(f'<option value="{E(c)}">{E(c)}</option>' for c in categories)
        dests=''.join(f'<option>{E(d)}</option>' for d in sorted({p['destination'] for p in packages}))
        lengths = ''.join(f'<option value="{n}">{n} Days</option>' for n in sorted({trip_days(p) for p in packages}))
        if any(trip_days(p) >= 12 for p in packages):
            lengths += '<option value="12+">12+ Days</option>'
        content=f'<main id="main"><section class="page-hero"><div class="container"><div class="breadcrumb"><a href="index.html">Home</a> / {label}</div><p class="kicker">Made for your kind of journey</p><h1>{label}</h1><p>Discover routes worth travelling. Choose a destination, explore a day-by-day itinerary and ask us to tailor the details to you.</p></div></section><section class="section"><div class="container"><div class="catalogue-heading"><h2>Find your next escape</h2><p id="catalogue-count" role="status">Showing {len(packages)} of {len(packages)} tours</p></div><div class="domestic-filter-bar"><label>Search tours<input id="catalogue-search" type="search" placeholder="Destination, package or city"></label><label>Destination<select id="catalogue-destination"><option value="">All destinations</option>{dests}</select></label><label>Tour type<select id="catalogue-category"><option value="">All {"categories" if len(categories)==3 else "tours"}</option>{options}</select></label><label>Trip duration<select id="catalogue-days"><option value="">All durations</option>{lengths}</select></label></div><button class="btn btn-outline-dark" id="catalogue-reset" type="button">Reset filters</button><p id="catalogue-empty" hidden>No matching tours. Try another destination or reset your filters.</p><div class="grid grid-3 catalogue-grid" id="catalogue-list">'+''.join(card(p, duration_filter=True) for p in packages)+'</div><p class="note mt-2">All itineraries are planning suggestions. Prices, accommodation, activities and availability require a written quotation. No departure is guaranteed.</p></div></section></main>'
        text=re.sub(r'<main.*?</main>',lambda _:content,text,count=1,flags=re.S)
        text=re.sub(r'<script[^>]*src="assets/catalogue.js"[^>]*></script>','',text)
        text=text.replace('</body>','<script defer src="assets/catalogue.js"></script></body>')
    write(path,metadata(text,path.name))

for p in LIVE:
    canonical=DOMAIN+'tours/'+p['slug']+'.html'
    faqs=p.get('faq',[])
    ld={'@context':'https://schema.org','@graph':[{'@type':'TouristTrip','name':p['name'],'description':p['summary'],'url':canonical,'provider':{'@type':'TravelAgency','name':'Modi Holidays','url':DOMAIN},'itinerary':{'@type':'ItemList','itemListElement':[{'@type':'ListItem','position':i+1,'name':f'Day {i+1}','description':d} for i,d in enumerate(p['days'])]}},{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'Home','item':DOMAIN},{'@type':'ListItem','position':2,'name':'Packages','item':DOMAIN+'packages.html'},{'@type':'ListItem','position':3,'name':p['name'],'item':canonical}]}]}
    if faqs:ld['@graph'].append({'@type':'FAQPage','mainEntity':[{'@type':'Question','name':f['question'],'acceptedAnswer':{'@type':'Answer','text':f['answer']}} for f in faqs]})
    related=[x for x in LIVE if x['id']!=p['id'] and x['destination']==p['destination']][:3]
    if not related:related=[x for x in LIVE if x['id']!=p['id'] and x['category']==p['category']][:3]
    days=''.join(f'<section class="itinerary-day"><h3>Day {i+1}</h3><p>{E(d)}</p></section>' for i,d in enumerate(p['days']))
    faq=''.join(f'<details><summary>{E(f["question"])}</summary><p>{E(f["answer"])}</p></details>' for f in faqs)
    quote_url='../plan-my-holiday.html?'+E(urlencode({'destination':p['name']}))
    terms=''.join(f'<h2>{label}</h2><ul>'+''.join(f'<li>{E(v)}</li>' for v in p[field])+'</ul>' for label,field in [('Verified inclusions','inclusions'),('Verified exclusions','exclusions')] if p.get(field+'Verified') is True)
    page=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{E(p['name'])} | {E(p['duration'])} | Modi Holidays</title><meta name="description" content="{E(p['summary'])}. Explore {E(', '.join(p['route']))} on this {E(p['duration'])} suggested itinerary. Request a personalised quote."><link rel="canonical" href="{canonical}"><link rel="icon" href="../assets/logo.svg"><link rel="stylesheet" href="../assets/styles.css"><script type="application/ld+json">{json.dumps(ld,ensure_ascii=False).replace('<',chr(92)+'u003c')}</script></head><body><a class="skip-link" href="#main">Skip to content</a>{navigation('../')}<main id="main"><section class="page-hero"><div class="container"><div class="breadcrumb"><a href="../index.html">Home</a> / <a href="../packages.html">Packages</a> / {E(p['name'])}</div><p class="kicker">{E(p['category'])} · {E(p['destination'])} · {E(p['duration'])}</p><h1>{E(p['name'])}</h1><p>{E(p['summary'])}</p></div></section><section class="section"><div class="container package-detail-layout"><article>{photo(p,'../',True)}<h2>Places covered</h2><p>{E(' → '.join(p['route']))}</p><h2>Your day-by-day journey</h2><p class="muted">Suggested itinerary. Attractions, travel times and arrangements are subject to your written quote and local conditions.</p><div class="itinerary">{days}</div>{terms}<h2>Before you travel</h2><p>Accommodation, meals, transport, tickets, permits, inclusions and exclusions are confirmed only in your written quotation. Share accessibility needs, children's ages and your preferred pace when enquiring. Activities depend on weather, local access and availability.</p><h2>Frequently asked questions</h2>{faq}</article><aside class="package-aside"><div class="card-body"><p class="kicker">{E(p['duration'])}</p><h2>Make it your journey</h2><p>Share your dates, departure city and traveller details. We will prepare a personalised proposal.</p><a class="btn btn-primary" href="{quote_url}">Request a quote ↗</a><p><a class="btn btn-outline-dark" href="{quote_url}" data-whatsapp data-message="{E('Hello Modi Holidays, I am interested in '+p['name']+' ('+p['id']+'), '+p['duration']+'. Please help me plan dates, travellers and a quotation.',quote=True)}">Enquire on WhatsApp</a></p><p class="form-help" data-contact-status></p><p>No online payment. No booking is confirmed until agreed in writing.</p></div></aside></div></section><section class="section section-soft"><div class="container"><p class="kicker">More journeys to consider</p><h2>Related packages</h2><div class="grid grid-3">{''.join(card(x,'../') for x in related)}</div></div></section></main>{footer('../')}<script src="../assets/config.js"></script><script src="../assets/main.js"></script></body></html>'''
    write(ROOT/'tours'/f'{p["slug"]}.html',metadata(page,'tours/'+p['slug']+'.html'))

expected={p['slug']+'.html' for p in LIVE}
for path in (ROOT/'tours').glob('*.html'):
    if path.name not in expected:path.unlink()
urls=[p.name for p in ROOT.glob('*.html') if p.name not in ['admin.html','404.html','package.html']]+['tours/'+p['slug']+'.html' for p in LIVE]
import subprocess, sys
subprocess.run([sys.executable,str(ROOT/'scripts/apply-public-brand.py')],check=True)
subprocess.run([sys.executable,str(ROOT/'scripts/render-homepage.py')],check=True)
photography_credits_page()
print(f'Built {len(LIVE)} tour pages and four complete static catalogues; source records unchanged.')
