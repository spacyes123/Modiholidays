import assert from "node:assert/strict";
import test from "node:test";
import { handle } from "../src/index.mjs";

const origin = "https://staging.example.pages.dev";
const id = "d8060702-e87e-4a9c-82e7-418efdbdc190";
const env = {
  ALLOWED_ORIGINS: origin,
  TURNSTILE_SECRET_KEY: "test-turnstile-secret",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
  CALLBACK_INGRESS_SECRET: "test-ingress-secret",
};
const payload = () => ({
  mobile: "+91 98765 43210",
  destination: "  Kerala  ",
  contactConsent: true,
  idempotencyKey: id,
  captchaToken: "one-use-test-token",
  website: "",
});
function request(body = payload(), headers = {}) {
  return new Request("https://worker.example.workers.dev/api/public/callback", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
function fetchSequence({ captcha = {}, rpc = id, rpcStatus = 200 } = {}) {
  const calls = [];
  const fake = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("siteverify")) {
      return Response.json({
        success: true,
        hostname: "staging.example.pages.dev",
        action: "homepage_callback",
        ...captcha,
      });
    }
    return new Response(JSON.stringify(rpc), { status: rpcStatus });
  };
  return { calls, fake };
}

test("valid callback verifies CAPTCHA then stores through the existing intake RPC contract", async () => {
  const { calls, fake } = fetchSequence();
  const result = await handle(request(), env, fake);
  assert.equal(result.status, 201);
  const body = await result.json();
  assert.equal(body.ok, true);
  assert.equal(body.enquiryId, id);
  assert.match(body.message, /not a booking confirmation/);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /siteverify/);
  assert.match(calls[1].url, /rpc\/receive_public_callback$/);
  const rpcPayload = JSON.parse(calls[1].options.body);
  assert.equal(rpcPayload.p_key, id);
  assert.equal(rpcPayload.p_data.mobile, "+919876543210");
  assert.equal(rpcPayload.p_data.destination, "Kerala");
  assert.equal(rpcPayload.p_data.contact_consent, true);
  assert.match(rpcPayload.p_rate_key, /^callback:[a-f0-9]{64}$/);
  assert.equal(rpcPayload.p_secret, env.CALLBACK_INGRESS_SECRET);
  assert.equal(calls[1].options.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calls[1].options.headers.Authorization, `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`);
  assert.equal(JSON.stringify(body).includes("98765"), false);
});

test("a retry with the same idempotency key returns the persisted enquiry UUID", async () => {
  let storedId = id;
  const fake = async (url) => String(url).includes("siteverify")
    ? Response.json({ success: true, hostname: "staging.example.pages.dev", action: "homepage_callback" })
    : Response.json(storedId);
  const first = await handle(request(), env, fake);
  const retry = await handle(request(), env, fake);
  assert.equal((await first.json()).enquiryId, id);
  assert.equal((await retry.json()).enquiryId, id);
  storedId = "d8060702-e87e-4a9c-82e7-418efdbdc190";
});

test("preflight reflects only the exact allowlisted origin", async () => {
  const good = await handle(new Request("https://worker.example.workers.dev", {
    method: "OPTIONS", headers: { Origin: origin },
  }), env);
  assert.equal(good.status, 204);
  assert.equal(good.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(good.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  const bad = await handle(new Request("https://worker.example.workers.dev", {
    method: "OPTIONS", headers: { Origin: "https://evil.example" },
  }), env);
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get("Access-Control-Allow-Origin"), null);
});

test("rejects unauthorized origin before any verification or database request", async () => {
  let networkCalls = 0;
  const result = await handle(request(payload(), { Origin: "https://evil.example" }), env, async () => {
    networkCalls++;
    throw new Error("must not be called");
  });
  assert.equal(result.status, 403);
  assert.equal(networkCalls, 0);
});

test("rejects invalid phone, missing consent, honeypot and malformed payload before backend calls", async (t) => {
  const cases = [
    ["invalid phone", { ...payload(), mobile: "1234567890" }],
    ["missing consent", { ...payload(), contactConsent: false }],
    ["filled honeypot", { ...payload(), website: "bot" }],
    ["unknown personal-data field", { ...payload(), email: "person@example.com" }],
  ];
  for (const [name, value] of cases) {
    await t.test(name, async () => {
      let calls = 0;
      const result = await handle(request(value), env, async () => { calls++; throw new Error(); });
      assert.equal(result.status, 400);
      assert.equal(calls, 0);
    });
  }
});

test("rejects Turnstile hostname or action mismatch without calling Supabase", async () => {
  const { calls, fake } = fetchSequence({ captcha: { hostname: "wrong.example" } });
  const result = await handle(request(), env, fake);
  assert.equal(result.status, 400);
  assert.equal(calls.length, 1);
});

test("converts database rate-limit rejection to a safe 429 response", async () => {
  const { fake } = fetchSequence({
    rpc: { code: "P0001", message: "Callback rate limit exceeded" },
    rpcStatus: 400,
  });
  const result = await handle(request(), env, fake);
  assert.equal(result.status, 429);
  assert.match((await result.json()).error, /try again later/);
});

test("backend failure never reports a saved callback or leaks provider error text", async () => {
  const { fake } = fetchSequence({
    rpc: { code: "XX000", message: "secret database detail" },
    rpcStatus: 500,
  });
  const result = await handle(request(), env, fake);
  assert.equal(result.status, 503);
  const body = await result.text();
  assert.match(body, /not been confirmed as saved/);
  assert.equal(body.includes("secret database detail"), false);
});

test("returns unavailable when secure bindings are missing", async () => {
  const result = await handle(request(), { ...env, CALLBACK_INGRESS_SECRET: "" }, async () => {
    throw new Error("must not call backend");
  });
  assert.equal(result.status, 503);
});
