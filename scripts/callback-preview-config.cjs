'use strict';

const PREVIEW_BRANCH = 'feature/callback-lead-form';
const STAGING_ENDPOINT = 'https://modi-holidays-callback-staging.modiholidays15.workers.dev/api/public/callback';
const PREVIEW_ORIGIN = 'https://feature-callback-lead-form.modi-holidays-staging.pages.dev';
const PAGES_DEPLOYMENT_HOST = /^[a-z0-9][a-z0-9-]*\.modi-holidays-staging\.pages\.dev$/i;

function getCallbackBuildConfig(env = process.env) {
  // Fail closed by default. The callback is usable only from the stable branch
  // alias; hash-based deployment URLs remain disabled in the browser.
  const disabled = { endpoint: '', siteKey: '', allowedOrigin: '' };
  if (env.CF_PAGES !== '1' || env.CF_PAGES_BRANCH !== PREVIEW_BRANCH) return disabled;

  const allowedOrigin = String(env.MH_CALLBACK_PREVIEW_ORIGIN || '');
  const deploymentUrl = String(env.CF_PAGES_URL || '');
  const siteKey = String(env.MH_CALLBACK_TURNSTILE_SITE_KEY || '').trim();
  let origin, deployment;
  try {
    const parsed = new URL(allowedOrigin);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return disabled;
    origin = parsed.origin;
    deployment = new URL(deploymentUrl);
    if (deployment.protocol !== 'https:' || deployment.username || deployment.password || deployment.pathname !== '/' || deployment.search || deployment.hash || deployment.origin !== deploymentUrl || !PAGES_DEPLOYMENT_HOST.test(deployment.hostname)) return disabled;
  } catch {
    return disabled;
  }

  if (allowedOrigin !== origin || origin !== PREVIEW_ORIGIN || !siteKey || /\s/.test(siteKey) || siteKey.length > 256) return disabled;
  return { endpoint: STAGING_ENDPOINT, siteKey, allowedOrigin: PREVIEW_ORIGIN };
}

function applyCallbackBuildConfig(source, config) {
  const endpointPattern = /(publicCallbackEndpoint\s*:\s*)"(?:\\.|[^"\\])*"/;
  const siteKeyPattern = /(callbackTurnstileSiteKey\s*:\s*)"(?:\\.|[^"\\])*"/;
  const originPattern = /(callbackAllowedOrigin\s*:\s*)"(?:\\.|[^"\\])*"/;
  if (!endpointPattern.test(source) || !siteKeyPattern.test(source) || !originPattern.test(source)) {
    throw new Error('Could not safely locate callback fields in assets/config.js');
  }
  const output = source
    .replace(endpointPattern, (_match, prefix) => `${prefix}${JSON.stringify(config.endpoint)}`)
    .replace(siteKeyPattern, (_match, prefix) => `${prefix}${JSON.stringify(config.siteKey)}`)
    .replace(originPattern, (_match, prefix) => `${prefix}${JSON.stringify(config.allowedOrigin)}`);
  const endpoint = output.match(/publicCallbackEndpoint\s*:\s*("(?:\\.|[^"\\])*"|[^,]+)/)?.[1];
  const siteKey = output.match(/callbackTurnstileSiteKey\s*:\s*("(?:\\.|[^"\\])*"|[^,]+)/)?.[1];
  const allowedOrigin = output.match(/callbackAllowedOrigin\s*:\s*("(?:\\.|[^"\\])*"|[^,]+)/)?.[1];
  if (endpoint !== JSON.stringify(config.endpoint) || siteKey !== JSON.stringify(config.siteKey) || allowedOrigin !== JSON.stringify(config.allowedOrigin)) {
    throw new Error('Callback config output did not match fail-closed build values');
  }
  return output;
}

module.exports = { getCallbackBuildConfig, applyCallbackBuildConfig, STAGING_ENDPOINT, PREVIEW_BRANCH, PREVIEW_ORIGIN };
