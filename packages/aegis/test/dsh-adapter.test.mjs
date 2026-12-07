import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BOOTSTRAP_MARKER,
  COMPACT_HOT_PATH_BODY,
  emptySkillCandidates,
  filterSkillCandidates,
  installBootstrap,
  normalizeFsPath,
  readAegisConfig,
  shouldSkipBootstrap,
  shouldSkipSkillList,
} from "../extensions/dsh/bootstrap.js";
import { apply, buildConfigSchema } from "../extensions/dsh/index.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const skillsRoot = path.join(pkgRoot, "skills");
const doctorScript = path.join(pkgRoot, "scripts", "aegis-doctor.py");

const baseConfig = {
  activationMode: "auto",
  tddMode: "off",
  sectionOrder: 950,
  excludeSessionPrefixes: ["msgw-", "mnemon-"],
  excludeWorkspaces: ["C:/work/im/qq", "C:/work/im/telegram"],
};

function createMockSchemastery() {
  const makeField = (kind, extra = {}) => ({
    kind,
    ...extra,
    default(val) {
      return { ...this, hasDefault: true, defaultValue: val };
    },
  });
  return {
    object(shape) {
      return (input = {}) => {
        const out = {};
        for (const [k, schema] of Object.entries(shape)) {
          if (input[k] !== undefined) out[k] = input[k];
          else if (schema.hasDefault) out[k] = structuredClone(schema.defaultValue);
          else out[k] = undefined;
        }
        return out;
      };
    },
    union: (vals) => makeField("union", { vals }),
    boolean: () => makeField("boolean"),
    number: () => makeField("number"),
    string: () => makeField("string"),
    array: (item) => makeField("array", { item }),
  };
}

function listAllSkillNames() {
  return fs
    .readdirSync(skillsRoot)
    .filter((d) => fs.existsSync(path.join(skillsRoot, d, "SKILL.md")));
}

function collectMarkdownFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results;
}

test("shouldSkipBootstrap allows coding sessions and filters subagent/IM scopes", () => {
  assert.equal(
    shouldSkipBootstrap(
      {
        session: {
          id: "session-1",
          header: { id: "session-1", cwd: "C:\\work\\repo-alpha" },
        },
      },
      baseConfig,
    ),
    false,
  );

  // Prefix boundary: /qq must not match /qq2
  assert.equal(
    shouldSkipBootstrap(
      {
        session: {
          id: "session-2",
          header: { id: "session-2", cwd: "C:\\work\\im\\qq2" },
        },
      },
      baseConfig,
    ),
    false,
  );

  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "s-sub", header: { origin: "subagent", cwd: "C:\\work\\repo" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "s-parent", header: { parentSession: "p-1", cwd: "C:\\work\\repo" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "s-depth", header: { delegationDepth: 1, cwd: "C:\\work\\repo" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "msgw-123", header: { cwd: "C:\\work\\repo" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "mnemon-run-1", header: { cwd: "C:\\work\\repo" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "session-qq", header: { cwd: "C:\\Work\\IM\\QQ" } } },
      baseConfig,
    ),
    true,
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "session-tg", header: { cwd: "C:\\work\\im\\telegram\\nested" } } },
      baseConfig,
    ),
    true,
  );
});

