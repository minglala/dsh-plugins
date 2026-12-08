import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

const { apply, verifyAgainstLiveApi } = await import("../lib/index.js");
const { VERIFY_CASES } = await import("../lib/cases.js");
const { createUsageModule, formatUsage } = await import("../lib/usage.js");

/**
 * Mirrors DSH `@deepseek-ai/dsh-tools` `walkJsonValue(value, true)` so tests
 * enforce the exact host lossless-JSON contract (rejecting undefined, NaN,
 * Infinity, -0, non-plain objects/arrays, symbol/non-enumerable keys, and
 * true ancestor cycles while permitting shared acyclic references).
 */
function assertLosslessJson(value, label, path = "$", ancestors = new Set()) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return;
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value) && !Object.is(value, -0), `${label}: ${path} has non-lossless number ${String(value)}`);
    return;
  }
  assert.equal(typeof value, "object", `${label}: ${path} has non-JSON primitive (${typeof value}: ${String(value)})`);
  assert.ok(!ancestors.has(value), `${label}: ${path} has circular reference`);
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      assert.equal(Object.getPrototypeOf(value), Array.prototype, `${label}: ${path} has non-plain Array prototype`);
      assert.equal(Reflect.ownKeys(value).length, value.length + 1, `${label}: ${path} array has extra own keys`);
      for (let i = 0; i < value.length; i += 1) {
        assert.ok(Object.hasOwn(value, i), `${label}: ${path}[${i}] is a sparse hole`);
        assertLosslessJson(value[i], label, `${path}[${i}]`, ancestors);
      }
      return;
    }
    const proto = Object.getPrototypeOf(value);
    assert.ok(proto === Object.prototype || proto === null, `${label}: ${path} has non-plain object prototype`);
    for (const key of Reflect.ownKeys(value)) {
      assert.equal(typeof key, "string", `${label}: ${path} has symbol key`);
      assert.ok(Object.prototype.propertyIsEnumerable.call(value, key), `${label}: ${path}.${key} is non-enumerable`);
      assertLosslessJson(value[key], label, `${path}.${key}`, ancestors);
    }
  } finally {
    ancestors.delete(value);
  }
}

