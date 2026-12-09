import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return {
        url: "data:text/javascript,export const defineTool = (def) => def;",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

const { createProviderModule, assertCompleteAnswers } = await import("../lib/providers.js");
const { createUsageModule } = await import("../lib/usage.js");
const { redactText } = await import("../lib/redact.js");
const { apply } = await import("../lib/index.js");

const body = { state: "test", model: "test", questions: { urgent: { type: "noul", instructions: "urgent?" } } };

function moduleFor(fetchImpl) {
  const old = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  const mod = createProviderModule({ defaultTimeoutMs: 1000, userAgent: "test" });
  return { mod, restore: () => { globalThis.fetch = old; } };
}

test("partial answers fail instead of being reported as a successful decision", async () => {
  let calls = 0;
  const { mod, restore } = moduleFor(async () => {
    calls += 1;
    return new Response(JSON.stringify({ answers: {} }), { status: 200 });
  });
  try {
    await assert.rejects(mod.decide({ options: {}, body }), /missing|no recognizable/i);
    assert.equal(calls, 1);
  } finally { restore(); }
});

test("authentication failures stop the cascade; transient failures may fall back", async () => {
  let calls = 0;
  const { mod, restore } = moduleFor(async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: "denied" }), { status: 401 });
  });
  try {
    await assert.rejects(mod.decide({ options: { cascade: ["openai-chat"] }, body }), /credential|401/i);
    assert.equal(calls, 1, "fallback must not repeat an authentication failure");
  } finally { restore(); }

  const transient = moduleFor(async (_url, init) => {
    const payload = JSON.parse(init.body);
    if (payload.questions) return new Response("{}", { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answers: { urgent: { type: "noul", noul: 0.8 } } }) } }] }), { status: 200 });
  });
  try {
    const result = await transient.mod.decide({
      options: { cascade: ["openai-chat"], providerSettings: { "openai-chat": { baseURL: "https://other.invalid/v1" } } }, body,
    });
    assert.equal(result.provider, "openai-chat");
    assert.deepEqual(result.fallbackFrom, ["systemone"]);
  } finally { transient.restore(); }
});

test("fallback providers do not inherit another provider's credential or endpoint", async () => {
  const seen = [];
  const { mod, restore } = moduleFor(async (url, init) => {
    seen.push({ url, auth: init.headers.authorization });
    if (seen.length === 1) return new Response("{}", { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answers: { urgent: { type: "noul", noul: 0.8 } } }) } }] }), { status: 200 });
  });
  try {
    const result = await mod.decide({
      options: {
        provider: "systemone", baseURL: "https://primary.invalid/v1", apiKey: "PRIMARY_SECRET", cascade: ["openai-chat"],
        providerSettings: { "openai-chat": { apiKey: "SECONDARY_SECRET", baseURL: "https://secondary.invalid/v1" } },
      }, body,
    });
    assert.equal(result.provider, "openai-chat");
    assert.deepEqual(seen.map((x) => x.auth), ["Bearer PRIMARY_SECRET", "Bearer SECONDARY_SECRET"]);
  } finally { restore(); }
});

test("caller cancellation is not retried through the cascade", async () => {
  const controller = new AbortController();
  let calls = 0;
  const { mod, restore } = moduleFor(async () => {
    calls += 1;
    controller.abort();
    throw new DOMException("Aborted", "AbortError");
  });
  try {
    await assert.rejects(mod.decide({ options: { cascade: ["openai-chat"] }, body, signal: controller.signal }), /abort/i);
    assert.equal(calls, 1);
  } finally { restore(); }
});

