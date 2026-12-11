# Callback intake staging setup

This is a staging-only setup and acceptance guide. The owner reports that staging migrations have been applied and verified and that the staging Worker secrets are configured. Those hosted facts are not independently verified by this local change. Public callback submission remains disabled until the Pages Preview variables, exact Preview hostname, Turnstile hostname/action, Worker origin allowlist, staging Supabase target, and synthetic end-to-end acceptance are verified together.

## Architecture and access

- Static Cloudflare Pages calls `POST /api/public/callback` on a separate Cloudflare Worker. The Next.js API route is not used by the static website.
- The Worker checks an exact HTTPS origin allowlist, validates the request, verifies Turnstile action `homepage_callback`, applies a privacy-preserving keyed rate-limit identifier, then calls `public.receive_public_callback`.
- The Worker calls Supabase with the publishable key. It never uses a service-role or secret API key. The RPC requires a separate callback ingress secret whose SHA-256 hash is stored in the private schema.
- The RPC creates the lead in the existing `customers` and `enquiries` CRM tables (source `homepage_callback`, initial status `New`). It creates exact consent wording and a database timestamp in a read-only evidence table. Existing employee RLS controls CRM reads; anonymous users get no table grants or read access.
- No email or other notification is sent. Staff use the existing Enquiries module, update status/follow-up, and record the call outcome in the existing communication history.

## Required owner setup before staging activation

1. Confirm a dedicated staging Supabase project and the exact staging Pages HTTPS origin. Do not use the production project or production origin for acceptance.
2. Review and apply `admin-app/supabase/migrations/004_public_callback_intake.sql` to the staging project only. Verify function owner `postgres`, `SECURITY DEFINER`, fixed search path, `anon` EXECUTE on the RPC only, no anonymous table grants, and employee-only SELECT on consent evidence.
3. Generate a unique callback ingress secret in an approved password manager. Add it as encrypted Worker secret `CALLBACK_INGRESS_SECRET`. Compute its UTF-8 SHA-256 hex hash locally without placing the plaintext in SQL history, and use the hash only to set the singleton row `private.callback_ingress_settings` (`id = true`). Never put either value in source control, chat or screenshots.
4. In Cloudflare Pages project `modi-holidays-staging`, set the following **Preview environment build variables only**. Do not set them for Production:
   - `MH_CALLBACK_PREVIEW_ORIGIN` — `https://feature-callback-lead-form.modi-holidays-staging.pages.dev` exactly.
   - `MH_CALLBACK_TURNSTILE_SITE_KEY` — the public Site Key for a Turnstile widget restricted to the exact Preview hostname and configured with action `homepage_callback`.
   Cloudflare supplies `CF_PAGES`, `CF_PAGES_BRANCH`, and `CF_PAGES_URL`. The build writes the callback endpoint, public Site Key, and approved origin only on the exact `feature/callback-lead-form` branch, when `MH_CALLBACK_PREVIEW_ORIGIN` matches the approved branch alias and `CF_PAGES_URL` belongs to the `modi-holidays-staging` Pages project. The callback UI then checks `window.location.origin` against that exact alias. Hash-based Preview URLs and every other origin keep the form disabled. The endpoint is fixed in the builder to `https://modi-holidays-callback-staging.modiholidays15.workers.dev/api/public/callback`. All other branches and Production builds forcibly blank all three callback fields.
5. Set Worker `ALLOWED_ORIGINS` to exactly `https://feature-callback-lead-form.modi-holidays-staging.pages.dev`. Restrict the Turnstile widget hostname to `feature-callback-lead-form.modi-holidays-staging.pages.dev`, and verify the Siteverify response returns that hostname with action `homepage_callback`.
6. Deploy only the staging Worker with `workers/callback-intake/wrangler.staging.toml`. Confirm there is no production route or custom-domain binding.
7. Only after steps 1–6, run the synthetic acceptance plan below. Do not enable the staging frontend until a persisted UUID and employee visibility have both been demonstrated.

The four Worker secrets are entered interactively, not placed on command lines:

```powershell
wrangler secret put TURNSTILE_SECRET_KEY --config workers/callback-intake/wrangler.staging.toml
wrangler secret put SUPABASE_URL --config workers/callback-intake/wrangler.staging.toml
wrangler secret put SUPABASE_PUBLISHABLE_KEY --config workers/callback-intake/wrangler.staging.toml
wrangler secret put CALLBACK_INGRESS_SECRET --config workers/callback-intake/wrangler.staging.toml
```

`ALLOWED_ORIGINS`, `MH_CALLBACK_PREVIEW_ORIGIN`, the callback endpoint, and the Turnstile Site Key are not secrets. Keep both `MH_CALLBACK_*` variables in the **Preview build environment only**; keep the public Site Key out of source control. The Turnstile Secret Key, Supabase URL/key, and callback ingress secret remain encrypted Worker-side secrets. Never put those values in Pages variables, GitHub variables, browser code, or logs. The builder does not read or inject Worker secrets.

### Preview URL changes

The Pages deployment supplies a changing hash URL and a stable branch alias. The callback is intentionally usable only through the verified stable alias; the hash URL has the same built files but the browser-origin guard leaves callback submission disabled there. Use the branch alias for staging acceptance. If Cloudflare changes that alias, update the Pages Preview variable, Worker allowlist, Turnstile hostname and regression expectation together before activating callback submissions.

### Pre-activation verification

- Confirm the current deployment belongs to `modi-holidays-staging` and is for `feature/callback-lead-form`; use the verified stable branch alias in the browser.
- Verify Worker CORS for the stable alias and rejection of both the hash Preview URL and a different origin.
- Verify the Turnstile widget's allowed hostname and action; a successful Worker `GET`/CORS response does not prove these settings.
- Confirm the Worker points to the staging Supabase project without displaying or logging encrypted secret plaintext. Use secret-binding metadata and an authorized staging-only acceptance record/dashboard check.
- Confirm built Preview `assets/config.js` contains only the staging endpoint, public Site Key, and exact branch alias. Confirm the callback is disabled at the hash URL and production build output keeps all three callback fields empty.
- Keep callback disabled until these checks pass, then run the synthetic acceptance procedure below and verify persisted UUID plus employee visibility.

## Staging acceptance evidence

Use a clearly labelled synthetic mobile number and an optional synthetic destination. For one accepted request, record the returned enquiry UUID and verify from a separate authorized employee session that exactly one `New` row exists in the **staging** CRM, source is `homepage_callback`, phone/destination match, submission timestamp exists, and the exact consent text plus timestamp are visible. Repeat the identical request using the same idempotency UUID and verify the same enquiry UUID and still exactly one row. Verify no direct anonymous `SELECT` from `customers`, `enquiries`, or `callback_consent_evidence`; verify unauthorized-origin, invalid Turnstile, invalid form, honeypot, rate-limit and backend-unavailable responses. Keep screenshots free of phone numbers and secret values. Never run this against Production.

## Rollback

Disable callback intake by removing/blanking staging `publicCallbackEndpoint` and `callbackTurnstileSiteKey`; the button then remains disabled and the WhatsApp fallback remains. Disable the Worker separately if needed. Do not delete accepted callback records. The migration adds a function, evidence table, private setting row and grants; rollback must be a separately reviewed migration and must not delete evidence or enquiries.
