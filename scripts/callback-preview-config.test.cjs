'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { getCallbackBuildConfig, applyCallbackBuildConfig, STAGING_ENDPOINT, PREVIEW_ORIGIN } = require('./callback-preview-config.cjs');

const sourceConfig = fs.readFileSync(path.join(__dirname, '..', 'assets', 'config.js'), 'utf8');
const workerConfig = fs.readFileSync(path.join(__dirname, '..', 'workers', 'callback-intake', 'wrangler.staging.toml'), 'utf8');
const stagingOrigin = PREVIEW_ORIGIN;
const stagingEnv = {
  CF_PAGES: '1',
  CF_PAGES_BRANCH: 'feature/callback-lead-form',
  CF_PAGES_URL: 'https://c62c8c1c.modi-holidays-staging.pages.dev',
  MH_CALLBACK_PREVIEW_ORIGIN: stagingOrigin,
  MH_CALLBACK_TURNSTILE_SITE_KEY: 'public-test-site-key',
};

test('new hash-based deployments of the exact branch use only the verified stable branch alias', () => {
  const config = getCallbackBuildConfig(stagingEnv);
  assert.equal(config.endpoint, STAGING_ENDPOINT);
  assert.equal(config.siteKey, 'public-test-site-key');
  assert.equal(config.allowedOrigin, stagingOrigin);
  assert.match(workerConfig, /ALLOWED_ORIGINS\s*=\s*"https:\/\/feature-callback-lead-form\.modi-holidays-staging\.pages\.dev"/);
  const built = applyCallbackBuildConfig(sourceConfig, config);
  assert.match(built, /publicCallbackEndpoint:\s*"https:\/\/modi-holidays-callback-staging\.modiholidays15\.workers\.dev\/api\/public\/callback"/);
  assert.match(built, /callbackTurnstileSiteKey:\s*"public-test-site-key"/);
  assert.match(built, /callbackAllowedOrigin:\s*"https:\/\/feature-callback-lead-form\.modi-holidays-staging\.pages\.dev"/);
  assert.doesNotMatch(built, /TURNSTILE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|CALLBACK_INGRESS_SECRET/);
});

test('production, incorrect branches, mismatched hostnames and missing site keys stay disabled', () => {
  const cases = [
    { ...stagingEnv, CF_PAGES: '0' },
    { ...stagingEnv, CF_PAGES_BRANCH: 'main' },
    { ...stagingEnv, CF_PAGES_BRANCH: 'feature/callback-lead-form-extra' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://feature-callback-lead-form-other.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://feature-callback-lead-form.modi-holidays-staging.pages.dev.evil.example' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://c62c8c1c.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://feature-callback-lead-form.modi-holidays.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://feature-callback-lead-form.modi-holidays-staging.pages.dev/path' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'http://feature-callback-lead-form.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, CF_PAGES_URL: 'https://c62c8c1c.other-project.pages.dev' },
    { ...stagingEnv, CF_PAGES_URL: 'https://foo.bar.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_TURNSTILE_SITE_KEY: '' },
    { ...stagingEnv, CF_PAGES_BRANCH: 'feature/other' },
  ];
  for (const env of cases) assert.deepEqual(getCallbackBuildConfig(env), { endpoint: '', siteKey: '', allowedOrigin: '' });
  assert.deepEqual(getCallbackBuildConfig({ ...stagingEnv, CF_PAGES: undefined }), { endpoint: '', siteKey: '', allowedOrigin: '' });
  const disabled = applyCallbackBuildConfig(sourceConfig, { endpoint: '', siteKey: '', allowedOrigin: '' });
  assert.match(disabled, /publicCallbackEndpoint:\s*""/);
  assert.match(disabled, /callbackTurnstileSiteKey:\s*""/);
  assert.match(disabled, /callbackAllowedOrigin:\s*""/);
});

test('callback config fields must exist before an artifact can be produced', () => {
  assert.throws(() => applyCallbackBuildConfig('window.CONFIG = {};', { endpoint: '', siteKey: '', allowedOrigin: '' }), /Could not safely locate callback fields/);
});

test('the callback UI is disabled when the browser is not at the stable approved alias', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'assets', 'main.js'), 'utf8');
  assert.match(script, /window\.location\.origin === callbackAllowedOrigin/);
  assert.match(script, /!callbackOriginMatches/);
  assert.match(script, /if\s*\(!callbackEndpoint\s*\|\|\s*!callbackSiteKey\s*\|\|\s*!callbackOriginMatches\)/);
});