test("installBootstrap mounts compact vs full bootstrap while preserving Route: fast-path", () => {
  let registered = null;
  let contextCalls = 0;
  const mockCtx = {
    systemPrompt: {
      section(arg) {
        registered = arg;
        return () => {};
      },
      context() {
        contextCalls += 1;
        throw new Error("Must not use systemPrompt.context");
      },
    },
  };

  const dispose = installBootstrap(mockCtx, { skillsRoot, config: baseConfig });
  assert.equal(typeof dispose, "function");
  assert.equal(contextCalls, 0);
  assert.ok(registered);
  assert.equal(registered.name, "aegis-routing");
  assert.equal(registered.order, 950);
  assert.equal(registered.interpolate, false);

  const output = registered.text({
    agent: {
      session: {
        id: "session-coding",
        header: { cwd: "C:\\work\\repo-alpha" },
      },
    },
  });
  assert.ok(output.includes(`<${BOOTSTRAP_MARKER}>`));
  assert.ok(output.includes("Route: fast-path"));
  assert.ok(output.includes("Aegis Reason Note"));
  assert.ok(output.includes("todo_write"));
  assert.ok(output.includes("subagent"));
  assert.ok(output.includes("subagent_fork"));
  assert.ok(output.includes("create_goal"));
  assert.ok(output.includes("ask_user_question"));
  assert.ok(output.includes("scripts/aegis-workspace.py"));
  assert.ok(output.includes("using-aegis/references/dsh-tools.md"));
  assert.ok(!output.includes("<SUBAGENT-STOP>"));
  assert.ok(!output.includes("<EXPLICIT-MODE-GATE>"));
  assert.ok(
    output.length < 3600,
    `expected compact bootstrap < 3600 chars, got ${output.length}`,
  );
  assert.ok(COMPACT_HOT_PATH_BODY.includes("Route: fast-path"));

  // Full bootstrap opt-out (`compactBootstrap: false`)
  installBootstrap(mockCtx, {
    skillsRoot,
    config: { ...baseConfig, compactBootstrap: false },
  });
  const fullOutput = registered.text({
    agent: {
      session: {
        id: "session-coding",
        header: { cwd: "C:\\work\\repo-alpha" },
      },
    },
  });
  assert.ok(fullOutput.includes("## Outcome Anchor"));
  assert.ok(fullOutput.includes("Route: fast-path"));
  assert.ok(
    fullOutput.length > 5500,
    `expected full bootstrap > 5500 chars, got ${fullOutput.length}`,
  );

  assert.equal(
    registered.text({
      agent: {
        session: {
          id: "msgw-456",
          header: { cwd: "C:\\work\\im\\telegram" },
        },
      },
    }),
    "",
  );
  assert.equal(
    registered.text({
      agent: { session: { id: "session-coding", header: { cwd: "C:\\work\\repo-alpha" } } },
      signal: { aborted: true },
    }),
    "",
  );

  assert.equal(
    installBootstrap(mockCtx, {
      skillsRoot,
      config: { ...baseConfig, activationMode: "explicit" },
    }),
    null,
  );
});

test("filterSkillCandidates and emptySkillCandidates support array and envelope shapes", () => {
  const skillNames = listAllSkillNames();
  const candidates = skillNames.map((name) => ({ name }));
  const excluded = new Set(["update-aegis", "using-aegis"]);

  const arrResult = filterSkillCandidates(candidates, excluded);
  assert.equal(candidates.length, 23);
  assert.equal(arrResult.length, 21);
  assert.ok(!arrResult.some((c) => c.name === "using-aegis" || c.name === "update-aegis"));

  const objResult = filterSkillCandidates({ candidates, complete: false }, excluded);
  assert.equal(objResult.complete, false);
  assert.equal(objResult.candidates.length, 21);

  assert.deepEqual(emptySkillCandidates(candidates), []);
  assert.deepEqual(emptySkillCandidates({ candidates, complete: false }), {
    candidates: [],
    complete: false,
  });
});

test("shouldSkipSkillList fails open without context and excludes IM/subagent scopes", () => {
  assert.equal(shouldSkipSkillList(undefined, baseConfig), false);
  assert.equal(shouldSkipSkillList({}, baseConfig), false);
  assert.equal(shouldSkipSkillList({ cwd: "C:\\work\\repo-alpha" }, baseConfig), false);

  assert.equal(shouldSkipSkillList({ cwd: "C:\\work\\im\\qq" }, baseConfig), true);
  assert.equal(shouldSkipSkillList({ sessionId: "msgw-99" }, baseConfig), true);
  assert.equal(
    shouldSkipSkillList(
      { agent: { session: { id: "s1", header: { origin: "subagent" } } } },
      baseConfig,
    ),
    true,
  );
});

