/**
 * Offline smoke test for the sidebar dashboard entry.
 *
 * Loads the browser bundle with a minimal DOM/React/ctx stub and asserts that
 * the entry follows live config: registered when
 * `dashboard.enabled && dashboard.sidebar`, torn down when either flips off,
 * and never throwing when configForms is absent.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createDashboardModule } from "../lib/dashboard.js";

const here = dirname(fileURLToPath(import.meta.url));
const bundlePath = join(here, "..", "client", "client.js");
const source = readFileSync(bundlePath, "utf8");

/** Minimal React stub: only the hooks the bundle reads at module scope. */
const react = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: (initial) => {
    // Tests preset the panel's data hook; every other hook keeps its default.
    if (react.__stateOverride && initial && initial.status === "loading") {
      return [react.__stateOverride, () => {}];
    }
    return [typeof initial === "function" ? initial() : initial, () => {}];
  },
  useEffect: () => {},
  useRef: (v) => ({ current: v }),
  useSyncExternalStore: (_sub, get) => get(),
  Fragment: "Fragment",
};

function loadBundle() {
  let exports;
  const sandbox = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        const requireFn = (id) => {
          if (id === "react") return react;
          throw new Error("unexpected require: " + id);
        };
        exports = factory(requireFn);
      },
    },
    document: {
      documentElement: { setAttribute() {}, getAttribute() { return null; } },
      baseURI: "http://127.0.0.1:4576/",
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} }),
      querySelector: () => null,
      head: { appendChild() {} },
      body: { appendChild() {} },
    },
    location: { origin: "http://127.0.0.1:4576", href: "http://127.0.0.1:4576/" },
    navigator: { userAgent: "node", language: "zh-CN" },
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    setInterval: () => 0,
    clearInterval: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    console,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;

  const fn = new Function(
    "__sandbox",
    "with (__sandbox) { " + source + "\n }",
  );
  fn(sandbox);
  return exports;
}

/** Records slot registrations and lets the test flip config. */
function makeCtx() {
  const registered = [];
  const disposers = [];
  let listener = null;
  const value = { dashboard: { enabled: true, basePath: "/jev", sidebar: true } };

  const slots = {
    inject(name, cb) {
      // The host accepts a plain function or a generator that yields
      // registrations; both forms appear in real plugins.
      const produced = cb();
      const results = [];
      if (produced && typeof produced.next === "function") {
        for (let step = produced.next(); !step.done; step = produced.next()) results.push(step.value);
      } else if (Array.isArray(produced)) {
        results.push(...produced);
      } else {
        results.push(produced);
      }
      for (const reg of results) {
        if (reg) registered.push({ name, reg });
      }
      const dispose = () => {
        for (let i = registered.length - 1; i >= 0; i--) {
          if (registered[i].name === name) registered.splice(i, 1);
        }
      };
      disposers.push(dispose);
      return dispose;
    },
    register(options, component) {
      return { options, component };
    },
  };

  const form = {
    getSnapshot: () => ({ status: "ready", writable: true, revision: "r1", value }),
    subscribe: (fn) => {
      listener = fn;
      return () => { listener = null; };
    },
  };

  const ctx = {
    slots,
    effect: (fn) => { const d = fn(); if (typeof d === "function") disposers.push(d); },
    inject(names, cb) {
      if (names.includes("configForms")) cb({ configForms: { get: () => form } });
    },
    get: () => undefined,
    logger: { warn() {}, info() {} },
  };

  return {
    ctx,
    registered,
    value,
    flip(patch) {
      Object.assign(value.dashboard, patch);
      if (listener) listener();
    },
  };
}

/** Expand a stub element tree by invoking function components, React-style. */
function render(node, depth = 0) {
  if (depth > 50 || node == null) return node;
  if (Array.isArray(node)) return node.map((n) => render(n, depth + 1));
  if (typeof node === "string" || typeof node === "number") return node;
  if (typeof node.type === "function") {
    return render(node.type({ ...(node.props || {}), children: node.children }), depth + 1);
  }
  return { ...node, children: (node.children || []).map((c) => render(c, depth + 1)) };
}

const plugin = loadBundle();
assert.ok(plugin && typeof plugin.apply === "function", "bundle exports apply");

