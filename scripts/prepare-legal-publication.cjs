#!/usr/bin/env node
'use strict';

// Creates private, customer-facing HTML review copies from the latest benchmarked
// owner-review text. The resulting pages remain noindex and are excluded from dist
// until an exact-version owner approval record is supplied.
const fs = require('node:fs');
const path = require('node:path');
const { POLICY_FILES, STAGING_RELATIVE, APPROVAL_RELATIVE, sha256File } = require('./legal-policy-approval.cjs');

const ROOT = path.resolve(__dirname, '..');
const STAGING = path.join(ROOT, STAGING_RELATIVE);
const DOCS = [
  { file: 'privacy.html', source: 'PRIVACY-POLICY-BENCHMARKED-PROPOSED.md', title: 'Privacy Policy', label: 'Privacy' },
  { file: 'terms.html', source: 'TERMS-AND-CONDITIONS-BENCHMARKED-PROPOSED.md', title: 'Terms & Conditions', label: 'Terms' },
  { file: 'cancellation.html', source: 'CANCELLATION-REFUND-BENCHMARKED-PROPOSED.md', title: 'Cancellation & Refund Policy', label: 'Cancellation & Refund' }
];

function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function inlineMarkdown(value) {
  const tokens = [];
  let text = value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    if (!/^(?:https:\/\/|mailto:|tel:)/i.test(href)) throw new Error(`Unsupported link in policy source: ${href}`);
    const token = `@@TOKEN${tokens.length}@@`;
    tokens.push(`<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`);
    return token;
  });
  text = escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  return text.replace(/@@TOKEN(\d+)@@/g, (_m, index) => tokens[Number(index)]);
}

function markdownBody(markdown) {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const content = [];
  let skippingIntro = true;
  let paragraph = [];
  let list = [];
  const flushParagraph = () => {
    if (paragraph.length) content.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) content.push(`<ul>${list.map(item => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`);
    list = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (/^##\s+Internal publication holds\b/i.test(line)) break;
    if (!line) { flushParagraph(); flushList(); continue; }
    if (/^#\s/.test(line)) { flushParagraph(); flushList(); continue; }
    if (skippingIntro && (/^\*\*Status:/i.test(line) || /^\*\*Effective date:/i.test(line))) continue;
    skippingIntro = false;
    if (/^###\s+/.test(line) || /^##\s+/.test(line)) {
      flushParagraph(); flushList();
      const level = line.startsWith('###') ? 'h3' : 'h2';
      content.push(`<${level}>${inlineMarkdown(line.replace(/^#{2,3}\s+/, ''))}</${level}>`);
      continue;
    }
    const item = line.match(/^[-*]\s+(.+)$/);
    if (item) { flushParagraph(); list.push(item[1]); continue; }
    flushList(); paragraph.push(line);
  }
  flushParagraph(); flushList();
  return content.join('\n');
}

function renderPage(doc, body, header, footer) {
  const canonical = `https://modiholidays.in/${doc.file.replace(/\.html$/, '')}`;
  const description = `${doc.title} for Modi Holidays customers. Contact Modi Holidays by email or WhatsApp for support.`;
  return `<!-- MH_POLICY_REVIEW_PENDING: not for publication until exact-version owner approval -->
<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(doc.title)} | Modi Holidays</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website"><meta property="og:url" content="${canonical}"><meta property="og:site_name" content="Modi Holidays"><meta property="og:title" content="${escapeHtml(doc.title)} | Modi Holidays"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:image" content="https://modiholidays.in/assets/brand/social-sharing.png">
<meta name="theme-color" content="#55234B">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="/assets/launch.css"><link rel="stylesheet" href="/assets/brand.css"><link rel="stylesheet" href="/assets/bespoke/public.css">
<style>.policy-content{max-width:860px}.policy-content h2{margin-top:2rem}.policy-content h3{margin-top:1.4rem}.policy-content li{margin:.5rem 0}</style>
</head><body>
${header}
<main id="main"><section class="page-hero"><div class="container"><div class="breadcrumb"><a href="/">Home</a> / ${escapeHtml(doc.label)}</div><h1>${escapeHtml(doc.title)}</h1></div></section>
<section class="section"><div class="container prose policy-content"><article>${body}</article></div></section></main>
${footer}
<script src="/assets/config.js"></script><script src="/assets/main.js"></script>
</body></html>
`;
}

function prepare() {
  const sourceDir = path.join(ROOT, 'owner-review-legal');
  fs.mkdirSync(STAGING, { recursive: true });
  const headerMatch = fs.readFileSync(path.join(ROOT, 'terms.html'), 'utf8').match(/<header\b[\s\S]*?<\/header>/i);
  if (!headerMatch) throw new Error('Existing public header template not found in terms.html');
  const footer = fs.readFileSync(path.join(ROOT, 'templates', 'public-footer.html'), 'utf8');
  const hashes = {};
  for (const doc of DOCS) {
    const source = path.join(sourceDir, doc.source);
    if (!fs.existsSync(source)) throw new Error(`Latest benchmarked source not found: ${doc.source}`);
    const body = markdownBody(fs.readFileSync(source, 'utf8'));
    const html = renderPage(doc, body, headerMatch[0], footer);
    const destination = path.join(STAGING, doc.file);
    fs.writeFileSync(destination, html, 'utf8');
    hashes[doc.file] = sha256File(destination);
  }
  const manifest = {
    schemaVersion: 1,
    status: 'pending_owner_approval',
    approvedAt: null,
    approvalReference: null,
    documentHashes: hashes
  };
  fs.writeFileSync(path.join(ROOT, APPROVAL_RELATIVE), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { pages: POLICY_FILES.length, status: manifest.status, staging: path.relative(ROOT, STAGING) };
}

if (require.main === module) {
  try {
    const result = prepare();
    console.log(`Prepared ${result.pages} private legal review pages at ${result.staging}; publication status: ${result.status}.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { prepare, markdownBody, inlineMarkdown };