test("usage records every attempt, rejects excess calls, and keeps failures metered", () => {
  const dir = mkdtempSync(join(tmpdir(), "jev-reserve-"));
  try {
    const mod = createUsageModule({ filePath: join(dir, "usage.json") });
    mod.configure({ persist: true });
    const quota = { enabled: true, enforce: true, dailyCallLimit: 2 };
    const a = mod.begin(quota, { kind: "decision" });
    const b = mod.begin(quota, { kind: "decision" });
    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    const c = mod.begin(quota, { kind: "decision" });
    assert.equal(c.ok, false);
    a.lease.settle({ inputTokens: 5 });
    a.lease.settle({ inputTokens: 99 });
    b.lease.settle({ error: "network failed", status: "failed" });
    assert.equal(mod.snapshot({ quota }).quota.used.dailyCalls, 2);
    const fresh = createUsageModule({ filePath: join(dir, "usage.json") });
    fresh.configure({ persist: true });
    assert.equal(fresh.snapshot({ quota }).quota.used.dailyCalls, 2, "recorded attempts survive restart");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("independent usage writers preserve all attempts and never share a temp file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jev-writers-"));
  const file = join(dir, "usage.json");
  try {
    const source = `
      import { createUsageModule } from ${JSON.stringify(new URL("../lib/usage.js", import.meta.url).href)};
      const m = createUsageModule({ filePath: ${JSON.stringify(file)} });
      m.configure({ persist: true });
      for (let i = 0; i < 20; i++) m.begin({ enabled: true, enforce: true, dailyCallLimit: 1000 }, { kind: "decision" });
    `;
    await Promise.all([0, 1].map(() => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ["--input-type=module", "-e", source], { stdio: "pipe" });
      let err = "";
      child.stderr.on("data", (chunk) => { err += chunk; });
      child.on("error", reject);
      child.on("close", (code) => code === 0 ? resolve() : reject(new Error(err)));
    })));
    const mod = createUsageModule({ filePath: file });
    mod.configure({ persist: true });
    assert.equal(mod.snapshot({ quota: {} }).windows.all.calls, 40);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("redaction covers credentials and common PII without changing counters", () => {
  const input = "Authorization: Bearer abc123 email alice@example.com phone 13800138000 api_key=supersecret";
  const out = redactText(input);
  for (const secret of ["abc123", "alice@example.com", "13800138000", "supersecret"]) assert.ok(!out.includes(secret), out);
  const mod = createUsageModule({ filePath: null });
  mod.record({ kind: "decision", stateHead: input, calls: 1 });
  assert.equal(mod.snapshot({ quota: {} }).windows.all.calls, 1);
  const persisted = JSON.stringify(mod.snapshot({ quota: {} }));
  assert.ok(!persisted.includes("supersecret"));
  assert.ok(readFileSync(new URL("../package.json", import.meta.url), "utf8").includes("dsh-jev-verify"));
});

function buildSystemOneAnswers(req) {
  const answers = {};
  for (const [key, q] of Object.entries(req.questions ?? {})) {
    if (q.type === "noul") {
      answers[key] = { type: "noul", noul: 0.9 };
    } else if (q.type === "choice") {
      const keys = Array.isArray(q.criteria) ? q.criteria : Object.keys(q.criteria ?? {});
      const first = keys[0] ?? "yes";
      answers[key] = { type: "choice", choice: first, confidence: 0.9, probabilities: { [first]: 0.9 } };
    } else if (q.type === "score") {
      const levels = Array.isArray(q.criteria) ? q.criteria : ["low", "mid", "high"];
      answers[key] = {
        type: "score",
        score: Math.min(1, levels.length - 1),
        confidence: 0.9,
        legend: Object.fromEntries(levels.map((l, i) => [String(i), l])),
        probabilities: Object.fromEntries(levels.map((_, i) => [String(i), i === 1 ? 0.9 : 0.05])),
      };
    }
  }
  return { model: req.model ?? "multilingual-cal", answers, usage: { input_tokens: 100, output_tokens: 0 } };
}

