'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const artifact = process.env.MH_PUBLIC_ARTIFACT_DIR || path.join(root, 'dist');

test('homepage callback form has the approved short fields and catalogue destination suggestions', () => {
  const html = fs.readFileSync(path.join(artifact, 'index.html'), 'utf8');
  assert.equal((html.match(/id="homepage-callback-form"/g) || []).length, 1);
  assert.match(html, /<h2 id="callback-heading">Get a personalised holiday plan<\/h2>/);
  assert.match(html, /The callback service is not available yet; you can reach our team on WhatsApp instead\./);
  assert.match(html, /id="callback-destination" name="destination"[^>]*list="callback-destination-options"/);
  assert.doesNotMatch(html.match(/<input id="callback-destination"[^>]*>/)?.[0] || '', /\brequired\b/);
  const mobile = html.match(/<input id="callback-mobile"[^>]*>/)?.[0] || '';
  assert.match(mobile, /type="tel"/);
  assert.match(mobile, /inputmode="tel"/);
  assert.match(mobile, /autocomplete="tel"/);
  assert.match(mobile, /\brequired\b/);
  const phonePattern = mobile.match(/pattern="([^"]+)"/)?.[1];
  assert.equal(phonePattern, '(?:\\+?91[ -]?)?[6-9][0-9]{4}[ -]?[0-9]{5}');
  const indianMobile = new RegExp(`^(?:${phonePattern})$`);
  assert.equal(indianMobile.test('9876543210'), true);
  assert.equal(indianMobile.test('+91 98765 43210'), true);
  assert.equal(indianMobile.test('123'), false);
  assert.equal(indianMobile.test('1234567890'), false);
  assert.match(html, /<label class="callback-consent"[^>]*><input id="callback-consent"[^>]*type="checkbox"[^>]*required> <span>Contact me about my holiday enquiry\.<\/span><\/label>/);
  assert.match(html, /<button class="btn btn-dark callback-submit" type="submit" disabled[^>]*>Get a Callback<\/button>/);
  assert.match(html, /Details entered here are not sent or saved/);
});

test('callback intake stays disabled and cannot submit or leak fields into analytics before a secure endpoint exists', () => {
  const html = fs.readFileSync(path.join(artifact, 'index.html'), 'utf8');
  const config = fs.readFileSync(path.join(artifact, 'assets/config.js'), 'utf8');
  const pageScript = fs.readFileSync(path.join(artifact, 'assets/bespoke/prototype.js'), 'utf8');
  const analytics = fs.readFileSync(path.join(artifact, 'assets/ga4-consent.js'), 'utf8');
  assert.match(config, /publicEnquiryEndpoint:\s*""/);
  assert.match(config, /turnstileSiteKey:\s*""/);
  assert.match(pageScript, /homepage-callback-form[\s\S]*?event\.preventDefault\(\)/);
  assert.match(html, /The callback service is not available yet/);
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
