'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const ROOT = path.resolve(__dirname, '..');
const { markdownBody } = require('./prepare-legal-publication.cjs');
const { POLICY_FILES, STAGING_RELATIVE, APPROVAL_RELATIVE, sha256File, evaluatePolicyApproval, publicLegalHtml } = require('./legal-policy-approval.cjs');
const { assemble, placePolicyPages } = require('./build-cloudflare-pages.cjs');

test('customer-facing renderer preserves wording and omits only draft metadata and internal publication holds', () => {
  const source = [
    '# Policy (Proposed)',
    '**Status: Proposed, not approved.**',
    '**Effective date:** pending',
    'A website request is an enquiry, not a booking.',
    '## 1. Customer terms',
    'Package-specific terms apply.',
    '## Internal publication holds — remove from customer-facing copy only after resolved',
    '- Counsel review pending.'
  ].join('\n\n');
  const html = markdownBody(source);
  assert.match(html, /A website request is an enquiry, not a booking\./);
  assert.match(html, /Package-specific terms apply\./);
  assert.doesNotMatch(html, /Proposed, not approved|Effective date|Internal publication holds|Counsel review pending/);
});

test('legal publication is closed by default and opens only for exact owner-approved versions', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'modi-legal-gate-'));
  const stage = path.join(temp, STAGING_RELATIVE);
  fs.mkdirSync(stage, { recursive: true });
  try {
    const documentHashes = {};
    for (const file of POLICY_FILES) {
      fs.writeFileSync(path.join(stage, file), `<!doctype html><meta name="robots" content="noindex,nofollow"><!-- MH_POLICY_REVIEW_PENDING: hold -->${file}`);
      documentHashes[file] = sha256File(path.join(stage, file));
    }
    const manifestPath = path.join(temp, APPROVAL_RELATIVE);
    fs.writeFileSync(manifestPath, JSON.stringify({ status: 'pending_owner_approval', approvalReference: null, approvedAt: null, documentHashes }));
    assert.equal(evaluatePolicyApproval(temp).approved, false);

    fs.writeFileSync(manifestPath, JSON.stringify({
      status: 'owner_approved', approvalReference: 'owner-confirmed exact-version approval',
      approvedAt: '2026-11-30T00:00:00Z', documentHashes
    }));
    assert.equal(evaluatePolicyApproval(temp).approved, true);
    assert.doesNotMatch(publicLegalHtml(fs.readFileSync(path.join(stage, POLICY_FILES[0]), 'utf8')), /noindex|MH_POLICY_REVIEW_PENDING/);

    fs.appendFileSync(path.join(stage, POLICY_FILES[0]), ' changed');
    assert.equal(evaluatePolicyApproval(temp).approved, false, 'changed content must invalidate approval');

    const pendingDate = '<p>[Effective date pending owner approval]</p>';
    fs.writeFileSync(path.join(stage, POLICY_FILES[0]), pendingDate);
    documentHashes[POLICY_FILES[0]] = sha256File(path.join(stage, POLICY_FILES[0]));
    fs.writeFileSync(manifestPath, JSON.stringify({
      status: 'owner_approved', approvalReference: 'owner-confirmed exact-version approval',
      approvedAt: '2026-11-30T00:00:00Z', documentHashes
    }));
    assert.equal(evaluatePolicyApproval(temp).approved, false, 'approval must not publish an unresolved effective-date placeholder');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('staged approved pages retain document-specific effective dates and exact-version hashes', () => {
  const stage = path.join(ROOT, STAGING_RELATIVE);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, APPROVAL_RELATIVE), 'utf8'));
  assert.deepEqual(manifest.documentEffectiveDates, {
    'privacy.html': 'The date this revision is first published on modiholidays.in',
    'terms.html': '2026-12-01',
    'cancellation.html': '2026-12-01'
  });
  assert.ok(['pending_owner_approval', 'owner_approved'].includes(manifest.status));
  if (manifest.status === 'pending_owner_approval') {
    assert.equal(manifest.approvedAt, null);
    assert.equal(manifest.approvalReference, null);
    assert.equal(evaluatePolicyApproval(ROOT).approved, false);
  } else {
    assert.equal(evaluatePolicyApproval(ROOT).approved, true);
  }

  for (const file of POLICY_FILES) {
    const fullPath = path.join(stage, file);
    const html = fs.readFileSync(fullPath, 'utf8');
    assert.equal(manifest.documentHashes[file], sha256File(fullPath), `${file} hash must match the exact reviewed copy`);
    if (file === 'privacy.html') {
      assert.match(html, /Effective date:<\/strong> This revision takes effect on the date it is first published on modiholidays\.in\./, `${file} publication-based effective date`);
    } else {
      assert.match(html, /Effective date:<\/strong> 1 December 2026/, `${file} existing date`);
    }
    assert.doesNotMatch(html, /\[Effective date pending owner approval\]/i, `${file} must not show a placeholder date`);
    assert.match(html, /Harsh Modi/, `${file} authorised proprietor/grievance identity`);
    assert.match(html, /Proprietor &amp; Grievance Officer/, `${file} authorised designation`);
    assert.match(html, /modiholidays15@gmail\.com/, `${file} public grievance email`);
    assert.match(html, /\+91 76660 18401/, `${file} public WhatsApp contact`);
  }
});

