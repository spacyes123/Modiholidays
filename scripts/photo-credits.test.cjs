'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const dist = process.env.MH_PUBLIC_ARTIFACT_DIR || path.join(root, 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/image-manifest.json'), 'utf8'));
const pagePath = path.join(dist, 'photography-credits.html');
const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const normalizedText = value => escapeHtml(value).replace(/\s+/g, ' ').trim();
const htmlFiles = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(directory, entry.name);
  return entry.isDirectory() ? htmlFiles(full) : entry.isFile() && entry.name.endsWith('.html') ? [full] : [];
});

test('public photography credits page attributes every manifest photograph', () => {
  assert.ok(fs.existsSync(pagePath), 'run the website build and Cloudflare artifact build first');
  assert.equal(Object.keys(manifest).length, 140);
  const html = fs.readFileSync(pagePath, 'utf8');
  const normalizedHtml = html.replace(/\s+/g, ' ');
  const ids = [...html.matchAll(/data-photo-id="(MH-\d+)"/g)].map(match => match[1]);
  assert.equal(ids.length, 140);
  assert.equal(new Set(ids).size, 140);
  for (const [id, image] of Object.entries(manifest)) {
    assert.ok(image.author, `${id}: author/photographer is required`);
    assert.ok(image.alt || image.source, `${id}: photograph identification is required`);
    assert.ok(image.source, `${id}: source URL is required`);
    assert.ok(image.license && image.licenseUrl, `${id}: licence and licence URL are required`);
    assert.ok(image.changes, `${id}: modification notice is required`);
    assert.ok(html.includes(`data-photo-id="${id}"`), `${id}: missing credits entry`);
    assert.ok(normalizedHtml.includes(normalizedText(image.author)), `${id}: author is missing from public credits`);
    assert.ok(normalizedHtml.includes(normalizedText(image.source)), `${id}: source URL is missing from public credits`);
    assert.ok(normalizedHtml.includes(normalizedText(image.license)), `${id}: licence is missing from public credits`);
    assert.ok(normalizedHtml.includes(normalizedText(image.licenseUrl)), `${id}: licence link is missing from public credits`);
    assert.ok(normalizedHtml.includes(normalizedText(image.changes)), `${id}: modification notice is missing from public credits`);
  }
  assert.match(html, /<link rel="canonical" href="https:\/\/modiholidays\.in\/photography-credits"/);
});

test('photo cards, search results, destination galleries and tour pages keep attribution off-image', () => {
  assert.ok(fs.existsSync(dist), 'run the strict Cloudflare artifact build first');
  const files = htmlFiles(dist);
  assert.ok(files.length >= 150, 'expected the full public page set');
  for (const file of files) {
    if (file === pagePath) continue;
    const html = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /class=["'][^"']*(?:photo-credit|image-credit|photo-credits)[^"']*["']/i, `${path.relative(dist, file)} has an inline photo credit`);
    assert.doesNotMatch(html, /Resized\s*\/\s*cropped|resized\/converted to WebP\/cropped|\bCC BY(?:-SA)?\s+[0-9.]+/i, `${path.relative(dist, file)} has visible photographer/licence/edit metadata`);
  }
});

test('Photography Credits is linked from the homepage, shared footer and tour details', () => {
  const pages = [
    ['index.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['about.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['packages.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['tours/kashmir-family-discovery-mh-001.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['privacy.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['terms.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
    ['cancellation.html', /href="\/photography-credits"[^>]*>Photography Credits/i],
  ];
  for (const [relative, pattern] of pages) {
    const file = path.join(dist, relative);
    assert.ok(fs.existsSync(file), `missing page ${relative}`);
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, pattern, `${relative} must expose the credits page in its footer`);
    const linkCount = [...html.matchAll(/href=["']\/photography-credits["'][^>]*>\s*Photography Credits/gi)].length;
    assert.equal(linkCount, 1, `${relative} must show exactly one Photography Credits footer link`);
  }
  const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/modiholidays\.in\/photography-credits<\/loc>/);
});
