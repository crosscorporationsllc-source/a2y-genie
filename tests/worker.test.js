import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const baseEnv = {
  OPENROUTER_API_KEY: "test-key",
  PILOT_PASSWORD: "test-password",
  AUTH_SECRET: "test-auth-secret-at-least-32-bytes-long",
  OPENROUTER_MODEL: "openrouter/free",
  OPENROUTER_BASE_URL: "https://openrouter.ai/api/v1",
  APP_ORIGIN: "https://genie.gymmy.vip",
  ASSETS: { fetch: async () => new Response("static") }
};
async function loginCookie(env=baseEnv,password=env.PILOT_PASSWORD){
  const response=await worker.fetch(new Request("https://test/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password})}),env);
  assert.equal(response.status,200);
  return response.headers.get("set-cookie").split(";")[0];
}

test("health reports service configuration without exposing secrets", async () => {
  const r = await worker.fetch(new Request("https://test/api/health"), baseEnv);
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.ok, true);
  assert.equal(d.aiConfigured, true);
  assert.equal(d.databaseConfigured, false);
  assert.equal(JSON.stringify(d).includes("test-key"), false);
});

test("authenticated chat gives a clear configuration error when the API key is missing", async () => {
  const env = { ...baseEnv };
  delete env.OPENROUTER_API_KEY;
  const r = await worker.fetch(new Request("https://test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "cookie": await loginCookie() },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] })
  }), env);
  const d = await r.json();
  assert.equal(r.status, 503);
  assert.match(d.error, /OPENROUTER_API_KEY/);
});

test("authenticated chat rejects malformed message lists", async () => {
  const r = await worker.fetch(new Request("https://test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "cookie": await loginCookie() },
    body: JSON.stringify({ messages: [] })
  }), baseEnv);
  assert.equal(r.status, 400);
});

test("authenticated chat reaches OpenRouter and returns its reply", async () => {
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
      headers: { "content-type": "application/json", "cookie": await loginCookie() },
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


test("chat extracts text parts from OpenRouter structured content", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    model: "provider/model",
    choices: [{ message: { content: [{ type: "text", text: "Hello " }, { type: "text", text: "from GENIE." }] } }]
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const r = await worker.fetch(new Request("https://test/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "cookie": await loginCookie() },
      body: JSON.stringify({ messages: [{ role: "user", content: "Say hello." }] })
    }), baseEnv);
    const d = await r.json();
    assert.equal(r.status, 200);
    assert.equal(d.reply, "Hello from GENIE.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("chat reports useful provider diagnostics when no text is returned", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    model: "provider/model",
    choices: [{ message: {}, finish_reason: "length" }]
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const r = await worker.fetch(new Request("https://test/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "cookie": await loginCookie() },
      body: JSON.stringify({ messages: [{ role: "user", content: "Say hello." }] })
    }), baseEnv);
    const d = await r.json();
    assert.equal(r.status, 502);
    assert.match(d.error, /length/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("static assets route", async () => {
  const r = await worker.fetch(new Request("https://test/"), baseEnv);
  assert.equal(await r.text(), "static");
});

test("transcription reports a clear error when the Cloudflare AI binding is missing", async () => {
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(1500)], { type: "audio/webm" }), "voice.webm");
  const r = await worker.fetch(new Request("https://test/api/transcribe", { method: "POST", headers: { cookie: await loginCookie() }, body: form }), baseEnv);
  const d = await r.json();
  assert.equal(r.status, 503);
  assert.match(d.error, /AI binding/);
});

test("transcription sends uploaded audio to Cloudflare Whisper and returns words", async () => {
  const env = { ...baseEnv, AI: { run: async (model, input) => {
    assert.equal(model, "@cf/openai/whisper-large-v3-turbo");
    assert.equal(input.task, "transcribe");
    assert.equal(input.language, "en");
    assert.ok(typeof input.audio === "string" && input.audio.length > 0);
    return { text: "Hello GENIE, can you hear me?", word_count: 6 };
  } } };
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(1600)], { type: "audio/webm" }), "voice.webm");
  const r = await worker.fetch(new Request("https://test/api/transcribe", { method: "POST", headers: { cookie: await loginCookie() }, body: form }), env);
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.text, "Hello GENIE, can you hear me?");
  assert.equal(d.wordCount, 6);
});

test("private chat rejects requests without a signed-in session", async () => {
  const r=await worker.fetch(new Request("https://test/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:"hello"}]})}),baseEnv);
  assert.equal(r.status,401);
});
test("session endpoint reports signed-in state only for a valid cookie", async () => {
  const anonymous=await worker.fetch(new Request("https://test/api/session"),baseEnv);
  assert.equal((await anonymous.json()).authenticated,false);
  const cookie=await loginCookie();
  const signedIn=await worker.fetch(new Request("https://test/api/session",{headers:{cookie}}),baseEnv);
  assert.equal((await signedIn.json()).authenticated,true);
});
test("login rejects an incorrect password", async () => {
  const r=await worker.fetch(new Request("https://test/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:"wrong"})}),baseEnv);
  assert.equal(r.status,401);
});
test("login refuses to issue a session when secrets are not configured", async () => {
  const env={...baseEnv};delete env.PILOT_PASSWORD;delete env.AUTH_SECRET;
  const r=await worker.fetch(new Request("https://test/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:"anything"})}),env);
  assert.equal(r.status,503);
});