function mountPlugin(t, configOverrides = {}, fetchImpl) {
  const tempHome = mkdtempSync(join(tmpdir(), "dsh-jev-rel-"));
  const origHome = process.env.DSH_HOME;
  const origFetch = globalThis.fetch;
  process.env.DSH_HOME = tempHome;
  if (fetchImpl) globalThis.fetch = fetchImpl;
  t.after(() => {
    globalThis.fetch = origFetch;
    if (origHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = origHome;
    rmSync(tempHome, { recursive: true, force: true });
  });

  const tools = new Map();
  const listeners = new Map();
  const config = {
    enabled: true,
    provider: "systemone",
    baseURL: "http://127.0.0.1:8765/v1",
    model: "multilingual-cal",
    apiKey: "local-key",
    autoGuard: { enabled: false },
    autoTriage: { enabled: false },
    dashboard: { enabled: false },
    quota: { enabled: true, persist: true },
    ...configOverrides,
  };
  const ctx = {
    config,
    tools: {
      register(def) { tools.set(def.name, def); },
      get(name) { return tools.get(name); },
    },
    inject(services, fn) {
      if (Array.isArray(services) && services.includes("webServer")) {
        fn({ webServer: { register() {} } });
      }
    },
    on(event, fn) {
      listeners.set(event, [...(listeners.get(event) ?? []), fn]);
      return () => {};
    },
  };
  apply(ctx, config);
  return { tools, listeners, tempHome, config };
}

test("strict validation, error classification, openai-chat settle, HF partial failure, and systemone empty override isolation", async () => {
  assert.throws(() => assertCompleteAnswers({ u: { type: "noul", noul: 1.5 } }, { u: { type: "noul", instructions: "u?" } }), /invalid/);
  assert.throws(() => assertCompleteAnswers({ s: { type: "score", score: 0 } }, { s: { type: "score", instructions: "s?", criteria: ["only-one"] } }), /invalid/);

  const invalidCases = [
    { q: { urgent: { type: "noul", instructions: "u?" } }, resp: { answers: { urgent: { type: "noul", refusal: "blocked" } } } },
    { q: { urgent: { type: "noul", instructions: "u?" } }, resp: { answers: { urgent: { type: "choice", choice: "yes" } } } },
    { q: { pick: { type: "choice", instructions: "p?", criteria: { a: "A", b: "B" } } }, resp: { answers: { pick: { type: "choice", choice: "c" } } } },
    { q: { rate: { type: "score", instructions: "r?", criteria: ["low", "high"] } }, resp: { answers: { rate: { type: "score", score: 5 } } } },
  ];
  for (const tc of invalidCases) {
    const settled = [];
    const { mod, restore } = moduleFor(async () => new Response(JSON.stringify(tc.resp), { status: 200 }));
    try {
      await assert.rejects(
        mod.decide({
          options: {},
          body: { state: "s", model: "m", questions: tc.q },
          onAttempt: async () => ({ ok: true, lease: { settle: (m) => settled.push(m) } }),
        }),
        /missing or invalid/,
      );
      assert.equal(settled.length, 1);
      assert.equal(settled[0].status, "failed");
    } finally { restore(); }
  }

  for (const content of ["   ", "not valid json"]) {
    const settled = [];
    const { mod, restore } = moduleFor(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }));
    try {
      await assert.rejects(
        mod.decide({
          options: { provider: "openai-chat", providerSettings: { "openai-chat": { baseURL: "https://chat.invalid/v1" } } },
          body,
          onAttempt: async () => ({ ok: true, lease: { settle: (m) => settled.push(m) } }),
        }),
      );
      assert.equal(settled.length, 1);
      assert.equal(settled[0].status, "failed");
    } finally { restore(); }
  }

  for (const status of [451, 404, 422]) {
    let calls = 0;
    const { mod, restore } = moduleFor(async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: "terminal" }), { status });
    });
    try {
      await assert.rejects(
        mod.decide({ options: { cascade: ["openai-chat"] }, body }),
        (err) => err.providerStatus === status && err.retryable === false,
      );
      assert.equal(calls, 1, `status ${status} must stop cascade`);
    } finally { restore(); }
  }

  {
    let calls = 0;
    const { mod, restore } = moduleFor(async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: "slow down" }), { status: 429, headers: { "retry-after": "3" } });
    });
    try {
      await assert.rejects(
        mod.decide({ options: {}, body }),
        (err) => err.providerStatus === 429 && err.retryable === true && /Retry-After: 3/.test(err.message),
      );
      assert.equal(calls, 1);
    } finally { restore(); }
  }

  {
    let calls = 0;
    const { mod, restore } = moduleFor(async (_url, init) => {
      calls += 1;
      const payload = JSON.parse(init.body);
      if (payload.questions) return new Response("{}", { status: 429, headers: { "retry-after": "3" } });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answers: { urgent: { type: "noul", noul: 0.7 } } }) } }] }), { status: 200 });
    });
    try {
      const outcome = await mod.decide({
        options: { cascade: ["openai-chat"], providerSettings: { "openai-chat": { baseURL: "https://chat.invalid/v1" } } },
        body,
      });
      assert.equal(calls, 2);
      assert.equal(outcome.provider, "openai-chat");
      assert.deepEqual(outcome.fallbackFrom, ["systemone"]);
    } finally { restore(); }
  }

  {
    const settled = [];
    const { mod, restore } = moduleFor(async (_url, init) => {
      const payload = JSON.parse(init.body);
      if (payload.parameters?.candidate_labels?.includes("alpha")) {
        return new Response(JSON.stringify({ bad: "shape" }), { status: 200 });
      }
      return new Response(JSON.stringify({ labels: ["yes", "no"], scores: [0.9, 0.1] }), { status: 200 });
    });
    try {
      await assert.rejects(
        mod.decide({
          options: { provider: "huggingface", providerSettings: { huggingface: { baseURL: "https://hf.invalid" } } },
          body: {
            state: "test",
            model: "test",
            questions: {
              q1: { type: "noul", instructions: "q1?" },
              q2: { type: "choice", instructions: "q2?", criteria: { alpha: "A", beta: "B" } },
            },
          },
          onAttempt: async () => ({ ok: true, lease: { settle: (m) => settled.push(m) } }),
        }),
        (err) => err.retryable === false && /one or more questions failed/.test(err.message),
      );
      assert.equal(settled.length, 2);
      assert.deepEqual(settled.map((s) => s.status).sort(), ["failed", "ok"]);
    } finally { restore(); }
  }

  {
    const seen = [];
    const { mod, restore } = moduleFor(async (url, init) => {
      seen.push({ url, auth: init.headers.authorization });
      return new Response(JSON.stringify({ answers: { urgent: { type: "noul", noul: 0.8 } } }), { status: 200 });
    });
    try {
      await mod.decide({
        options: {
          provider: "systemone",
          baseURL: "https://top.invalid/v1",
          apiKey: "TOP_KEY",
          providerSettings: { systemone: { baseURL: "", apiKey: "" } },
        },
        body,
      });
      assert.deepEqual(seen, [{ url: "https://top.invalid/v1/systemone", auth: "Bearer TOP_KEY" }]);
    } finally { restore(); }
  }
});

