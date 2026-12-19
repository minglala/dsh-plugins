import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const bundlePath = join(here, "..", "client", "client.js");
const source = readFileSync(bundlePath, "utf8");

function makeReact() {
  const states = [];
  let cursor = 0;
  const react = {
    Fragment: "Fragment",
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState(initial) {
      const idx = cursor++;
      if (!(idx in states)) states[idx] = typeof initial === "function" ? initial() : initial;
      const setState = (updater) => {
        states[idx] = typeof updater === "function" ? updater(states[idx]) : updater;
      };
      return [states[idx], setState];
    },
    useEffect() {},
    useRef: (v) => ({ current: v }),
    useSyncExternalStore: (_sub, get) => get(),
    __reset() { cursor = 0; },
    __clear() { states.length = 0; cursor = 0; },
  };
  return react;
}

function loadBundle(react) {
  let exports;
  const sandbox = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exports = factory((id) => {
          if (id === "react") return react;
          throw new Error("unexpected require: " + id);
        });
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
    URL,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  new Function("__sandbox", "with (__sandbox) { " + source + "\n }")(sandbox);
  return exports;
}

function renderTree(react, node, depth = 0) {
  if (depth > 50 || node == null) return node;
  if (Array.isArray(node)) return node.map((n) => renderTree(react, n, depth + 1));
  if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") return node;
  if (typeof node.type === "function") {
    return renderTree(react, node.type({ ...(node.props || {}), children: node.children }), depth + 1);
  }
  return { ...node, children: (node.children || []).map((c) => renderTree(react, c, depth + 1)) };
}

function findNodes(tree, pred, out = []) {
  if (tree == null || typeof tree !== "object") return out;
  if (Array.isArray(tree)) {
    for (const item of tree) findNodes(item, pred, out);
    return out;
  }
  if (pred(tree)) out.push(tree);
  if (Array.isArray(tree.children)) {
    for (const child of tree.children) findNodes(child, pred, out);
  }
  return out;
}

function textOf(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf(node.children);
}

test("registers plugins.bundle.config keyed by dsh-jev-verify and renders expanded page view", () => {
  const react = makeReact();
  const plugin = loadBundle(react);
  const registered = [];
  const form = {
    getSnapshot: () => ({
      status: "ready",
      writable: true,
      revision: 7,
      value: {
        provider: "systemone",
        baseURL: "http://127.0.0.1:8765/v1",
        model: "multilingual-cal",
        dashboard: { enabled: false },
      },
      secrets: [{ path: ["providers", "systemone", "apiKey"], set: true }],
    }),
    subscribe: () => () => {},
    mutate: async () => true,
  };
  const ctx = {
    slots: {
      inject(name, cb) {
        const produced = cb();
        if (produced && typeof produced.next === "function") {
          for (let step = produced.next(); !step.done; step = produced.next()) {
            if (step.value) registered.push({ name, reg: step.value });
          }
        } else if (produced) {
          registered.push({ name, reg: produced });
        }
        return () => {};
      },
      register: (options, component) => ({ options, component }),
    },
    effect: (fn) => fn(),
    inject(names, cb) {
      if (names.includes("configForms")) cb({ configForms: { get: () => form } });
    },
    get: () => undefined,
    logger: { warn() {}, info() {} },
  };
  plugin.apply(ctx);
  const entry = registered.find((r) => r.name === "plugins.bundle.config");
  assert.ok(entry, "plugins.bundle.config registered");
  assert.equal(entry.reg.options.key, "dsh-jev-verify");
  assert.equal(entry.reg.component({ view: "summary" }), null);

  react.__clear();
  const tree = renderTree(react, entry.reg.component({ view: "page" }));
  const allText = textOf(tree);
  assert.ok(allText.includes("模型与端点"), "page view renders 模型与端点 without clicking header");
  assert.ok(allText.includes("Google Gemini Decision 2"), "renders Google preset button");
  assert.ok(allText.includes("本地端口 (8765)"), "renders local port preset button");
  assert.ok(allText.includes("POST http://127.0.0.1:8765/v1/systemone"), "renders live endpoint preview");
});

test("parseEndpointPort, applyEndpointPort, and previewEndpoint handle local ports and Google", () => {
  const react = makeReact();
  const { parseEndpointPort, applyEndpointPort, isValidBaseURL, isValidPort, previewEndpoint, isSecretSet } = loadBundle(react).__internal;

  assert.equal(parseEndpointPort("http://127.0.0.1:8765/v1"), "8765");
  assert.equal(parseEndpointPort("https://generativelanguage.googleapis.com/v1beta"), "");
  assert.equal(parseEndpointPort("not-a-url"), "");

  assert.equal(applyEndpointPort("http://127.0.0.1:8765/v1", "11434"), "http://127.0.0.1:11434/v1");
  assert.equal(applyEndpointPort("http://127.0.0.1:8765/v1", ""), "http://127.0.0.1/v1");
  assert.equal(applyEndpointPort("", "8765"), "http://127.0.0.1:8765/v1");
  assert.equal(applyEndpointPort("http://127.0.0.1:8765/v1", "99999"), "http://127.0.0.1:8765/v1");

  assert.equal(isValidBaseURL(""), true);
  assert.equal(isValidBaseURL("http://127.0.0.1:8765/v1"), true);
  assert.equal(isValidBaseURL("ftp://127.0.0.1:8765/v1"), false);
  assert.equal(isValidBaseURL("localhost:8765"), false);

  assert.equal(isValidPort(""), true);
  assert.equal(isValidPort("8765"), true);
  assert.equal(isValidPort("0"), false);
  assert.equal(isValidPort("65536"), false);
  assert.equal(isValidPort("abc"), false);

  assert.equal(previewEndpoint("systemone", "http://127.0.0.1:8765/v1", "", ""), "POST http://127.0.0.1:8765/v1/systemone");
  assert.equal(previewEndpoint("google-decisions", "", "", ""), "POST https://generativelanguage.googleapis.com/v1beta/decisions");
  assert.equal(previewEndpoint("google-decisions", "http://127.0.0.1:8787/v1beta", "/dec", ""), "POST http://127.0.0.1:8787/v1beta/dec");
  assert.equal(previewEndpoint("openai-chat", "http://127.0.0.1:1234/v1", "", ""), "POST http://127.0.0.1:1234/v1/chat/completions");

  assert.equal(
    isSecretSet({ secrets: [{ path: ["providers", "google-decisions", "apiKey"], set: true }] }, "providers.google-decisions.apiKey", {}, null),
    true,
  );
  assert.equal(
    isSecretSet({ secrets: [{ path: ["providers", "google-decisions", "apiKey"], set: false }] }, "providers.google-decisions.apiKey", {}, null),
    false,
  );
});

