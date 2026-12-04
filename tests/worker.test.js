import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const baseEnv = {
  OPENROUTER_API_KEY: "test-key",
  OPENROUTER_MODEL: "openrouter/free",
  OPENROUTER_BASE_URL: "https://openrouter.ai/api/v1",
  APP_ORIGIN: "https://genie.gymmy.vip",
  ASSETS: { fetch: async () => new Response("static") }
};

test("health reports service configuration without exposing secrets", async () => {
  const r = await worker.fetch(new Request("https://test/api/health"), baseEnv);
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.ok, true);
  assert.equal(d.aiConfigured, true);
  assert.equal(d.databaseConfigured, false);
  assert.equal(JSON.stringify(d).includes("test-key"), false);
});

test("chat gives a clear configuration error when the API key is missing", async () => {
  const env = { ...baseEnv };
  delete env.OPENROUTER_API_KEY;
  const r = await worker.fetch(new Request("https://test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] })
  }), env);
  const d = await r.json();
  assert.equal(r.status, 503);
  assert.match(d.error, /OPENROUTER_API_KEY/);
});

test("chat rejects malformed message lists", async () => {
  const r = await worker.fetch(new Request("https://test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [] })
  }), baseEnv);
  assert.equal(r.status, 400);
});

test("chat reaches OpenRouter without a pilot password and returns its reply", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer test-key");
    const sent = JSON.parse(options.body);
    assert.equal(sent.model, "openrouter/free");
    assert.equal(sent.messages.at(-1).content, "Say hello.");
    return new Response(JSON.stringify({
      model: "openrouter/free",
      choices: [{ message: { content: "Hello from GENIE." } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const r = await worker.fetch(new Request("https://test/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Say hello." }] })
    }), baseEnv);
    const d = await r.json();
    assert.equal(r.status, 200);
    assert.equal(d.reply, "Hello from GENIE.");
    assert.equal(d.model, "openrouter/free");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("static assets route", async () => {
  const r = await worker.fetch(new Request("https://test/"), baseEnv);
  assert.equal(await r.text(), "static");
});
