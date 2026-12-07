/**
 * DeepSeek Harness bundle adapter for Aegis Method Pack (DSH-tuned fork).
 *
 * - Contributes `using-aegis` routing via `systemPrompt.section` (KV-cached system prompt)
 * - Filters out subagent/non-coding sessions and configurable excluded skills
 * - Completes DSH tool mappings and exposes Cordis schema config
 */

import { fileURLToPath } from "node:url";
import z from "@deepseek-ai/schemastery";
import { FileSystemSkillProvider } from "@deepseek-ai/dsh-skill-filesystem";
import {
  filterSkillCandidates,
  installBootstrap,
  readAegisConfig,
} from "./bootstrap.js";

const skillsRoot = fileURLToPath(new URL("../../skills/", import.meta.url));

export const name = "aegis-method-pack";
export const inject = ["skills", "systemPrompt"];

export const Config = z.object({
  activationMode: z.union(["auto", "explicit"]).default("auto"),
  tddMode: z.union(["auto", "off"]).default("off"),
  sectionOrder: z.number().default(950),
  hideUsingAegisInAuto: z.boolean().default(true),
  excludeSkills: z.array(z.string()).default(["update-aegis"]),
  excludeSessionPrefixes: z.array(z.string()).default(["msgw-", "mnemon-"]),
  excludeWorkspaces: z.array(z.string()).default([]),
});

/** Mount the filtered Aegis skill provider and tuned system-prompt section. */
export function apply(ctx, config = {}) {
  const effective = readAegisConfig(undefined, config);
  const excludedSet = new Set(config.excludeSkills ?? ["update-aegis"]);
  if (
    effective.activationMode === "auto" &&
    config.hideUsingAegisInAuto !== false
  ) {
    excludedSet.add("using-aegis");
  }

  let provider;
  ctx.skills.registerProvider((control) => {
    provider = new FileSystemSkillProvider(ctx, control, {
      providerName: "aegis-method-pack",
      includeDefaultRoots: false,
      bundledSkillDir: skillsRoot,
      watch: false,
    });
    return {
      name: provider.name,
      async list(options) {
        return filterSkillCandidates(await provider.list(options), excludedSet);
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

  installBootstrap(ctx, { skillsRoot, config });
}
