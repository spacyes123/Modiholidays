'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { getCallbackBuildConfig, applyCallbackBuildConfig, STAGING_ENDPOINT } = require('./callback-preview-config.cjs');

const sourceConfig = fs.readFileSync(path.join(__dirname, '..', 'assets', 'config.js'), 'utf8');
const stagingOrigin = 'https://d70ea669.modi-holidays-staging.pages.dev';
const stagingEnv = {
  CF_PAGES: '1',
  CF_PAGES_BRANCH: 'feature/callback-lead-form',
  CF_PAGES_URL: stagingOrigin,
  MH_CALLBACK_PREVIEW_ORIGIN: stagingOrigin,
  MH_CALLBACK_TURNSTILE_SITE_KEY: 'public-test-site-key',
};

test('only the exact configured Pages Preview gets public callback configuration', () => {
  const config = getCallbackBuildConfig(stagingEnv);
  assert.equal(config.endpoint, STAGING_ENDPOINT);
  assert.equal(config.siteKey, 'public-test-site-key');
  const built = applyCallbackBuildConfig(sourceConfig, config);
  assert.match(built, /publicCallbackEndpoint:\s*"https:\/\/modi-holidays-callback-staging\.modiholidays15\.workers\.dev\/api\/public\/callback"/);
  assert.match(built, /callbackTurnstileSiteKey:\s*"public-test-site-key"/);
  assert.doesNotMatch(built, /TURNSTILE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|CALLBACK_INGRESS_SECRET/);
});

test('production, other branches, changed Preview URLs, malformed origins and missing site keys stay disabled', () => {
  const cases = [
    { ...stagingEnv, CF_PAGES: '0' },
    { ...stagingEnv, CF_PAGES_BRANCH: 'main' },
    { ...stagingEnv, CF_PAGES_URL: 'https://new-hash.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'https://d70ea669.modi-holidays-staging.pages.dev/path' },
    { ...stagingEnv, MH_CALLBACK_PREVIEW_ORIGIN: 'http://d70ea669.modi-holidays-staging.pages.dev' },
    { ...stagingEnv, MH_CALLBACK_TURNSTILE_SITE_KEY: '' },
    { ...stagingEnv, CF_PAGES_BRANCH: 'feature/other' },
  ];
  for (const env of cases) assert.deepEqual(getCallbackBuildConfig(env), { endpoint: '', siteKey: '' });
  assert.deepEqual(getCallbackBuildConfig({ ...stagingEnv, CF_PAGES: undefined }), { endpoint: '', siteKey: '' });
  const disabled = applyCallbackBuildConfig(sourceConfig, { endpoint: '', siteKey: '' });
  assert.match(disabled, /publicCallbackEndpoint:\s*""/);
  assert.match(disabled, /callbackTurnstileSiteKey:\s*""/);
});

test('callback config fields must exist before an artifact can be produced', () => {
  assert.throws(() => applyCallbackBuildConfig('window.CONFIG = {};', { endpoint: '', siteKey: '' }), /Could not safely locate callback fields/);
});
