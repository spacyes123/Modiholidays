# Callback intake staging setup

This is a staging-only implementation plan. The callback endpoint is not active in the public website configuration, the migration has not been applied, and no staging enquiry has been written.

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
4. Configure encrypted Worker secrets `TURNSTILE_SECRET_KEY`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY`. Use a Turnstile widget configured for the exact staging hostname; the public site key belongs in staging-only `assets/config.js` as `callbackTurnstileSiteKey`.
5. Set Worker `ALLOWED_ORIGINS` to exactly the staging origin, including `https://` and no path or trailing slash. Configure staging-only `publicCallbackEndpoint` as the Worker URL ending in `/api/public/callback`. Keep both values empty in production source until a separate release is authorized.
6. Deploy only the staging Worker with `workers/callback-intake/wrangler.staging.toml`. Confirm there is no production route or custom-domain binding.
7. Only after steps 1–6, run the synthetic acceptance plan below. Do not enable the staging frontend until a persisted UUID and employee visibility have both been demonstrated.

The four Worker secrets are entered interactively, not placed on command lines:

```powershell
wrangler secret put TURNSTILE_SECRET_KEY --config workers/callback-intake/wrangler.staging.toml
wrangler secret put SUPABASE_URL --config workers/callback-intake/wrangler.staging.toml
wrangler secret put SUPABASE_PUBLISHABLE_KEY --config workers/callback-intake/wrangler.staging.toml
wrangler secret put CALLBACK_INGRESS_SECRET --config workers/callback-intake/wrangler.staging.toml
```

`ALLOWED_ORIGINS` and the frontend callback URL/site key are configuration, not secrets, but must be set only in the staging environment during acceptance.

## Staging acceptance evidence

Use a clearly labelled synthetic mobile number and an optional synthetic destination. For one accepted request, record the returned enquiry UUID and verify from a separate authorized employee session that exactly one `New` row exists, source is `homepage_callback`, phone/destination match, submission timestamp exists, and the exact consent text plus timestamp are visible. Repeat the identical request using the same idempotency UUID and verify the same enquiry UUID and still exactly one row. Verify no direct anonymous `SELECT` from `customers`, `enquiries`, or `callback_consent_evidence`; verify the unauthorized-origin, invalid Turnstile, invalid form, honeypot, rate-limit and backend-unavailable responses. Keep screenshots free of phone numbers and secret values.

## Rollback

Disable callback intake by removing/blanking staging `publicCallbackEndpoint` and `callbackTurnstileSiteKey`; the button then remains disabled and the WhatsApp fallback remains. Disable the Worker separately if needed. Do not delete accepted callback records. The migration adds a function, evidence table, private setting row and grants; rollback must be a separately reviewed migration and must not delete evidence or enquiries.
