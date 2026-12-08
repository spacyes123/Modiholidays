const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE = /^(?:\+?91)?[6-9][0-9]{9}$/;
const CONSENT_TEXT = "Contact me about my holiday enquiry.";

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function response(request, env, body, status = 200) {
  const headers = new Headers(JSON_HEADERS);
  headers.set("Vary", "Origin");
  if (allowedOrigins(env).includes(request.headers.get("Origin") || "")) {
    headers.set("Access-Control-Allow-Origin", request.headers.get("Origin"));
  }
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers,
  });
}

function cleanDestination(value) {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length > 100) return null;
  return cleaned;
}

function canonicalPhone(value) {
  if (typeof value !== "string") return null;
  const compact = value.trim().replace(/[\s().-]/g, "");
  if (!PHONE.test(compact)) return null;
  const national = compact.replace(/^\+?91/, "");
  return `+91${national}`;
}

async function rateKey(secret, ip) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`homepage_callback:${ip || "unknown"}`),
  );
  return `callback:${Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function verifyTurnstile(token, hostname, env, fetcher) {
  const verification = await fetcher(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!verification.ok) throw new Error("captcha_unavailable");
  const result = await verification.json();
  return result.success === true &&
    result.hostname === hostname &&
    result.action === "homepage_callback";
}

export async function handle(request, env, fetcher = fetch) {
  const origin = request.headers.get("Origin") || "";
  const origins = allowedOrigins(env);
  if (!origin || !origins.includes(origin)) {
    return response(request, env, { error: "Request origin is not allowed." }, 403);
  }
  if (request.method === "OPTIONS") {
    const headers = new Headers(JSON_HEADERS);
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "600");
    headers.set("Vary", "Origin");
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") {
    return response(request, env, { error: "Method not allowed." }, 405);
  }
  const required = [
    "TURNSTILE_SECRET_KEY",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "CALLBACK_INGRESS_SECRET",
  ];
  if (required.some((key) => !env[key])) {
    return response(request, env, { error: "Callback service is not configured." }, 503);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
    return response(request, env, { error: "Use a JSON request." }, 415);
  }
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > 4096) {
    return response(request, env, { error: "Request is too large." }, 413);
  }

  let raw;
  let data;
  try {
    raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 4096) throw new Error();
    data = JSON.parse(raw);
  } catch {
    return response(request, env, { error: "Invalid request." }, 400);
  }

  const expectedKeys = ["mobile", "destination", "contactConsent", "idempotencyKey", "captchaToken", "website"];
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some((key) => !expectedKeys.includes(key))) {
    return response(request, env, { error: "Invalid callback details." }, 400);
  }
  const mobile = canonicalPhone(data.mobile);
  const destination = cleanDestination(data.destination === undefined ? "" : data.destination);
  if (!mobile || destination === null || data.contactConsent !== true ||
      !UUID.test(String(data.idempotencyKey || "")) ||
      typeof data.captchaToken !== "string" || data.captchaToken.length < 1 ||
      data.captchaToken.length > 4096 || data.website !== "") {
    return response(request, env, { error: "Check the mobile number, consent and verification, then try again." }, 400);
  }

  let hostname;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" || parsed.origin !== origin) throw new Error();
    hostname = parsed.hostname;
  } catch {
    return response(request, env, { error: "Request origin is not allowed." }, 403);
  }

  try {
    if (!await verifyTurnstile(data.captchaToken, hostname, env, fetcher)) {
      return response(request, env, { error: "Verification failed. Please try again." }, 400);
    }
  } catch {
    return response(request, env, { error: "Verification is temporarily unavailable. Please use WhatsApp or try later." }, 503);
  }

  let parsedSupabase;
  try {
    parsedSupabase = new URL(env.SUPABASE_URL);
    if (parsedSupabase.protocol !== "https:" || parsedSupabase.pathname !== "/" || parsedSupabase.search || parsedSupabase.hash) throw new Error();
  } catch {
    return response(request, env, { error: "Callback service is not configured." }, 503);
  }

  try {
    const key = await rateKey(env.CALLBACK_INGRESS_SECRET, request.headers.get("CF-Connecting-IP"));
    const rpc = await fetcher(`${parsedSupabase.origin}/rest/v1/rpc/receive_public_callback`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        p_secret: env.CALLBACK_INGRESS_SECRET,
        p_key: data.idempotencyKey,
        p_rate_key: key,
        p_data: {
          mobile,
          destination,
          contact_consent: true,
          contact_consent_text: CONSENT_TEXT,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await rpc.json().catch(() => null);
    if (!rpc.ok) {
      if (result?.code === "P0001" && result?.message === "Callback rate limit exceeded") {
        return response(request, env, { error: "Too many callback requests. Please try again later or contact us on WhatsApp." }, 429);
      }
      return response(request, env, { error: "We could not confirm the callback request. Your details have not been confirmed as saved. Please retry or use WhatsApp." }, 503);
    }
    const enquiryId = typeof result === "string" ? result : result?.receive_public_callback;
    if (typeof enquiryId !== "string" || !UUID.test(enquiryId)) {
      return response(request, env, { error: "We could not confirm the callback request. Your details have not been confirmed as saved. Please retry or use WhatsApp." }, 503);
    }
    return response(request, env, {
      ok: true,
      enquiryId,
      message: "Your callback request was recorded for the Modi Holidays team. This is not a booking confirmation.",
    }, 201);
  } catch {
    return response(request, env, { error: "The callback service is temporarily unavailable. Your details have not been confirmed as saved. Please retry or use WhatsApp." }, 503);
  }
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
