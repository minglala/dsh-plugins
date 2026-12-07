import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BOOTSTRAP_MARKER,
  filterSkillCandidates,
  installBootstrap,
  normalizeFsPath,
  readAegisConfig,
  shouldSkipBootstrap,
} from "../extensions/dsh/bootstrap.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const skillsRoot = path.join(pkgRoot, "skills");

const baseConfig = {
  activationMode: "auto",
  tddMode: "off",
  sectionOrder: 950,
  excludeSessionPrefixes: ["msgw-", "mnemon-"],
  excludeWorkspaces: ["C:/work/im/qq", "C:/work/im/telegram"],
};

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

test("installBootstrap mounts via systemPrompt.section and maps DSH tools", () => {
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
  assert.ok(output.includes("todo_write"));
  assert.ok(output.includes("subagent"));
  assert.ok(output.includes("ask_user_question"));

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

test("filterSkillCandidates supports array and {candidates, complete} results", () => {
  const skillNames = fs
    .readdirSync(skillsRoot)
    .filter((d) => fs.existsSync(path.join(skillsRoot, d, "SKILL.md")));
  const candidates = skillNames.map((name) => ({ name }));
  const excluded = new Set(["update-aegis", "using-aegis"]);

  const arrResult = filterSkillCandidates(candidates, excluded);
  assert.equal(candidates.length, 23);
  assert.equal(arrResult.length, 21);
  assert.ok(!arrResult.some((c) => c.name === "using-aegis" || c.name === "update-aegis"));

  const objResult = filterSkillCandidates({ candidates, complete: false }, excluded);
  assert.equal(objResult.complete, false);
  assert.equal(objResult.candidates.length, 21);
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