// 1. dashboard.enabled + sidebar default -> entry and panel both registered.
{
  const { ctx, registered } = makeCtx();
  plugin.apply(ctx);
  const names = registered.map((r) => r.name);
  assert.ok(names.includes("sidebar.panellist"), "sidebar entry registered: " + names.join(","));
  assert.ok(names.includes("main"), "main panel registered: " + names.join(","));
  const entry = registered.find((r) => r.name === "sidebar.panellist").reg;
  const panel = registered.find((r) => r.name === "main").reg;
  assert.equal(entry.options.id, "jev-dashboard");
  assert.equal(panel.options.key, "jev-dashboard", "panel key matches entry id");
  console.log("ok: entry + panel registered when enabled && sidebar");
}

// 2. Flipping sidebar off removes both surfaces.
{
  const { ctx, registered, flip } = makeCtx();
  plugin.apply(ctx);
  assert.equal(registered.filter((r) => r.name === "sidebar.panellist").length, 1);
  flip({ sidebar: false });
  assert.equal(registered.filter((r) => r.name === "sidebar.panellist").length, 0, "entry removed");
  assert.equal(registered.filter((r) => r.name === "main").length, 0, "panel removed");
  flip({ sidebar: true });
  assert.equal(registered.filter((r) => r.name === "sidebar.panellist").length, 1, "entry restored");
  console.log("ok: sidebar toggle removes and restores the entry");
}

// 3. dashboard.enabled false keeps everything off even with sidebar true.
{
  const { ctx, registered, flip } = makeCtx();
  plugin.apply(ctx);
  flip({ enabled: false });
  assert.equal(registered.filter((r) => r.name === "sidebar.panellist").length, 0);
  console.log("ok: dashboard.enabled=false hides the entry");
}

// 4. Host without configForms keeps the other surfaces and does not throw.
{
  const { ctx, registered } = makeCtx();
  ctx.inject = () => { throw new Error("no conditional injection"); };
  plugin.apply(ctx);
  const names = registered.map((r) => r.name);
  assert.ok(names.includes("tool.call.toolview"), "tool view survives");
  assert.ok(!names.includes("sidebar.panellist"), "no dashboard without config");
  console.log("ok: missing configForms degrades without breaking other surfaces");
}

// 5. The panel renders a same-origin iframe pointing at /jev/ directly.
{
  const { ctx, registered } = makeCtx();
  plugin.apply(ctx);
  const panel = registered.find((r) => r.name === "main").reg;
  const tree = render(panel.component({}));

  assert.equal(tree.type, "div");
  assert.equal(tree.props.className, "djev-panel");
  const frame = tree.children[0];
  assert.equal(frame.type, "iframe");
  assert.equal(frame.props.className, "djev-frame");
  assert.equal(frame.props.src, "/jev/", "trailing slash required so ./api resolves to /jev/api");
  assert.equal(frame.props.title, "Jev Dashboard");
  console.log("ok: panel renders same-origin iframe to /jev/");
}

// 6. basePath normalization preserves root-relative trailing-slash URL across host ports.
{
  for (const [raw, expected] of [["jev", "/jev/"], ["/custom/jev/", "/custom/jev/"]]) {
    const { ctx, registered } = makeCtx();
    ctx.inject = (names, cb) => cb({ configForms: { get: () => ({
      getSnapshot: () => ({ status: "ready", writable: true, revision: "r", value: { dashboard: { enabled: true, sidebar: true, basePath: raw } } }),
      subscribe: () => () => {},
    }) } });
    plugin.apply(ctx);
    const panel = registered.find((r) => r.name === "main").reg;
    const wrapper = panel.component({});
    const url = wrapper && wrapper.props && wrapper.props.url;
    assert.equal(url, expected, "expected " + expected + " for basePath=" + raw + ", got " + url);
  }
  console.log("ok: basePath normalizes to root-relative trailing-slash URL");
}

// 7. Server-side summary() includes inputTokens fallback cost for triage entries without costUs.
{
  const mod = createDashboardModule({ requestSystemOne: async () => ({}), inputPriceUsdPerMTok: 0.042 });
  const s = mod.summary([
    { kind: "triage", tool: "auto-triage", ts: "2026-12-08T11:28:10.000Z", latencyMs: 600, inputTokens: 1000, questions: [{ type: "noul" }] },
    { kind: "choose", tool: "jev_choose", ts: "2026-12-08T11:28:20.000Z", latencyMs: 800, inputTokens: 2000, costUs: 0.0001 },
  ]);
  assert.equal(s.calls, 2);
  assert.ok(Math.abs(s.totalCostUs - (0.000042 + 0.0001)) < 1e-12, "expected fallback cost + explicit cost, got " + s.totalCostUs);
  console.log("ok: summary() includes triage inputTokens fallback cost");
}

console.log("\nall dashboard-entry smoke assertions passed");
