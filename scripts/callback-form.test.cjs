'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const artifact = process.env.MH_PUBLIC_ARTIFACT_DIR || path.join(root, 'dist');
const sourceConfig = fs.readFileSync(path.join(root, 'assets/config.js'), 'utf8');
const sourceScript = fs.readFileSync(path.join(root, 'assets/main.js'), 'utf8');
const sourceGenerator = fs.readFileSync(path.join(root, 'scripts/render-homepage.py'), 'utf8');

test('homepage callback form has the approved short fields and catalogue destination suggestions', () => {
  const html = fs.readFileSync(path.join(artifact, 'index.html'), 'utf8');
  assert.equal((html.match(/id="homepage-callback-form"/g) || []).length, 1);
  assert.match(html, /<h2 id="callback-heading">Get a personalised holiday plan<\/h2>/);
  assert.doesNotMatch(html, /Your callback request was recorded/);
  assert.match(html, /id="callback-destination" name="destination"[^>]*list="callback-destination-options"/);
  assert.doesNotMatch(html.match(/<input id="callback-destination"[^>]*>/)?.[0] || '', /\brequired\b/);
  const mobile = html.match(/<input id="callback-mobile"[^>]*>/)?.[0] || '';
  assert.match(mobile, /type="tel"/);
  assert.match(mobile, /inputmode="tel"/);
  assert.match(mobile, /autocomplete="tel"/);
  assert.match(mobile, /\brequired\b/);
  const phonePattern = mobile.match(/pattern="([^"]+)"/)?.[1];
  assert.equal(phonePattern, '(?:\\+?91[\\x20\\x2d]?)?[6-9][0-9]{4}[\\x20\\x2d]?[0-9]{5}');
  assert.ok(sourceGenerator.includes('[\\\\x20\\\\x2d]'));
  assert.doesNotMatch(sourceGenerator, /\[ -\]/);
  const indianMobile = new RegExp(`^(?:${phonePattern})$`, 'v');
  assert.equal(indianMobile.test('9876543210'), true);
  assert.equal(indianMobile.test('+91 98765 43210'), true);
  assert.equal(indianMobile.test('98765-43210'), true);
  assert.equal(indianMobile.test('123'), false);
  assert.equal(indianMobile.test('1234567890'), false);
  assert.match(html, /<label class="callback-consent"[^>]*><input id="callback-consent"[^>]*type="checkbox"[^>]*required> <span>Contact me about my holiday enquiry\.<\/span><\/label>/);
  assert.match(html, /<button class="btn btn-dark callback-submit" type="submit" disabled[^>]*>Get a Callback<\/button>/);
  assert.match(sourceGenerator, /id="callback-status-message"/);
  assert.match(sourceGenerator, /id="callback-whatsapp-fallback" data-home-whatsapp/);
  assert.match(sourceGenerator, /callback-submit" type="submit" disabled/);
  assert.match(sourceGenerator, /id="callback-readiness"[^\n]*role="status"[^\n]*aria-live="polite"/);
  assert.match(sourceGenerator, /callback-captcha/);
  assert.match(sourceGenerator, /callback-website/);
  assert.equal(sourceGenerator.split('<script defer src="/assets/main.js"></script>').length - 1, 1);
});

test('generated homepage loads callback initialization once after config and callback form markup', () => {
  const html = fs.readFileSync(path.join(artifact, 'index.html'), 'utf8');
  const configAt = html.indexOf('src="assets/config.js"');
  const formAt = html.indexOf('id="homepage-callback-form"');
  const mainTag = '<script defer src="/assets/main.js"></script>';
  const mainAt = html.indexOf(mainTag);
  assert.ok(configAt >= 0, 'homepage config.js is present');
  assert.ok(formAt >= 0 && formAt < mainAt, 'callback form markup precedes initialization');
  assert.ok(configAt < mainAt, 'config.js precedes initialization');
  assert.equal(html.split(mainTag).length - 1, 1, 'homepage initializes main.js exactly once');
  assert.match(sourceScript, /action:\s*'homepage_callback'/);
  assert.match(sourceScript, /callbackButton\.disabled\s*=\s*!callbackEndpoint\s*\|\|\s*!callbackSiteKey\s*\|\|\s*!callbackOriginMatches\s*\|\|\s*!captchaToken\s*\|\|\s*!consent\?\.checked\s*\|\|\s*!callbackForm\.checkValidity\(\)/);
  assert.equal((sourceScript.match(/querySelector\('#homepage-callback-form'\)/g) || []).length, 1);
});

test('callback intake stays disabled and cannot submit or leak fields into analytics before a secure endpoint exists', () => {
  const html = fs.readFileSync(path.join(artifact, 'index.html'), 'utf8');
  const config = fs.readFileSync(path.join(artifact, 'assets/config.js'), 'utf8');
  const pageScript = fs.readFileSync(path.join(root, 'assets/bespoke/prototype.js'), 'utf8');
  const analytics = fs.readFileSync(path.join(artifact, 'assets/ga4-consent.js'), 'utf8');
  assert.match(sourceConfig, /publicCallbackEndpoint:\s*""/);
  assert.match(sourceConfig, /callbackTurnstileSiteKey:\s*""/);
  assert.match(sourceConfig, /callbackAllowedOrigin:\s*""/);
  assert.match(config, /publicEnquiryEndpoint:\s*""/);
  assert.match(config, /publicCallbackEndpoint:\s*""/);
  assert.match(config, /callbackTurnstileSiteKey:\s*""/);
  assert.match(config, /callbackAllowedOrigin:\s*""/);
  assert.doesNotMatch(pageScript, /homepage-callback-form[\s\S]*?event\.preventDefault\(\)/);
  assert.match(sourceScript, /api\/public\/callback/);
  assert.match(sourceScript, /action: 'homepage_callback'/);
  assert.match(sourceScript, /callbackButton\.disabled\s*=\s*!callbackEndpoint\s*\|\|\s*!callbackSiteKey\s*\|\|\s*!callbackOriginMatches\s*\|\|/);
  assert.match(sourceScript, /window\.location\.origin === callbackAllowedOrigin/);
  assert.match(sourceScript, /if\s*\(!callbackEndpoint\s*\|\|\s*!callbackSiteKey\s*\|\|\s*!callbackOriginMatches\)/);
  assert.match(sourceScript, /contactConsent: true/);
  assert.match(sourceScript, /idempotencyKey/);
  assert.match(sourceScript, /not been confirmed as saved/);
  assert.match(html, /href="https:\/\/wa\.me\/917666018401\?text=[^"]+"[^>]*data-home-whatsapp/);
  assert.doesNotMatch(analytics, /callback-mobile|callback-consent|callback-destination/);
  assert.doesNotMatch(analytics, /homepage-callback-form|FormData\(/);
});

test('callback fields remain compact and stack at narrow mobile widths', () => {
  const css = fs.readFileSync(path.join(root, 'assets/bespoke/holiday-discovery.css'), 'utf8');
  assert.match(css, /\.callback-form\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)\s*\{[\s\S]*?\.callback-form\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.callback-form \.callback-submit\s*\{\s*width:\s*100%/);
});
