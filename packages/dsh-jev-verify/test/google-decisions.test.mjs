import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const fallbackSchemastery = join(
  homedir(),
  ".dsh",
  "profiles",
  "desktop",
  "node_modules",
  "@deepseek-ai",
  "schemastery",
  "lib",
  "index.mjs",
);

const stubSchemasteryUrl =
  "data:text/javascript," +
  encodeURIComponent(`
    function node(type, extra = {}) {
      const s = { type, meta: {}, ...extra };
      s.default = (v) => { s.meta.default = v; return s; };
      s.description = (d) => { s.meta.description = d; return s; };
      s.role = (r) => { s.meta.role = r; return s; };
      s.step = (n) => { s.meta.step = n; return s; };
      s.min = (n) => { s.meta.min = n; return s; };
      s.max = (n) => { s.meta.max = n; return s; };
      s.volatile = () => { s.meta.volatile = true; return s; };
      return s;
    }
    const z = {
      object: (dict) => node("object", { dict }),
      string: () => node("string"),
      boolean: () => node("boolean"),
      number: () => node("number"),
      array: (inner) => node("array", { inner }),
    };
    export default z;
  `);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-tools") {
      return {
        url: "data:text/javascript,export const defineTool = (def) => def;",
        shortCircuit: true,
      };
    }
    if (specifier === "@deepseek-ai/schemastery") {
      try {
        return nextResolve(specifier, context);
      } catch {
        return {
          url: existsSync(fallbackSchemastery) ? pathToFileURL(fallbackSchemastery).href : stubSchemasteryUrl,
          shortCircuit: true,
        };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { createProviderModule, PROVIDER_IDS, PROVIDER_PRESETS } = await import("../lib/providers.js");
const { redactText } = await import("../lib/redact.js");
const { apply, Config } = await import("../lib/index.js");

function moduleFor(fetchImpl) {
  const old = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  const mod = createProviderModule({ defaultTimeoutMs: 1000, userAgent: "test" });
  return { mod, restore: () => { globalThis.fetch = old; } };
}

function mountPlugin(t, configOverrides = {}, fetchImpl) {
  const tempHome = mkdtempSync(join(tmpdir(), "dsh-jev-gdec-"));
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
  const routes = new Map();
  const config = {
    enabled: true,
    provider: "systemone",
    baseURL: "https://api.typesafe.ai/v1",
    model: "jev-latest",
    apiKey: "top-systemone-key",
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
        fn({
          webServer: {
            register(route) { routes.set(route.path, route.handler); },
          },
        });
      }
    },
    get() { return undefined; },
    on() {},
    logger: { warn() {}, info() {} },
  };
  apply(ctx, config);
  return { tools, routes, config };
}

async function callRoute(handler) {
  let status = 0;
  let body = "";
  const response = {
    writeHead(code) { status = code; },
    end(chunk) { body = String(chunk ?? ""); },
  };
  await handler({}, response);
  return { status, json: JSON.parse(body) };
}