test("readAegisConfig respects overrides > env > config.toml > defaults", () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-cfg-test-"));
  const prevActivation = process.env.AEGIS_ACTIVATION_MODE;
  const prevTdd = process.env.AEGIS_TDD_MODE;
  try {
    delete process.env.AEGIS_ACTIVATION_MODE;
    delete process.env.AEGIS_TDD_MODE;

    const cfgDir = path.join(tempHome, ".config", "aegis");
    fs.mkdirSync(cfgDir, { recursive: true });
    fs.writeFileSync(
      path.join(cfgDir, "config.toml"),
      'activation_mode = "explicit"\ntdd_mode = "auto"\n',
      "utf8",
    );

    assert.deepEqual(readAegisConfig(tempHome), {
      activationMode: "explicit",
      tddMode: "auto",
    });

    process.env.AEGIS_ACTIVATION_MODE = "auto";
    process.env.AEGIS_TDD_MODE = "off";
    assert.deepEqual(readAegisConfig(tempHome), {
      activationMode: "auto",
      tddMode: "off",
    });

    assert.deepEqual(
      readAegisConfig(tempHome, { activationMode: "explicit", tddMode: "auto" }),
      { activationMode: "explicit", tddMode: "auto" },
    );
  } finally {
    if (prevActivation === undefined) delete process.env.AEGIS_ACTIVATION_MODE;
    else process.env.AEGIS_ACTIVATION_MODE = prevActivation;
    if (prevTdd === undefined) delete process.env.AEGIS_TDD_MODE;
    else process.env.AEGIS_TDD_MODE = prevTdd;
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});

test("normalizeFsPath collapses repeated separators so config typos cannot silently defeat exclusion", () => {
  const B = String.fromCharCode(92);
  const realCwd = `C:${B}Users${B}minglala${B}Documents${B}AiWorkSpace${B}QQ`;
  const canonical = "C:/Users/minglala/Documents/AiWorkSpace/QQ";

  // Every spelling of the same directory must normalize identically.
  const variants = [
    canonical,
    `${canonical}/`,
    `${canonical}//`,
    `C:/Users/minglala//Documents/AiWorkSpace/QQ`,
    `C:${B}${B}Users${B}${B}minglala${B}${B}Documents${B}${B}AiWorkSpace${B}${B}QQ`,
    realCwd,
  ];
  const normalized = variants.map((v) => normalizeFsPath(v));
  const expected = normalizeFsPath(canonical);
  for (let i = 0; i < variants.length; i++) {
    assert.equal(
      normalized[i],
      expected,
      `variant ${JSON.stringify(variants[i])} normalized to ${JSON.stringify(normalized[i])}, expected ${JSON.stringify(expected)}`,
    );
  }

  // Idempotence: normalizing an already-normalized path must be a no-op.
  assert.equal(normalizeFsPath(expected), expected);

  // The exclusion must still fire when the config carries a doubled-backslash path.
  const doubledCfg = `C:${B}${B}Users${B}${B}minglala${B}${B}Documents${B}${B}AiWorkSpace${B}${B}QQ`;
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "session-typo", header: { cwd: realCwd } } },
      { excludeWorkspaces: [doubledCfg] },
    ),
    true,
    "doubled-backslash config must still exclude the workspace",
  );
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "session-slash", header: { cwd: realCwd } } },
      { excludeWorkspaces: ["C:/Users/minglala//Documents/AiWorkSpace/QQ"] },
    ),
    true,
    "redundant-slash config must still exclude the workspace",
  );

  // Sibling directories must still not match after collapsing.
  assert.equal(
    shouldSkipBootstrap(
      { session: { id: "session-sibling", header: { cwd: `C:${B}Users${B}minglala${B}Documents${B}AiWorkSpace${B}QQ2` } } },
      { excludeWorkspaces: [canonical] },
    ),
    false,
    "sibling QQ2 must not be excluded by the QQ rule",
  );
});

