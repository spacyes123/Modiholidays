'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { markdownBody } = require('./prepare-legal-publication.cjs');
const { POLICY_FILES, STAGING_RELATIVE, APPROVAL_RELATIVE, sha256File, evaluatePolicyApproval, publicLegalHtml } = require('./legal-policy-approval.cjs');
const { placePolicyPages } = require('./build-cloudflare-pages.cjs');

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
test('owner-authorised public identity and complaint process are present while exact-version approval remains pending', () => {
  const root = path.resolve(__dirname, '..');
  const stage = path.join(root, STAGING_RELATIVE);
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'approval.json'), 'utf8'));
  assert.equal(manifest.status, 'pending_owner_approval');
  assert.equal(manifest.approvedAt, null);
  assert.equal(manifest.approvalReference, null);
  assert.equal(manifest.ownerConfirmedDisclosures.principalBusinessAddressVerified, false);
  assert.match(manifest.ownerConfirmedDisclosures.scope, /does not approve or activate these exact policies/);
  for (const file of POLICY_FILES) {
    const html = fs.readFileSync(path.join(stage, file), 'utf8');
    assert.equal(sha256File(path.join(stage, file)), manifest.documentHashes[file], `${file} approval hash`);
    assert.match(html, /Harsh Modi/);
    assert.match(html, /Proprietor &amp; Grievance Officer/);
    assert.match(html, /modiholidays15@gmail\.com/);
    assert.match(html, /\+91 76660 18401/);
    assert.match(html, /Correspondence address:/i);
    assert.doesNotMatch(html, /principal (?:business|place of business) address/i);
    assert.match(html, /48 hours/i);
    assert.match(html, /one month/i);
    assert.match(html, /1 January 2027/);
    assert.match(html, /copy of the complaint as recorded/i);
    assert.match(html, /\[Effective date pending owner approval\]/);
    for (const route of ['/privacy', '/terms', '/cancellation']) assert.match(html, new RegExp(`href=["']${route}["']`));
  }
  const privacy = fs.readFileSync(path.join(stage, 'privacy.html'), 'utf8');
  assert.match(privacy, /no CRM submission endpoint enabled/i);
});