function buildSystemOneStub({ failOnStateSubstring = null, omitUsage = false, scoreMode = "full" } = {}) {
  return async (_url, init) => {
    const req = JSON.parse(init.body);
    if (failOnStateSubstring && String(req.state).includes(failOnStateSubstring)) {
      return new Response(JSON.stringify({ error: "simulated row failure" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    const answers = {};
    for (const [key, q] of Object.entries(req.questions ?? {})) {
      const matchedCase = VERIFY_CASES.find((c) => c.state === req.state && c.questions.some((cq) => cq.key === key));
      const cq = matchedCase?.questions.find((item) => item.key === key);
      if (q.type === "noul") {
        const expected = cq?.expected;
        answers[key] = { type: "noul", noul: expected === false ? 0.04 : 0.93 };
      } else if (q.type === "choice") {
        const keys = Object.keys(q.criteria ?? {});
        const picked = cq?.expected ?? keys[0] ?? "yes";
        const probs = Object.fromEntries(keys.map((k) => [k, k === picked ? 0.91 : 0.09 / Math.max(1, keys.length - 1)]));
        answers[key] = { type: "choice", choice: picked, confidence: 0.91, probabilities: probs };
      } else if (q.type === "score") {
        const levels = Array.isArray(q.criteria) ? q.criteria : ["low", "mid", "high"];
        let floatScore = 1.980841;
        let expectedIdx = levels.length - 1;
        if (cq) {
          expectedIdx = cq.expected;
          if (matchedCase.id === "severity-high") floatScore = 1.9808410126017935;
          else if (matchedCase.id === "severity-low") floatScore = 0.10222142228365831;
          else if (matchedCase.id === "satisfaction-low") floatScore = 0.01289840309125948;
          else if (matchedCase.id === "satisfaction-high") floatScore = 2.921488644537426;
          else floatScore = expectedIdx;
        }
        if (scoreMode === "no-legend-no-probs") {
          answers[key] = { type: "score", score: floatScore, confidence: 0.92 };
        } else {
          const legend = Object.fromEntries(levels.map((label, i) => [String(i), label]));
          const probs = Object.fromEntries(levels.map((_, i) => [String(i), i === expectedIdx ? 0.94 : 0.06 / Math.max(1, levels.length - 1)]));
          answers[key] = { type: "score", score: floatScore, confidence: 0.94, legend, probabilities: probs };
        }
      }
    }
    const payload = { model: req.model ?? "multilingual-cal", answers };
    if (!omitUsage) payload.usage = { input_tokens: 45, output_tokens: 0 };
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
}

test("all 8 tools, presentationMeta, and all 7 ledger entry kinds produce lossless JSON", async (t) => {
  const tempHome = mkdtempSync(join(tmpdir(), "dsh-jev-reg-"));
  const origHome = process.env.DSH_HOME;
  const origFetch = globalThis.fetch;
  process.env.DSH_HOME = tempHome;
  t.after(() => {
    globalThis.fetch = origFetch;
    if (origHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = origHome;
    rmSync(tempHome, { recursive: true, force: true });
  });

  const tools = new Map();
  const listeners = new Map();
  const fakeCtx = {
    config: {
      enabled: true,
      provider: "systemone",
      baseURL: "http://127.0.0.1:8765/v1",
      model: "multilingual-cal",
      apiKey: "local",
      autoGuard: { enabled: true },
      autoTriage: { enabled: true },
      dashboard: { enabled: false },
      quota: { enabled: true, persist: false },
    },
    tools: {
      register(def) {
        tools.set(def.name, def);
      },
      get(name) {
        return tools.get(name);
      },
    },
    inject() {},
    on(event, fn) {
      listeners.set(event, [...(listeners.get(event) ?? []), fn]);
      return () => {};
    },
  };

  apply(fakeCtx, fakeCtx.config);
  assert.deepEqual([...tools.keys()].sort(), [
    "jev_batch",
    "jev_choose",
    "jev_decision",
    "jev_guard_status",
    "jev_overview",
    "jev_providers",
    "jev_usage",
    "jev_verify",
  ]);

  const signal = new AbortController().signal;
  async function invokeAndVerify(name, args, label = name) {
    const def = tools.get(name);
    assert.ok(def, `missing tool ${name}`);
    const value = await def.execute(args, { signal });
    assertLosslessJson(value, `${label}.execute`);
    if (def.output?.presentationMeta) {
      assertLosslessJson(def.output.presentationMeta(args, value), `${label}.presentationMeta`);
      assertLosslessJson(def.output.presentationMeta({}, {}), `${label}.presentationMeta(empty)`);
    }
    if (def.output?.render) {
      assertLosslessJson(def.output.render(args, value), `${label}.render`);
    }
    return value;
  }

  // 1. jev_providers (unconfigured backends must use null, never undefined)
  globalThis.fetch = buildSystemOneStub();
  const provDefault = await invokeAndVerify("jev_providers", {}, "jev_providers(default)");
  for (const row of provDefault.providers) {
    assert.ok(row.baseURL === null || typeof row.baseURL === "string");
    assert.ok(row.model === null || typeof row.model === "string");
  }
  await invokeAndVerify("jev_providers", { probe: true }, "jev_providers(probe)");

  // 2. jev_decision with normal usage AND with omitted usage (no NaN costUs)
  await invokeAndVerify(
    "jev_decision",
    { state: "Urgent outage in prod", questions: [{ name: "urgent", type: "noul", instructions: "Is urgent" }] },
    "jev_decision(normal)",
  );
  globalThis.fetch = buildSystemOneStub({ omitUsage: true });
  const decNoUsage = await invokeAndVerify(
    "jev_decision",
    { state: "Missing usage payload", questions: [{ name: "urgent", type: "noul", instructions: "Is urgent" }] },
    "jev_decision(no-usage)",
  );
  assert.equal(decNoUsage.estimatedCostUs, 0);
  assert.equal(decNoUsage.usage.input_tokens, 0);

  // 3. jev_choose & jev_batch (mixed success + failed row, so detail omission is checked)
  globalThis.fetch = buildSystemOneStub({ failOnStateSubstring: "FAIL_ME" });
  await invokeAndVerify("jev_choose", { options: ["Option alpha", "Option beta"] });
  const batchRes = await invokeAndVerify(
    "jev_batch",
    { items: ["Healthy ticket", "FAIL_ME broken ticket"], preset: "sentiment" },
    "jev_batch(mixed)",
  );
  assert.equal(batchRes.failed, 1);

  // 4. auto-triage via agent/pre-step
  const stepMessages = [{ role: "user", content: [{ type: "text", text: "Please classify these tickets by priority and spam risk" }] }];
  for (const fn of listeners.get("agent/pre-step") ?? []) {
    await fn(
      { step: 1, messages: stepMessages },
      async () => ({ kind: "accept", messages: stepMessages }),
    );
  }

  // Checkpoint overview while decision, choose, batch, triage are in recent slice(-8)
  const midOverview = await invokeAndVerify("jev_overview", {}, "jev_overview(mid)");
  const midKinds = new Set(midOverview.recent.map((r) => r.kind));
  assert.ok(midKinds.has("decision"));
  assert.ok(midKinds.has("choose"));
  assert.ok(midKinds.has("batch"));
  assert.ok(midKinds.has("triage"));

  // 5. auto-guard (hard deny + suspect judge call + post-execute loop advisory) + verify
  for (const fn of listeners.get("tools/pre-execute") ?? []) {
    await fn({ name: "bash", arguments: { command: "rm -rf /" } }, async () => ({}));
    await fn({ name: "bash", arguments: { command: "git reset --hard HEAD~1" } }, async () => ({}));
  }
  for (const fn of listeners.get("tools/post-execute") ?? []) {
    const big = "repeat ".repeat(50);
    await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({}));
    await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({}));
    await fn({ name: "bash" }, { isError: false, content: [{ type: "text", text: big }] }, async () => ({}));
  }
  await invokeAndVerify("jev_guard_status", {});
  await invokeAndVerify("jev_verify", {});

  const finalOverview = await invokeAndVerify("jev_overview", {}, "jev_overview(final)");
  const finalKinds = new Set(finalOverview.recent.map((r) => r.kind));
  assert.ok(finalKinds.has("guard"));
  assert.ok(finalKinds.has("judge"));
  assert.ok(finalKinds.has("verify"));
  assert.ok(finalOverview.guards.length >= 2);
  await invokeAndVerify("jev_usage", { window: "session" });
});

test("verifyAgainstLiveApi grades continuous float scores accurately with and without legend/probabilities", async (t) => {
  const origFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = origFetch;
  });

  globalThis.fetch = buildSystemOneStub({ scoreMode: "full" });
  const fullReport = await verifyAgainstLiveApi({
    apiKey: "local",
    baseURL: "http://127.0.0.1:8765/v1",
    model: "multilingual-cal",
    timeoutMs: 5000,
  });
  assertLosslessJson(fullReport, "verifyAgainstLiveApi(full)");
  assert.equal(fullReport.questionCount, 27);
  assert.equal(fullReport.correct, 27);
  assert.equal(fullReport.accuracy, 1);
  assert.equal(fullReport.mislabeled.length, 0);

  globalThis.fetch = buildSystemOneStub({ scoreMode: "no-legend-no-probs" });
  const fallbackReport = await verifyAgainstLiveApi({
    apiKey: "local",
    baseURL: "http://127.0.0.1:8765/v1",
    model: "multilingual-cal",
    timeoutMs: 5000,
  });
  assertLosslessJson(fallbackReport, "verifyAgainstLiveApi(fallback)");
  assert.equal(fallbackReport.questionCount, 27);
  assert.equal(fallbackReport.correct, 27);
  assert.equal(fallbackReport.accuracy, 1);
  assert.equal(fallbackReport.mislabeled.length, 0);
});

test("createUsageModule populates session window typeCounts and renders 按题型", () => {
  const tempDir = mkdtempSync(join(tmpdir(), "dsh-jev-usage-"));
  try {
    const mod = createUsageModule({ filePath: join(tempDir, "usage.json") });
    mod.configure({ persist: false });
    mod.record({
      kind: "decision",
      tool: "jev_decision",
      latencyMs: 120,
      inputTokens: 100,
      questions: [{ type: "noul" }, { type: "choice" }, { type: "score" }],
    });
    mod.record({
      kind: "triage",
      tool: "auto-triage",
      latencyMs: 80,
      inputTokens: 90,
      questions: [{ type: "noul" }, { type: "choice" }, { type: "choice" }],
    });
    mod.record({
      kind: "guard",
      tool: "auto-guard",
      action: "deny",
      detail: "blocked",
    });

    const snap = mod.snapshot();
    assertLosslessJson(snap, "usage.snapshot");
    assert.deepEqual(snap.windows.session.typeCounts, { noul: 2, choice: 3, score: 1 });
    const text = formatUsage(snap, "session");
    assert.match(text, /按题型：[^\n]*noul 2/);
    assert.match(text, /按题型：[^\n]*choice 3/);
    assert.match(text, /按题型：[^\n]*score 1/);
    assert.doesNotMatch(text, /按题型[：:]\s*暂无/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