test("index.js buildConfigSchema avoids shadowing config.toml/env and apply() filters excluded catalogs", async () => {
  const parseConfig = buildConfigSchema(createMockSchemastery());
  const omittedConfig = parseConfig({});
  assert.equal(omittedConfig.activationMode, undefined);
  assert.equal(omittedConfig.tddMode, undefined);

  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-idx-test-"));
  const prevActivation = process.env.AEGIS_ACTIVATION_MODE;
  const prevTdd = process.env.AEGIS_TDD_MODE;
  try {
    delete process.env.AEGIS_ACTIVATION_MODE;
    delete process.env.AEGIS_TDD_MODE;
    fs.mkdirSync(path.join(tempHome, ".config", "aegis"), { recursive: true });
    fs.writeFileSync(
      path.join(tempHome, ".config", "aegis", "config.toml"),
      'activation_mode = "explicit"\ntdd_mode = "auto"\n',
      "utf8",
    );

    const allCandidates = listAllSkillNames().map((name) => ({ name }));
    let useEnvelope = false;
    let disposed = false;

    class MockProvider {
      constructor() {
        this.name = "aegis-method-pack";
      }
      async list() {
        return useEnvelope ? { candidates: allCandidates, complete: false } : allCandidates;
      }
      get(candidate) {
        return { name: typeof candidate === "string" ? candidate : candidate.name, loaded: true };
      }
      async dispose() {
        disposed = true;
      }
    }

    const createHarness = () => {
      let registeredProvider = null;
      let sectionCalls = 0;
      let registeredSection = null;
      const cleanups = [];
      const ctx = {
        skills: {
          registerProvider(factory) {
            registeredProvider = factory({});
          },
        },
        systemPrompt: {
          section(arg) {
            sectionCalls += 1;
            registeredSection = arg;
            return () => {};
          },
        },
        effect(gen) {
          const it = gen();
          const step = it.next();
          if (typeof step.value === "function") cleanups.push(step.value);
        },
      };
      return {
        ctx,
        getProvider: () => registeredProvider,
        getSectionCalls: () => sectionCalls,
        getSection: () => registeredSection,
        runCleanups: async () => {
          for (const fn of cleanups) await fn();
        },
      };
    };

    // 1. Omitted activationMode/tddMode in Cordis schema respects config.toml ("explicit")
    const h1 = createHarness();
    apply(h1.ctx, omittedConfig, { homeDir: tempHome, ProviderClass: MockProvider });
    assert.equal(h1.getSectionCalls(), 0);
    const listInExplicit = await h1.getProvider().list({});
    assert.equal(listInExplicit.length, 22);
    assert.ok(listInExplicit.some((c) => c.name === "using-aegis"));
    await h1.runCleanups();
    assert.equal(disposed, true);

    // 2. Env vars override config.toml when schema keys are omitted
    process.env.AEGIS_ACTIVATION_MODE = "auto";
    process.env.AEGIS_TDD_MODE = "off";
    const h2 = createHarness();
    const autoWithExclusions = parseConfig({ excludeWorkspaces: ["C:/work/im/qq"] });
    apply(h2.ctx, autoWithExclusions, { homeDir: tempHome, ProviderClass: MockProvider });
    assert.equal(h2.getSectionCalls(), 1);
    assert.ok(
      h2.getSection().text({ agent: { session: { id: "s1", header: { cwd: "C:/work/repo" } } } }).includes("Aegis TDD mode: off."),
    );

    // Fail-open when host provides no context; filtered when excluded scope matches
    assert.equal((await h2.getProvider().list(undefined)).length, 21);
    assert.equal((await h2.getProvider().list({})).length, 21);
    assert.equal((await h2.getProvider().list({ cwd: "C:/work/repo" })).length, 21);
    assert.deepEqual(await h2.getProvider().list({ cwd: "C:\\work\\im\\qq" }), []);
    assert.deepEqual(await h2.getProvider().list({ sessionId: "msgw-123" }), []);
    assert.deepEqual(
      await h2.getProvider().list({ agent: { session: { id: "s-sub", header: { origin: "subagent" } } } }),
      [],
    );

    useEnvelope = true;
    assert.deepEqual(await h2.getProvider().list({ cwd: "C:/work/im/qq" }), {
      candidates: [],
      complete: false,
    });
    assert.deepEqual(h2.getProvider().get("brainstorming", {}), {
      name: "brainstorming",
      loaded: true,
    });

    // 3. Explicit Cordis overrides beat env vars
    const h3 = createHarness();
    apply(h3.ctx, parseConfig({ activationMode: "explicit", tddMode: "auto" }), {
      homeDir: tempHome,
      ProviderClass: MockProvider,
    });
    assert.equal(h3.getSectionCalls(), 0);
  } finally {
    if (prevActivation === undefined) delete process.env.AEGIS_ACTIVATION_MODE;
    else process.env.AEGIS_ACTIVATION_MODE = prevActivation;
    if (prevTdd === undefined) delete process.env.AEGIS_TDD_MODE;
    else process.env.AEGIS_TDD_MODE = prevTdd;
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});

test("skills markdown files contain no dangling docs or non-DSH host references", () => {
  const mdFiles = collectMarkdownFiles(skillsRoot);
  assert.ok(mdFiles.length >= 40);

  const forbiddenRe =
    /docs\/current\/AEGIS_|docs\/adr\/ADR-|docs\/README\.|aegis-update\.py|copilot-tools\.md|codex-tools\.md|antigravity-tools\.md|kimi-code/;
  const refRe = /(using-aegis\/)?references\/([a-z0-9_.-]+\.md)/g;

  for (const file of mdFiles) {
    const rel = path.relative(skillsRoot, file);
    const content = fs.readFileSync(file, "utf8");
    const forbiddenMatch = content.match(forbiddenRe);
    assert.equal(
      forbiddenMatch,
      null,
      `Found dangling or non-DSH reference ${forbiddenMatch?.[0]} in ${rel}`,
    );

    for (const match of content.matchAll(refRe)) {
      const hasUsingAegisPrefix = Boolean(match[1]);
      const refFile = match[2];
      const target = hasUsingAegisPrefix
        ? path.join(skillsRoot, "using-aegis", "references", refFile)
        : fs.existsSync(path.join(path.dirname(file), "references", refFile))
          ? path.join(path.dirname(file), "references", refFile)
          : path.join(skillsRoot, "using-aegis", "references", refFile);
      assert.ok(
        fs.existsSync(target),
        `Broken reference "${match[0]}" in ${rel} -> missing ${target}`,
      );
    }
  }
});

test("aegis-doctor.py passes default check and --host-profile dsh", () => {
  const pythonBin = process.env.PYTHON || "python";
  const baseRun = spawnSync(pythonBin, [doctorScript, "--json"], {
    encoding: "utf8",
  });
  assert.equal(baseRun.status, 0, baseRun.stderr || baseRun.stdout);
  const baseJson = JSON.parse(baseRun.stdout);
  assert.equal(baseJson.ok, true);
  assert.ok(fs.existsSync(baseJson.triggerHealth.baseline));

  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-dsh-profile-"));
  try {
    fs.writeFileSync(
      path.join(tempProfile, "package.json"),
      JSON.stringify({
        name: "dsh-desktop-test",
        dsh: { profile: { bundles: ["aegis"] } },
        dependencies: { aegis: "2.17.0-dsh.3" },
      }),
      "utf8",
    );
    fs.writeFileSync(
      path.join(tempProfile, "cordis.patch.yml"),
      "- id: aegis-method-pack\n  config:\n    compactBootstrap: true\n",
      "utf8",
    );

    const dshRun = spawnSync(
      pythonBin,
      [doctorScript, "--json", "--host-profile", "dsh", "--dsh-profile-dir", tempProfile],
      { encoding: "utf8" },
    );
    assert.equal(dshRun.status, 0, dshRun.stderr || dshRun.stdout);
    const dshJson = JSON.parse(dshRun.stdout);
    assert.equal(dshJson.ok, true);
    assert.equal(dshJson.hostProfile, "dsh");
    assert.equal(dshJson.dshProfile.registeredInBundles, true);
    assert.equal(dshJson.dshProfile.cordisPatchConfigured, true);
  } finally {
    fs.rmSync(tempProfile, { recursive: true, force: true });
  }
});