test("hard budget enforcement (quota.enforce=true) covers manual, auto, probe, and fan-out paths", async (t) => {
  let fetchCalls = 0;
  const { tools, listeners } = mountPlugin(
    t,
    {
      autoGuard: { enabled: true, tools: ["bash"] },
      autoTriage: { enabled: true, minChars: 5 },
      quota: { enabled: true, enforce: true, persist: true, dailyCallLimit: 1 },
    },
    async (_url, init) => {
      fetchCalls += 1;
      return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
    },
  );

  const signal = new AbortController().signal;
  await tools.get("jev_decision").execute(
    { state: "First metered call", questions: [{ name: "urgent", type: "noul", instructions: "Is urgent" }] },
    { signal },
  );
  assert.equal(fetchCalls, 1);

  await assert.rejects(
    tools.get("jev_decision").execute(
      { state: "Exceeds limit", questions: [{ name: "urgent", type: "noul", instructions: "Is urgent" }] },
      { signal },
    ),
    /quota exceeded/i,
  );
  assert.equal(fetchCalls, 1);

  const probeRes = await tools.get("jev_providers").execute({ probe: true }, { signal });
  assert.equal(fetchCalls, 1);
  assert.ok(probeRes.probed.every((r) => r.ok === false && /quota exceeded/i.test(r.error)));

  const stepMessages = [{ role: "user", content: [{ type: "text", text: "Please classify these tickets" }] }];
  for (const fn of listeners.get("agent/pre-step") ?? []) {
    const out = await fn({ step: 1, messages: stepMessages }, async () => ({ kind: "accept", messages: stepMessages }));
    assert.equal(out.kind, "accept");
  }
  assert.equal(fetchCalls, 1);

  for (const fn of listeners.get("tools/pre-execute") ?? []) {
    const res = await fn({ name: "bash", arguments: { command: "git reset --hard HEAD~1" } }, async () => ({ pass: true }));
    assert.deepEqual(res, { pass: true });
  }
  for (const fn of listeners.get("tools/post-execute") ?? []) {
    const big = "repeat ".repeat(50);
    await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({}));
    await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({}));
    const res = await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({ pass: true }));
    assert.deepEqual(res, { pass: true });
  }
  assert.equal(fetchCalls, 1);

  for (const [toolName, args] of [
    ["jev_batch", { items: ["a", "b", "c", "d", "e"], preset: "sentiment" }],
    ["jev_choose", { options: ["opt1", "opt2", "opt3", "opt4"] }],
    ["jev_verify", {}],
  ]) {
    let fanOutCalls = 0;
    const sub = mountPlugin(
      t,
      { quota: { enabled: true, enforce: true, persist: true, dailyCallLimit: 2 } },
      async (_url, init) => {
        fanOutCalls += 1;
        return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
      },
    );
    if (toolName === "jev_batch") {
      const batchRes = await sub.tools.get(toolName).execute(args, { signal });
      assert.equal(batchRes.failed, 3);
    } else {
      await assert.rejects(sub.tools.get(toolName).execute(args, { signal }), /quota exceeded/i);
    }
    assert.ok(fanOutCalls <= 2, `${toolName} sent ${fanOutCalls} calls (> 2 limit)`);
  }
});