test('artifact publisher strips review controls only for approved pages and keeps review output noindex', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'modi-policy-output-'));
  const deploy = path.join(temp, 'deploy');
  const review = path.join(temp, 'review');
  fs.mkdirSync(deploy); fs.mkdirSync(review);
  const pages = Object.fromEntries(POLICY_FILES.map(file => [file, `<!-- MH_POLICY_REVIEW_PENDING: hold --><head><meta name="robots" content="noindex,nofollow"></head><a href="terms.html">Terms</a>`]));
  try {
    assert.equal(placePolicyPages(deploy, pages, null, 'deploy'), 3);
    const published = fs.readFileSync(path.join(deploy, 'terms.html'), 'utf8');
    assert.doesNotMatch(published, /noindex|MH_POLICY_REVIEW_PENDING/);
    assert.match(published, /href="\/terms"/);
    assert.match(published, /rel="icon"[^>]+favicon-light-32\.png/);

    assert.equal(placePolicyPages(review, null, pages, 'review'), 3);
    assert.ok(fs.existsSync(path.join(review, 'privacy', 'index.html')));
    assert.ok(fs.existsSync(path.join(review, 'cancellation', 'index.html')));
    assert.match(fs.readFileSync(path.join(review, 'privacy.html'), 'utf8'), /noindex,nofollow/);
    assert.ok(fs.existsSync(path.join(review, 'LOCAL-LEGAL-REVIEW-ONLY.txt')));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('local review build serves all three extensionless routes and footer links', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'modi-legal-route-fixture-'));
  const review = path.join(temp, 'dist-legal-review');
  fs.mkdirSync(review);
  const labels = {
    'privacy.html': 'Privacy Policy',
    'terms.html': 'Terms &amp; Conditions',
    'cancellation.html': 'Cancellation &amp; Refund Policy'
  };
  const footer = POLICY_FILES.map(file => `<a href="/${file.replace(/\.html$/, '')}">${labels[file]}</a>`).join(' ');
  const pages = Object.fromEntries(POLICY_FILES.map(file => [file,
    `<!doctype html><html><head><title>${labels[file]}</title></head><body><h1>${labels[file]}</h1><p>[Effective date pending owner approval]</p>${footer}</body></html>`
  ]));
  placePolicyPages(review, null, pages, 'review');
  assert.ok(fs.existsSync(path.join(review, 'LOCAL-LEGAL-REVIEW-ONLY.txt')));
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '');
    const file = path.join(review, pathname || 'index.html', 'index.html');
    if (!fs.existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    for (const [route, title] of [['privacy', 'Privacy Policy'], ['terms', 'Terms &amp; Conditions'], ['cancellation', 'Cancellation &amp; Refund Policy']]) {
      const response = await fetch(`http://127.0.0.1:${address.port}/${route}`);
      assert.equal(response.status, 200, `/${route}`);
      const html = await response.text();
      assert.ok(html.includes(`<h1>${title}</h1>`), `/${route} title`);
      assert.match(html, /name="robots" content="noindex,nofollow"/);
      assert.match(html, /\[Effective date pending owner approval\]/);
      for (const requiredLink of ['/privacy', '/terms', '/cancellation']) {
        assert.match(html, new RegExp(`href=["']${requiredLink}["']`), `/${route} footer missing ${requiredLink}`);
        const linked = await fetch(`http://127.0.0.1:${address.port}${requiredLink}`);
        assert.equal(linked.status, 200, `${requiredLink} from /${route} footer`);
      }
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('actual staged policy pages resolve on extensionless review routes with all footer links', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'modi-staged-policy-review-'));
  const review = path.join(temp, 'dist-legal-review');
  fs.mkdirSync(review);
  const pages = Object.fromEntries(POLICY_FILES.map(file => [file, fs.readFileSync(path.join(ROOT, STAGING_RELATIVE, file), 'utf8')]));
  placePolicyPages(review, null, pages, 'review');
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '');
    const file = path.join(review, pathname || 'index.html', 'index.html');
    if (!fs.existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    for (const [route, file] of [['privacy', 'privacy.html'], ['terms', 'terms.html'], ['cancellation', 'cancellation.html']]) {
      const response = await fetch(`http://127.0.0.1:${address.port}/${route}`);
      assert.equal(response.status, 200, `/${route}`);
      const html = await response.text();
      assert.match(html, new RegExp(`<link rel="canonical" href="https://modiholidays\\.in/${route}">`));
      assert.match(html, /name="robots" content="noindex,nofollow"/);
      if (file === 'privacy.html') {
        assert.match(html, /This revision takes effect on the date it is first published on modiholidays\.in\./);
      } else {
        assert.match(html, /1 December 2026/);
      }
      assert.match(html, /Harsh Modi/);
      assert.match(html, /Proprietor &amp; Grievance Officer/);
      assert.equal(html.includes(`[Effective date pending owner approval]`), false, file);
      for (const target of ['/privacy', '/terms', '/cancellation']) {
        assert.match(html, new RegExp(`href=["']${target}["']`), `${file} footer missing ${target}`);
        assert.equal((await fetch(`http://127.0.0.1:${address.port}${target}`)).status, 200, `${target} linked from ${file}`);
      }
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('published policy routes use root-relative shared assets and the homepage header/footer shell', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'modi-policy-public-assets-'));
  const publicRoot = path.join(temp, 'dist');
  assemble(publicRoot);
  const mimeTypes = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '');
    const exact = path.join(publicRoot, pathname || 'index.html');
    const file = fs.existsSync(exact) && fs.statSync(exact).isFile()
      ? exact
      : path.join(publicRoot, `${pathname}.html`);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': `${mimeTypes[path.extname(file)] || 'text/html'}; charset=utf-8` });
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const home = await (await fetch(`${origin}/`)).text();
    const about = await (await fetch(`${origin}/about`)).text();
    const requiredShellClasses = ['site-header', 'header-inner', 'brand', 'menu-toggle', 'nav', 'site-footer', 'footer-grid', 'footer-bottom'];
    for (const route of ['privacy', 'terms', 'cancellation']) {
      const response = await fetch(`${origin}/${route}`);
      assert.equal(response.status, 200, `/${route}`);
      const html = await response.text();
      for (const className of requiredShellClasses) {
        // Approved policy pages keep the existing public shell used by About; the
        // homepage's bespoke footer is intentionally a separate approved design.
        const baseline = about;
        assert.match(baseline, new RegExp(`class=["'][^"']*\\b${className}\\b`), `approved public shell missing ${className}`);
        assert.match(html, new RegExp(`class=["'][^"']*\\b${className}\\b`), `/${route} missing shared ${className}`);
      }
      assert.match(html, /href="\/assets\/styles\.css"/, `/${route} must load the shared structural stylesheet`);
      assert.match(html, /href="\/assets\/launch\.css"/);
      assert.match(html, /href="\/assets\/brand\.css"/);
      assert.match(html, /href="\/assets\/bespoke\/public\.css"/);
      assert.match(html, /src="\/assets\/brand\/approved\/modi-holidays-logo-light-background\.png"/);
      assert.match(html, /src="\/assets\/brand\/approved\/modi-holidays-logo-dark-background\.png"/);
      assert.match(html, /src="\/assets\/main\.js"/);
      assert.doesNotMatch(html, /(?:href|src|poster|data-src)=["'](?:\.\.?\/)*assets\//i, `/${route} has a route-relative asset URL`);

      const assetUrls = [...html.matchAll(/(?:href|src|poster|data-src)=["'](\/assets\/[^"']+)["']/gi)].map(match => match[1]);
      for (const assetUrl of new Set(assetUrls)) {
        const assetResponse = await fetch(new URL(assetUrl, `${origin}/${route}`));
        assert.equal(assetResponse.status, 200, `${route} asset ${assetUrl}`);
      }
    }

    const brandCss = await (await fetch(`${origin}/assets/brand.css`)).text();
    const publicCss = await (await fetch(`${origin}/assets/bespoke/public.css`)).text();
    for (const css of [brandCss, publicCss]) {
      const fontImport = css.match(/@import\s+url\(['"]?(https:\/\/fonts\.googleapis\.com\/[^)'"\s]+)['"]?\)/i)?.[1];
      assert.ok(fontImport, 'shared CSS must retain the absolute Google Fonts stylesheet URL');
      assert.equal(new URL(fontImport).origin, 'https://fonts.googleapis.com');
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
