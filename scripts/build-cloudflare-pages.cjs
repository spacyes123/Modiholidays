#!/usr/bin/env node
'use strict';

// Assemble the already-built public site for Cloudflare Pages.
// Run only after build_site.py, prepare-seo.cjs, validate.py and tests pass.
const fs = require('node:fs');
const path = require('node:path');
const { POLICY_FILES, STAGING_RELATIVE, evaluatePolicyApproval, approvedPolicyPages, publicLegalHtml } = require('./legal-policy-approval.cjs');
const { getCallbackBuildConfig, applyCallbackBuildConfig } = require('./callback-preview-config.cjs');

const ROOT = path.resolve(__dirname, '..');
const DRAFT_PAGES = new Set(POLICY_FILES);
const OMIT_ROOT_PAGES = new Set(['admin.html', 'homepage-prototype.html', ...POLICY_FILES]);
const OMIT_UNCLEARED_REFERENCE_ASSETS = new Set([
  'assets/bespoke/f89b15baf6d11ede.webp',
  'assets/bespoke/e0c10fecd0a1d461.webp',
  'assets/bespoke/8a5168c0a0034d70.webp',
  'assets/bespoke/543917baf6ca7c4b.webp',
  'assets/bespoke/f27ed012b0617351.webp',
  'assets/bespoke/73b13e168af9ad70.webp',
  'assets/bespoke/fa0f3652c190474d.webp',
]);
const OMIT_LEGACY_BRAND_ASSETS = new Set([
  'assets/brand/icon-32.png',
  'assets/brand/icon-48.png',
  'assets/brand/icon-180.png',
  'assets/brand/icon-192.png',
  'assets/brand/icon-512.png',
  'assets/brand/site.webmanifest',
]);
const OMIT_PRIVATE_EDITOR_ASSETS = new Set(['assets/editor.js']);
const OMIT_FILE = /^(?:\.env(?:\..*)?|.*(?:secret|credential|service[-_]?role).*)$|\.(?:pem|key|sql|db|sqlite|md)$/i;
const SECRET_MARKER = /SUPABASE_SERVICE_ROLE_KEY|TURNSTILE_SECRET_KEY|INGRESS_SECRET|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/i;
const POLICY_LINK = /<a\b(?=[^>]*\bhref=["'](?:\.\.\/)?(?:\/(?:terms|cancellation|privacy)|(?:terms|cancellation|privacy)\.html)(?:[?#][^"']*)?["'])[^>]*>[\s\S]*?<\/a>/gi;
const POLICY_HREF = /\bhref=(["'])(?:\.\.\/)?(terms|cancellation|privacy)\.html([?#][^"']*)?\1/gi;

function policyLinks(html, include) {
  if (!include) return html.replace(POLICY_LINK, '');
  return html.replace(POLICY_HREF, (_match, quote, page, suffix = '') => `href=${quote}/${page}${suffix}${quote}`);
}

function placePolicyPages(output, approvedPages, reviewPages, mode = 'deploy') {
  const pages = approvedPages || (mode === 'review' ? reviewPages : null);
  if (!pages) return 0;
  for (const [name, html] of Object.entries(pages)) {
    let page = mode === 'review'
      ? html.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>')
      : publicLegalHtml(html);
    page = photographyCreditsLink(page);
    fs.writeFileSync(path.join(output, name), policyLinks(page, true), 'utf8');
    if (mode === 'review') {
      const aliasDirectory = path.join(output, name.replace(/\.html$/, ''));
      fs.mkdirSync(aliasDirectory, { recursive: true });
      fs.writeFileSync(path.join(aliasDirectory, 'index.html'), page, 'utf8');
    }
  }
  if (mode === 'review') fs.writeFileSync(path.join(output, 'LOCAL-LEGAL-REVIEW-ONLY.txt'), 'Private local review build. Contains policies that are not approved for publication. Never deploy this directory.\n', 'utf8');
  return Object.keys(pages).length;
}

function photographyCreditsLink(html) {
  if (/href=["']\/photography-credits["']/i.test(html)) return html;
  return html.replace(/<footer\b[\s\S]*?<\/footer>/i, footer => {
    const item = '<li><a href="/photography-credits">Photography Credits</a></li>';
    const listEnd = footer.lastIndexOf('</ul>');
    if (listEnd >= 0) return footer.slice(0, listEnd) + item + footer.slice(listEnd);
    return footer.replace('</footer>', '<a href="/photography-credits">Photography Credits</a></footer>');
  });
}

function analyticsPreferencesLink(html) {
  if (/data-analytics-preferences/.test(html)) return html;
  const item = '<li><a href="/privacy" data-analytics-preferences>Cookie Preferences</a></li>';
  return html.replace(/<footer\b[\s\S]*?<\/footer>/i, footer => {
    const lastListEnd = footer.lastIndexOf('</ul>');
    if (lastListEnd >= 0) return footer.slice(0, lastListEnd) + item + footer.slice(lastListEnd);
    return footer.replace('</footer>', '<p><a href="/privacy" data-analytics-preferences>Cookie Preferences</a></p></footer>');
  });
}

function escapeAttribute(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function addAnalyticsTag(html, pageUrl, packageBySlug) {
  if (/googletagmanager\.com\/gtag\/js|google-analytics\.com|\bG-[A-Z0-9]{6,}\b|\bGTM-[A-Z0-9]{6,}\b/i.test(html)) {
    throw new Error(`Existing Google tag/configuration found; refusing to add another: ${pageUrl}`);
  }
  const parsed = new URL(pageUrl);
  const tourMatch = parsed.pathname.match(/^\/tours\/([^/]+)$/);
  const tour = tourMatch ? packageBySlug.get(tourMatch[1]) : null;
  const attrs = tour
    ? ` data-page-type="tour" data-tour-id="${escapeAttribute(tour.id)}" data-destination="${escapeAttribute(tour.destination)}" data-tour-category="${escapeAttribute(tour.category)}" data-tour-duration="${escapeAttribute(tour.duration)}"`
    : '';
  const tag = `<script defer src="/assets/ga4-consent.js" data-measurement-id="G-ZVD0HEJK06"${attrs}></script>`;
  const result = html.replace(/<\/head>/i, `${tag}</head>`);
  if (result === html) throw new Error(`Cannot install GA4 tag without a closing head: ${pageUrl}`);
  const withPreferences = analyticsPreferencesLink(result);
  if (!withPreferences.includes('data-analytics-preferences')) {
    throw new Error(`Indexable page has no footer for the analytics preferences control: ${pageUrl}`);
  }
  return withPreferences;
}

function addAnalyticsToSitemapPages(output, sitemap, packages) {
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  const packageBySlug = new Map(packages.filter(pkg => pkg.published !== false).map(pkg => [pkg.slug, pkg]));
  for (const url of urls) {
    const parsed = new URL(url);
    const relative = parsed.pathname === '/' ? 'index.html' : `${decodeURIComponent(parsed.pathname.slice(1)).replace(/\/$/, '')}.html`;
    const file = path.join(output, relative);
    if (!fs.existsSync(file)) throw new Error(`Indexable sitemap page missing before analytics install: ${url}`);
    const html = fs.readFileSync(file, 'utf8');
    if (/\bnoindex\b/i.test(html.match(/<meta\s+name=["']robots["'][^>]*>/i)?.[0] || '')) {
      throw new Error(`Refusing to install analytics on a noindex page: ${url}`);
    }
    fs.writeFileSync(file, addAnalyticsTag(html, url, packageBySlug), 'utf8');
  }
  return urls.length;
}

function copyPublicTree(source, destination, includePolicyLinks, callbackConfig) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const relativePath = path.relative(ROOT, from).split(path.sep).join('/');
    if (OMIT_UNCLEARED_REFERENCE_ASSETS.has(relativePath) || OMIT_LEGACY_BRAND_ASSETS.has(relativePath) || OMIT_PRIVATE_EDITOR_ASSETS.has(relativePath) || entry.name.toLowerCase() === 'admin.html' || OMIT_FILE.test(entry.name) || /^(?:admin-app|admin|private|secrets?)$/i.test(entry.name)) continue;
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copyPublicTree(from, to, includePolicyLinks, callbackConfig);
    } else if (entry.isFile()) {
      if (relativePath === 'assets/config.js') fs.writeFileSync(to, applyCallbackBuildConfig(fs.readFileSync(from, 'utf8'), callbackConfig), 'utf8');
      else if (entry.name.endsWith('.html')) fs.writeFileSync(to, policyLinks(fs.readFileSync(from, 'utf8'), includePolicyLinks), 'utf8');
      else fs.copyFileSync(from, to);
    }
  }
}

function htmlFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...htmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(full);
  }
  return files;
}

function assemble(outputArgument, options = {}) {
  if (!outputArgument) throw new Error('Pass the Pages output directory (Cloudflare setting: dist).');
  const mode = options.mode || 'deploy';
  if (!['deploy', 'review'].includes(mode)) throw new Error(`Unknown artifact mode: ${mode}`);
  if (mode === 'review' && path.basename(path.resolve(ROOT, outputArgument)) !== 'dist-legal-review') {
    throw new Error('Review mode is limited to the local-only dist-legal-review output directory.');
  }
  const approval = evaluatePolicyApproval(ROOT);
  const approvedPages = approvedPolicyPages(ROOT);
  const includePolicies = Boolean(approvedPages) || mode === 'review';
  const output = path.resolve(ROOT, outputArgument);
  if (output === ROOT || fs.existsSync(output)) throw new Error(`Refusing to overwrite output directory: ${output}`);
  for (const input of ['assets', 'tours']) {
    const source = path.join(ROOT, input);
    const outputInSource = path.relative(source, output);
    const sourceInOutput = path.relative(output, source);
    if ((outputInSource === '' || (!outputInSource.startsWith('..') && !path.isAbsolute(outputInSource))) ||
        (sourceInOutput === '' || (!sourceInOutput.startsWith('..') && !path.isAbsolute(sourceInOutput)))) {
      throw new Error(`Output directory must not contain source tree: ${input}`);
    }
  }

  fs.mkdirSync(output, { recursive: true });
  for (const name of fs.readdirSync(ROOT)) {
    if (!name.endsWith('.html') || OMIT_ROOT_PAGES.has(name)) continue;
    const source = path.join(ROOT, name);
    if (!fs.statSync(source).isFile()) continue;
    const html = policyLinks(fs.readFileSync(source, 'utf8'), includePolicies);
    fs.writeFileSync(path.join(output, name), html, 'utf8');
  }

  const callbackConfig = mode === 'deploy' ? getCallbackBuildConfig(options.env || process.env) : { endpoint: '', siteKey: '', allowedOrigin: '' };
  copyPublicTree(path.join(ROOT, 'assets'), path.join(output, 'assets'), includePolicies, callbackConfig);
  copyPublicTree(path.join(ROOT, 'tours'), path.join(output, 'tours'), includePolicies, callbackConfig);
  const reviewPages = mode === 'review' ? approvedPolicyPagesFromStaging(ROOT) : null;
  placePolicyPages(output, approvedPages, reviewPages, mode);
  for (const name of ['robots.txt', 'sitemap.xml', '_headers']) {
    const source = path.join(ROOT, name);
    if (!fs.existsSync(source)) throw new Error(`Required public file missing: ${name}`);
    fs.copyFileSync(source, path.join(output, name));
  }

  const packages = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/packages.json'), 'utf8'));
  const indexableHtmlPages = addAnalyticsToSitemapPages(output, fs.readFileSync(path.join(output, 'sitemap.xml'), 'utf8'), packages);
  const expectedTours = packages.filter(pkg => pkg.published !== false);
  const builtTours = htmlFiles(path.join(output, 'tours'));
  if (builtTours.length !== expectedTours.length) throw new Error(`Expected ${expectedTours.length} tour pages; found ${builtTours.length}`);
  if (fs.existsSync(path.join(output, 'admin.html')) || fs.existsSync(path.join(output, 'admin-app'))) throw new Error('Admin code found in public artifact');
  for (const name of DRAFT_PAGES) {
    if (!includePolicies && fs.existsSync(path.join(output, name))) throw new Error(`Inactive policy draft included: ${name}`);
    if (includePolicies && !fs.existsSync(path.join(output, name))) throw new Error(`Approved policy page missing from artifact: ${name}`);
  }
  if (fs.existsSync(path.join(output, 'CNAME'))) throw new Error('CNAME must remain outside the Cloudflare artifact until domain approval');

  const sitemap = fs.readFileSync(path.join(output, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  if (urls.length !== new Set(urls).size) throw new Error('Duplicate URLs in sitemap');
  for (const pkg of expectedTours) {
    const url = `https://modiholidays.in/tours/${pkg.slug}`;
    if (!urls.includes(url)) throw new Error(`Sitemap omits published package ${pkg.slug}`);
  }
  for (const url of urls) {
    const parsed = new URL(url);
    if (/\.html$/i.test(parsed.pathname)) throw new Error(`Sitemap URL would redirect from .html: ${url}`);
    const relative = parsed.pathname === '/' ? 'index.html' : `${decodeURIComponent(parsed.pathname.slice(1)).replace(/\/$/, '')}.html`;
    const file = path.join(output, relative);
    if (!fs.existsSync(file)) throw new Error(`Sitemap URL has no artifact page: ${url}`);
    const html = fs.readFileSync(file, 'utf8');
    const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
    if (canonical !== url) throw new Error(`Sitemap canonical mismatch: ${url}`);
    if (/\bnoindex\b/i.test(html.match(/<meta\s+name=["']robots["'][^>]*>/i)?.[0] || '')) throw new Error(`Sitemap page is noindex: ${url}`);
  }

  const allFiles = [];
  const collect = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) collect(full);
      else if (entry.isFile()) allFiles.push(full);
    }
  };
  collect(output);
  if (fs.existsSync(path.join(output, 'owner-review-legal'))) {
    throw new Error('Private owner-review documents must not be included in the public artifact');
  }
  for (const file of allFiles) {
    const relative = path.relative(output, file);
    if (OMIT_FILE.test(path.basename(file))) throw new Error(`Private file included: ${relative}`);
    if (/\.(?:html|js|json|txt)$/i.test(file)) {
      const content = fs.readFileSync(file, 'utf8');
      if (SECRET_MARKER.test(content)) throw new Error(`Secret marker found in public text asset: ${relative}`);
      if (/\bhref=["'](?:\.\.\/)?(?:terms|cancellation|privacy)\.html(?:[?#][^"']*)?["']/i.test(content)) {
        throw new Error(`Extensionful policy link remains in public file: ${relative}`);
      }
      if (!includePolicies && /\bhref=["']\/(?:terms|cancellation|privacy)(?:[?#][^"']*)?["']/i.test(content)) {
        throw new Error(`Unapproved policy link remains in deployable public file: ${relative}`);
      }
    }
  }

  for (const url of urls) {
    const parsed = new URL(url);
    const relative = parsed.pathname === '/' ? 'index.html' : `${decodeURIComponent(parsed.pathname.slice(1)).replace(/\/$/, '')}.html`;
    const html = fs.readFileSync(path.join(output, relative), 'utf8');
    const tagCount = [...html.matchAll(/<script\b[^>]*src=["']\/assets\/ga4-consent\.js["'][^>]*><\/script>/gi)].length;
    if (tagCount !== 1) throw new Error(`Expected exactly one GA4 bootstrap on ${url}; found ${tagCount}`);
  }

  return { output, tourPages: builtTours.length, sitemapUrls: urls.length, indexableHtmlPages, files: allFiles.length, legalPolicies: includePolicies ? POLICY_FILES.length : 0, approvalStatus: approval.approved ? 'owner_approved' : 'pending_owner_approval', mode };
}

function approvedPolicyPagesFromStaging(root) {
  const stage = path.join(root, STAGING_RELATIVE);
  if (!fs.existsSync(stage)) throw new Error('Policy review staging pages are missing; run prepare-legal-publication.cjs first.');
  return Object.fromEntries(POLICY_FILES.map(name => {
    const file = path.join(stage, name);
    if (!fs.existsSync(file)) throw new Error(`Policy review page missing: ${name}`);
    return [name, fs.readFileSync(file, 'utf8')];
  }));
}

if (require.main === module) {
  try {
    const result = assemble(process.argv[2] || 'dist');
    console.log(`Cloudflare Pages artifact ready: ${result.tourPages} tours, ${result.sitemapUrls} sitemap URLs, ${result.legalPolicies} legal pages (${result.approvalStatus}), ${result.files} files at ${result.output}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { assemble, policyLinks, approvedPolicyPagesFromStaging, placePolicyPages, addAnalyticsTag, addAnalyticsToSitemapPages };
