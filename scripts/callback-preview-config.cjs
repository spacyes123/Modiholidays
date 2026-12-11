'use strict';

const PREVIEW_BRANCH = 'feature/callback-lead-form';
const STAGING_ENDPOINT = 'https://modi-holidays-callback-staging.modiholidays15.workers.dev/api/public/callback';

function getCallbackBuildConfig(env = process.env) {
  // Fail closed by default. A hash-based Pages Preview hostname change leaves
  // the callback disabled until the exact origin, CORS and Turnstile host are
  // updated together.
  const disabled = { endpoint: '', siteKey: '' };
  if (env.CF_PAGES !== '1' || env.CF_PAGES_BRANCH !== PREVIEW_BRANCH) return disabled;

  const allowedOrigin = String(env.MH_CALLBACK_PREVIEW_ORIGIN || '');
  const deploymentUrl = String(env.CF_PAGES_URL || '');
  const siteKey = String(env.MH_CALLBACK_TURNSTILE_SITE_KEY || '').trim();
  let origin;
  try {
    const parsed = new URL(allowedOrigin);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return disabled;
    origin = parsed.origin;
  } catch {
    return disabled;
  }

  if (allowedOrigin !== origin || deploymentUrl !== origin || !siteKey || /\s/.test(siteKey) || siteKey.length > 256) return disabled;
  return { endpoint: STAGING_ENDPOINT, siteKey };
}

function applyCallbackBuildConfig(source, config) {
  const endpointPattern = /(publicCallbackEndpoint\s*:\s*)"(?:\\.|[^"\\])*"/;
  const siteKeyPattern = /(callbackTurnstileSiteKey\s*:\s*)"(?:\\.|[^"\\])*"/;
  if (!endpointPattern.test(source) || !siteKeyPattern.test(source)) {
    throw new Error('Could not safely locate callback fields in assets/config.js');
  }
  const output = source
    .replace(endpointPattern, (_match, prefix) => `${prefix}${JSON.stringify(config.endpoint)}`)
    .replace(siteKeyPattern, (_match, prefix) => `${prefix}${JSON.stringify(config.siteKey)}`);
  const endpoint = output.match(/publicCallbackEndpoint\s*:\s*("(?:\\.|[^"\\])*"|[^,]+)/)?.[1];
  const siteKey = output.match(/callbackTurnstileSiteKey\s*:\s*("(?:\\.|[^"\\])*"|[^,]+)/)?.[1];
  if (endpoint !== JSON.stringify(config.endpoint) || siteKey !== JSON.stringify(config.siteKey)) {
    throw new Error('Callback config output did not match fail-closed build values');
  }
  return output;
}

module.exports = { getCallbackBuildConfig, applyCallbackBuildConfig, STAGING_ENDPOINT, PREVIEW_BRANCH };