test("google-decisions sends x-goog-api-key, native types, preserves bounds/score, maps usage", async () => {
  assert.ok(PROVIDER_IDS.includes("google-decisions"));
  assert.equal(PROVIDER_PRESETS["google-decisions"].provider, "google-decisions");
  assert.equal(PROVIDER_PRESETS["google-decisions"].baseURL, "https://generativelanguage.googleapis.com/v1beta");
  assert.equal(PROVIDER_PRESETS["google-decisions"].model, "gemini-decision-2");
  assert.equal(PROVIDER_PRESETS["google-decisions"].apiKeyEnv, "GEMINI_API_KEY");

  const captured = [];
  const { mod, restore } = moduleFor(async (url, init) => {
    captured.push({ url, headers: init.headers, payload: JSON.parse(init.body) });
    return new Response(JSON.stringify({
      answers: {
        is_damaged: { type: "noul", noul: 0.004, confidence: 0.996 },
        is_certain: { type: "noul", noul: 0.997, confidence: 0.997 },
        department: {
          type: "choice",
          choice: "billing",
          probabilities: { billing: 0.99, other: 0.01 },
          confidence: 0.99,
        },
        severity: {
          type: "score",
          score: 1.12,
          legend: { "0": "low", "1": "mid", "2": "high" },
          probabilities: { "0": 0.03, "1": 0.83, "2": 0.14 },
          confidence: 0.73,
        },
      },
      usage: {
        total_input_tokens: 123,
        input_tokens_by_modality: [{ modality: "text", tokens: 123 }],
        total_output_tokens: 0,
        total_tokens: 123,
      },
    }), { status: 200 });
  });
  try {
    const out = await mod.decide({
      options: {
        provider: "google-decisions",
        baseURL: "https://api.typesafe.ai/v1",
        model: "jev-latest",
        apiKey: "TYPESAFE_KEY",
        providerSettings: {
          "google-decisions": {
            apiKey: "AIzaSyTESTGOOGLEKEY1234567890",
          },
        },
      },
      body: {
        state: "Damaged mug order",
        model: "jev-latest",
        questions: {
          is_damaged: { type: "noul", instructions: "Damaged?" },
          is_certain: { type: "noul", instructions: "Certain?" },
          department: { type: "choice", instructions: "Dept?", criteria: { billing: "Billing", other: "Other" } },
          severity: { type: "score", instructions: "Severity?", criteria: ["low", "mid", "high"] },
        },
      },
    });
    assert.equal(captured.length, 1);
    assert.equal(captured[0].url, "https://generativelanguage.googleapis.com/v1beta/decisions");
    assert.equal(captured[0].headers["x-goog-api-key"], "AIzaSyTESTGOOGLEKEY1234567890");
    assert.equal(captured[0].headers.authorization, undefined);
    assert.equal(captured[0].payload.model, "gemini-decision-2");
    assert.equal(captured[0].payload.input, "Damaged mug order");
    assert.equal(captured[0].payload.questions.is_damaged.type, "noul");
    assert.equal(out.provider, "google-decisions");
    assert.equal(out.confidenceKind, "calibrated");
    assert.equal(out.endpoint, "https://generativelanguage.googleapis.com/v1beta/decisions");
    assert.equal(out.body.model, "gemini-decision-2");
    assert.equal(out.body.answers.is_damaged.noul, 0.004);
    assert.equal(out.body.answers.is_certain.noul, 0.997);
    assert.equal(out.body.answers.department.choice, "billing");
    assert.equal(out.body.answers.severity.score, 1.12);
    assert.deepEqual(out.body.usage, { input_tokens: 123, output_tokens: 0 });
  } finally {
    restore();
  }
});

test("google-decisions supports custom baseURL/path and explicit model override without leaking jev-latest", async (t) => {
  const seen = [];
  const { tools } = mountPlugin(
    t,
    {
      provider: "google-decisions",
      model: "jev-latest",
      providers: {
        "google-decisions": {
          baseURL: "http://127.0.0.1:8787/v1beta/",
          path: "custom-decisions",
          apiKey: "AIzaSyPROXYKEY123456789012345",
        },
      },
    },
    async (url, init) => {
      seen.push({ url, payload: JSON.parse(init.body), key: init.headers["x-goog-api-key"] });
      return new Response(JSON.stringify({
        answers: { ok: { type: "noul", noul: 0.75, confidence: 0.75 } },
        usage: { total_input_tokens: 10, total_output_tokens: 0 },
      }), { status: 200 });
    },
  );
  const signal = new AbortController().signal;
  await tools.get("jev_decision").execute(
    { state: "check default model", questions: [{ name: "ok", type: "noul", instructions: "ok?" }] },
    { signal },
  );
  await tools.get("jev_decision").execute(
    { state: "check override", model: "gemini-decision-1", questions: [{ name: "ok", type: "noul", instructions: "ok?" }] },
    { signal },
  );
  assert.equal(seen[0].url, "http://127.0.0.1:8787/v1beta/custom-decisions");
  assert.equal(seen[0].payload.model, "gemini-decision-2");
  assert.equal(seen[1].payload.model, "gemini-decision-1");
  assert.equal(seen[0].key, "AIzaSyPROXYKEY123456789012345");
});

test("google-decisions handles HTTP 400 safety block as non-retryable and cascades on HTTP 503 without leaking key", async () => {
  const secret = "AIzaSySECRETGOOGLEKEY9876543210";
  assert.equal(redactText("key=" + secret), "key=[REDACTED]");
  assert.equal(redactText("leaked " + secret + " here"), "leaked [REDACTED] here");

  {
    let calls = 0;
    const { mod, restore } = moduleFor(async () => {
      calls += 1;
      return new Response(JSON.stringify({
        error: { code: "safety", message: "Request blocked due to safety violations. " + secret },
      }), { status: 400 });
    });
    try {
      await assert.rejects(
        mod.decide({
          options: {
            provider: "google-decisions",
            cascade: ["openai-chat"],
            providerSettings: {
              "google-decisions": { apiKey: secret },
              "openai-chat": { baseURL: "https://fallback.invalid/v1", apiKey: "FALLBACK_KEY" },
            },
          },
          body: { state: "blocked", model: "gemini-decision-2", questions: { ok: { type: "noul", instructions: "ok?" } } },
        }),
        (err) => err.providerStatus === 400 && err.retryable === false && !err.message.includes(secret),
      );
      assert.equal(calls, 1);
    } finally {
      restore();
    }
  }

  {
    const seen = [];
    const { mod, restore } = moduleFor(async (url, init) => {
      seen.push({ url, googKey: init.headers["x-goog-api-key"], auth: init.headers.authorization });
      if (seen.length === 1) return new Response("{}", { status: 503 });
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ answers: { ok: { type: "noul", noul: 0.9 } } }) } }],
      }), { status: 200 });
    });
    try {
      const res = await mod.decide({
        options: {
          provider: "google-decisions",
          cascade: ["openai-chat"],
          providerSettings: {
            "google-decisions": { apiKey: secret },
            "openai-chat": { baseURL: "https://fallback.invalid/v1", apiKey: "FALLBACK_KEY" },
          },
        },
        body: { state: "retry", model: "gemini-decision-2", questions: { ok: { type: "noul", instructions: "ok?" } } },
      });
      assert.equal(res.provider, "openai-chat");
      assert.deepEqual(res.fallbackFrom, ["google-decisions"]);
      assert.equal(seen[0].googKey, secret);
      assert.equal(seen[1].googKey, undefined);
      assert.equal(seen[1].auth, "Bearer FALLBACK_KEY");
    } finally {
      restore();
    }
  }
});