test("cancellation propagates across jev_batch, jev_choose, and jev_verify", async (t) => {
  let fetchCalls = 0;
  const { tools } = mountPlugin(
    t,
    { quota: { enabled: true, persist: false } },
    async (_url, init) => {
      fetchCalls += 1;
      return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
    },
  );

  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(tools.get("jev_batch").execute({ items: ["a", "b"], preset: "sentiment" }, { signal: preAborted.signal }), /abort/i);
  await assert.rejects(tools.get("jev_choose").execute({ options: ["opt1", "opt2"] }, { signal: preAborted.signal }), /abort/i);
  await assert.rejects(tools.get("jev_verify").execute({}, { signal: preAborted.signal }), /abort/i);
  assert.equal(fetchCalls, 0);

  const batchAbort = new AbortController();
  let batchFetches = 0;
  const batchMount = mountPlugin(
    t,
    { quota: { enabled: true, persist: false } },
    async (_url, init) => {
      batchFetches += 1;
      if (batchFetches === 1) {
        batchAbort.abort();
      }
      if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
    },
  );
  await assert.rejects(
    batchMount.tools.get("jev_batch").execute({ items: ["i0", "i1", "i2", "i3"], preset: "sentiment", concurrency: 1 }, { signal: batchAbort.signal }),
    /abort/i,
  );
  assert.ok(batchFetches < 4, `expected batch abort before 4 calls, got ${batchFetches}`);

  const verifyAbort = new AbortController();
  let verifyFetches = 0;
  const verifyMount = mountPlugin(
    t,
    { quota: { enabled: true, persist: false } },
    async (_url, init) => {
      verifyFetches += 1;
      if (verifyFetches === 2) {
        verifyAbort.abort();
        throw new DOMException("Aborted", "AbortError");
      }
      return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
    },
  );
  await assert.rejects(verifyMount.tools.get("jev_verify").execute({}, { signal: verifyAbort.signal }), /abort/i);
  assert.ok(verifyFetches < 27, `expected verify abort before 27 calls, got ${verifyFetches}`);
});

