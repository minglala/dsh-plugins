/**
 * DeepSeek Harness bundle adapter for Aegis Method Pack (DSH-tuned fork).
 *
 * - Contributes `using-aegis` routing via `systemPrompt.section` (KV-cached system prompt)
 * - Filters out subagent/non-coding sessions and configurable excluded skills
 * - Completes DSH tool mappings and exposes Cordis schema config
 */

import { fileURLToPath } from "node:url";
import {
  emptySkillCandidates,
  filterSkillCandidates,
  installBootstrap,
  readAegisConfig,
  shouldSkipSkillList,
} from "./bootstrap.js";

// Host modules live inside DSH's bundle; resolve dynamically so standalone
// Node tests can import this entrypoint without `app.asar`.
let schemasteryDefault = null;
try {
  schemasteryDefault = (await import("@deepseek-ai/schemastery")).default;
} catch {
  schemasteryDefault = null;
}

let HostFileSystemSkillProvider = null;
try {
  ({ FileSystemSkillProvider: HostFileSystemSkillProvider } = await import(
    "@deepseek-ai/dsh-skill-filesystem"
  ));
} catch {
  HostFileSystemSkillProvider = null;
}

const skillsRoot = fileURLToPath(new URL("../../skills/", import.meta.url));
const helperPath = fileURLToPath(
  new URL("../../scripts/aegis-workspace.py", import.meta.url),
);

export const name = "aegis-method-pack";
export const inject = ["skills", "systemPrompt"];

/**
 * Build the Cordis Schemastery schema for `aegis-method-pack`.
 * `activationMode` and `tddMode` intentionally omit `.default(...)` so omitted
 * keys stay `undefined` and fall back to `AEGIS_*` env vars and `config.toml`.
 */
export function buildConfigSchema(z = schemasteryDefault) {
  if (!z) return null;
  return z.object({
    activationMode: z.union(["auto", "explicit"]),
    tddMode: z.union(["auto", "off"]),
    compactBootstrap: z.boolean().default(true),
    filterSkillsInExcludedSessions: z.boolean().default(true),
    sectionOrder: z.number().default(950),
    hideUsingAegisInAuto: z.boolean().default(true),
    excludeSkills: z.array(z.string()).default(["update-aegis"]),
    excludeSessionPrefixes: z.array(z.string()).default(["msgw-", "mnemon-"]),
    excludeWorkspaces: z.array(z.string()).default([]),
  });
}

export const Config = buildConfigSchema();

/** Mount the filtered Aegis skill provider and tuned system-prompt section. */
export function apply(ctx, config = {}, deps = {}) {
  const {
    homeDir,
    ProviderClass = HostFileSystemSkillProvider,
    skillsDir = skillsRoot,
    helperFile = helperPath,
  } = deps;

  if (typeof ProviderClass !== "function") {
    throw new Error(
      "@deepseek-ai/dsh-skill-filesystem is unavailable; cannot register aegis-method-pack provider.",
    );
  }

  const effective = readAegisConfig(homeDir, config);
  const excludedSet = new Set(config.excludeSkills ?? ["update-aegis"]);
  if (
    effective.activationMode === "auto" &&
    config.hideUsingAegisInAuto !== false
  ) {
    excludedSet.add("using-aegis");
  }

  let provider;
  ctx.skills.registerProvider((control) => {
    provider = new ProviderClass(ctx, control, {
      providerName: "aegis-method-pack",
      includeDefaultRoots: false,
      bundledSkillDir: skillsDir,
      watch: false,
    });
    return {
      name: provider.name,
      async list(options) {
        const raw = await provider.list(options);
        if (
          config.filterSkillsInExcludedSessions !== false &&
          shouldSkipSkillList(options, config)
        ) {
          return emptySkillCandidates(raw);
        }
        return filterSkillCandidates(raw, excludedSet);
      },
      get(candidate, options) {
        return provider.get(candidate, options);
      },
    };
  });

  ctx.effect(function* () {
    yield async () => {
      await provider?.dispose();
    };
  }, "aegis-method-pack skill provider");

  installBootstrap(ctx, {
    skillsRoot: skillsDir,
    helperPath: helperFile,
    homeDir,
    config,
  });
}