test("jev_overview and /jev/api accurately report active provider, model, endpoint, and keyConfigured", async (t) => {
  const g = mountPlugin(t, {
    provider: "google-decisions",
    providers: {
      "google-decisions": {
        baseURL: "http://127.0.0.1:8787/v1beta",
        apiKey: "AIzaSyGOOGLELOCALKEY1234567890",
      },
    },
  });
  const overviewG = await g.tools.get("jev_overview").execute();
  assert.equal(overviewG.status.provider, "google-decisions");
  assert.equal(overviewG.status.model, "gemini-decision-2");
  assert.equal(overviewG.status.endpoint, "http://127.0.0.1:8787/v1beta/decisions");
  assert.equal(overviewG.status.keyConfigured, true);

  const apiG = await callRoute(g.routes.get("/jev/api"));
  assert.equal(apiG.status, 200);
  assert.equal(apiG.json.status.provider, "google-decisions");
  assert.equal(apiG.json.status.model, "gemini-decision-2");
  assert.equal(apiG.json.status.endpoint, "http://127.0.0.1:8787/v1beta/decisions");
  assert.equal(apiG.json.status.keyConfigured, true);

  const s = mountPlugin(t, {
    provider: "systemone",
    baseURL: "http://127.0.0.1:8765/v1",
    model: "multilingual-cal",
    providers: {
      systemone: {
        baseURL: "http://127.0.0.1:11434/v1",
        model: "local-decider",
      },
    },
  });
  const overviewS = await s.tools.get("jev_overview").execute();
  assert.equal(overviewS.status.provider, "systemone");
  assert.equal(overviewS.status.model, "local-decider");
  assert.equal(overviewS.status.endpoint, "http://127.0.0.1:11434/v1/systemone");
  assert.equal(overviewS.status.keyConfigured, true);

  const apiS = await callRoute(s.routes.get("/jev/api"));
  assert.equal(apiS.json.status.provider, "systemone");
  assert.equal(apiS.json.status.endpoint, "http://127.0.0.1:11434/v1/systemone");
});

test("Config schema marks cascade, google-decisions fields, timeouts, autoGuard, and dashboard.basePath volatile", () => {
  assert.ok(Config && Config.dict, "Config schema is present");
  assert.equal(Config.dict.cascade.meta.volatile, true);
  assert.equal(Config.dict.dashboard.dict.basePath.meta.volatile, true);
  const g = Config.dict.providers.dict["google-decisions"].dict;
  for (const field of ["baseURL", "apiKey", "apiKeyEnv", "model", "path", "timeoutMs"]) {
    assert.equal(g[field].meta.volatile, true, `google-decisions.${field} should be volatile`);
  }
  assert.equal(Config.dict.providers.dict.systemone.dict.timeoutMs.meta.volatile, true);
  assert.equal(Config.dict.providers.dict["openai-chat"].dict.timeoutMs.meta.volatile, true);
  assert.equal(Config.dict.providers.dict["openai-decisions"].dict.timeoutMs.meta.volatile, true);
  assert.equal(Config.dict.providers.dict.huggingface.dict.concurrency.meta.volatile, true);
  assert.equal(Config.dict.providers.dict.huggingface.dict.timeoutMs.meta.volatile, true);
  for (const field of ["safetyCheck", "loopCheck", "tools", "determinismFirst", "maxJevCallsPerSession", "loopConsecutive", "loopCooldownMs", "loopMinChars"]) {
    assert.equal(Config.dict.autoGuard.dict[field].meta.volatile, true, `autoGuard.${field} should be volatile`);
  }
});