test("usage accounting avoids typeCounts double-counting, computes systemone cost, keeps non-systemone zero, and stays monotonic >400", () => {
  const mod = createUsageModule({ filePath: null });
  const quota = { enabled: true, enforce: false };
  const sysLease = mod.begin(quota, {
    kind: "decision",
    provider: "systemone",
    questions: [{ name: "a", type: "noul" }, { name: "b", type: "choice" }],
  });
  assert.equal(sysLease.ok, true);
  sysLease.lease.settle({ inputTokens: 1000, latencyMs: 120, status: "ok" });
  const sysSnap = mod.snapshot({ quota });
  assert.deepEqual(sysSnap.windows.today.typeCounts, { noul: 1, choice: 1 });
  assert.deepEqual(sysSnap.windows.session.typeCounts, { noul: 1, choice: 1 });
  assert.equal(sysSnap.windows.today.costUs, (1000 * 0.042) / 1e6);
  assert.equal(sysSnap.windows.session.costUs, (1000 * 0.042) / 1e6);

  const extMod = createUsageModule({ filePath: null });
  const extLease = extMod.begin(quota, { kind: "decision", provider: "openai-chat", questions: [{ name: "a", type: "noul" }] });
  extLease.lease.settle({ inputTokens: 1000, latencyMs: 90, status: "ok" });
  const extSnap = extMod.snapshot({ quota });
  assert.equal(extSnap.windows.today.costUs, 0);
  assert.equal(extSnap.windows.session.costUs, 0);

  const monoMod = createUsageModule({ filePath: null });
  for (let i = 0; i < 405; i += 1) {
    assert.equal(monoMod.begin(quota, { kind: "decision" }).ok, true);
  }
  const monoSnap = monoMod.snapshot({ quota });
  assert.equal(monoSnap.windows.session.calls, 405);
  assert.equal(monoSnap.quota.used.sessionCalls, 405);
});

test("end-to-end redaction protects usage file, roll JSONL, overview, usage, and provider errors while preserving timestamps", async (t) => {
  const canaries = ["sk-canary12345678", "canary_secret_val", "alice@example.com", "13800138000", "+14155550123"];
  const redactedSample = redactText("ts=1765305500000 phone=+14155550123");
  assert.ok(redactedSample.includes("1765305500000"), redactedSample);
  assert.ok(!redactedSample.includes("+14155550123"), redactedSample);
  assert.ok(redactedSample.includes("[PHONE]"), redactedSample);

  let mode = "ok";
  const { tools, tempHome } = mountPlugin(
    t,
    {
      dashboard: { enabled: true },
      quota: { enabled: true, persist: true },
    },
    async (_url, init) => {
      if (mode === "fail") {
        return new Response("Bearer sk-canary12345678 api_key=canary_secret_val alice@example.com", { status: 500 });
      }
      return new Response(JSON.stringify(buildSystemOneAnswers(JSON.parse(init.body))), { status: 200 });
    },
  );

  const signal = new AbortController().signal;
  const secretState = "ts=1765305500000 Bearer sk-canary12345678 api_key=canary_secret_val alice@example.com 13800138000 +14155550123";
  await tools.get("jev_decision").execute(
    { state: secretState, questions: [{ name: "urgent", type: "noul", instructions: "u?" }] },
    { signal },
  );

  mode = "fail";
  let thrownMessage = "";
  try {
    await tools.get("jev_decision").execute(
      { state: secretState, questions: [{ name: "urgent", type: "noul", instructions: "u?" }] },
      { signal },
    );
    assert.fail("expected 500 error");
  } catch (err) {
    thrownMessage = err.message;
  }

  const overview = await tools.get("jev_overview").execute({}, { signal });
  const usageSnap = await tools.get("jev_usage").execute({}, { signal });
  assert.equal(usageSnap.windows.all.calls, 2);

  const usageFileText = readFileSync(join(tempHome, "jev-usage.json"), "utf8");
  const rollFileText = readFileSync(join(tempHome, "jev-roll.jsonl"), "utf8");
  const serializedOverview = JSON.stringify(overview);
  const serializedUsage = JSON.stringify(usageSnap);

  for (const canary of canaries) {
    assert.ok(!thrownMessage.includes(canary), `error leaked ${canary}`);
    assert.ok(!usageFileText.includes(canary), `jev-usage.json leaked ${canary}`);
    assert.ok(!rollFileText.includes(canary), `jev-roll.jsonl leaked ${canary}`);
    assert.ok(!serializedOverview.includes(canary), `jev_overview leaked ${canary}`);
    assert.ok(!serializedUsage.includes(canary), `jev_usage leaked ${canary}`);
  }
  assert.ok(rollFileText.includes("1765305500000"), "timestamp should survive redaction");
});