test("buildOps mirrors systemone only, isolates google-decisions, unsets cleared optional numbers/secrets", () => {
  const react = makeReact();
  const { buildOps, UNSET_SENTINEL } = loadBundle(react).__internal;

  const sysOps = buildOps({ "providers.systemone.baseURL": "http://127.0.0.1:11434/v1" });
  assert.deepEqual(sysOps, [
    { op: "set", path: ["providers", "systemone", "baseURL"], value: "http://127.0.0.1:11434/v1" },
    { op: "set", path: ["baseURL"], value: "http://127.0.0.1:11434/v1" },
  ]);

  const sysExplicitTop = buildOps({
    "providers.systemone.baseURL": "http://127.0.0.1:11434/v1",
    baseURL: "http://127.0.0.1:9999/v1",
  });
  assert.deepEqual(sysExplicitTop, [
    { op: "set", path: ["providers", "systemone", "baseURL"], value: "http://127.0.0.1:11434/v1" },
    { op: "set", path: ["baseURL"], value: "http://127.0.0.1:9999/v1" },
  ]);

  const googleOps = buildOps({
    provider: "google-decisions",
    "providers.google-decisions.baseURL": "https://generativelanguage.googleapis.com/v1beta",
    "providers.google-decisions.apiKey": "AIzaSyGOOGLETESTKEY1234567890",
  });
  assert.deepEqual(googleOps, [
    { op: "set", path: ["provider"], value: "google-decisions" },
    { op: "set", path: ["providers", "google-decisions", "baseURL"], value: "https://generativelanguage.googleapis.com/v1beta" },
    { op: "set", path: ["providers", "google-decisions", "apiKey"], value: "AIzaSyGOOGLETESTKEY1234567890" },
  ]);
  assert.ok(!googleOps.some((op) => op.path.length === 1 && (op.path[0] === "baseURL" || op.path[0] === "apiKey")));

  const secretAndOptOps = buildOps({
    "providers.google-decisions.apiKey": "",
    "providers.systemone.apiKey": UNSET_SENTINEL,
    "providers.google-decisions.timeoutMs": "",
    "providers.huggingface.concurrency": "5",
  });
  assert.deepEqual(secretAndOptOps, [
    { op: "unset", path: ["providers", "systemone", "apiKey"] },
    { op: "unset", path: ["apiKey"] },
    { op: "unset", path: ["providers", "google-decisions", "timeoutMs"] },
    { op: "set", path: ["providers", "huggingface", "concurrency"], value: 5 },
  ]);
});

test("JevCard save() passes snapshot revision and reports failure when mutate resolves false", async () => {
  const react = makeReact();
  const { JevCard } = loadBundle(react).__internal;
  const calls = [];
  const scope = {
    getSnapshot: () => ({
      status: "ready",
      writable: true,
      revision: 42,
      value: { provider: "systemone", baseURL: "http://127.0.0.1:8765/v1" },
    }),
    subscribe: () => () => {},
    mutate: async (ops, rev) => {
      calls.push({ ops, rev });
      return false;
    },
  };

  react.__clear();
  let tree = renderTree(react, react.createElement(JevCard, { scope, embedded: true }));
  const presetBtns = findNodes(tree, (n) => n.type === "button" && textOf(n) === "Google Gemini Decision 2");
  assert.equal(presetBtns.length, 1);
  presetBtns[0].props.onClick();

  react.__reset();
  tree = renderTree(react, react.createElement(JevCard, { scope, embedded: true }));
  const saveBtns = findNodes(tree, (n) => n.type === "button" && n.props.className === "djev-save");
  assert.equal(saveBtns.length, 1);
  assert.equal(saveBtns[0].props.disabled, false);
  saveBtns[0].props.onClick();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].rev, 42);
  assert.ok(calls[0].ops.some((op) => op.path.join(".") === "provider" && op.value === "google-decisions"));

  react.__reset();
  tree = renderTree(react, react.createElement(JevCard, { scope, embedded: true }));
  const text = textOf(tree);
  assert.ok(text.includes("保存被宿主拒绝"), "false return from mutate must show failure status");
  assert.ok(!text.includes("已保存，立即生效"), "must never falsely claim save succeeded");
});
