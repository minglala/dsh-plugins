import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const BOOTSTRAP_MARKER = "AEGIS_DSH_ROUTING_BOOTSTRAP";

const FRONTMATTER_RE = /^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n([\s\S]*)$/;
const DEFAULT_EXCLUDED_PREFIXES = ["msgw-", "mnemon-"];

/** Read a scalar key from `~/.config/aegis/config.toml` if present. */
export function readConfigValue(homeDir, key) {
  try {
    const configPath = path.join(homeDir, ".config", "aegis", "config.toml");
    if (!fs.existsSync(configPath)) return null;

    let value = null;
    for (const line of fs.readFileSync(configPath, "utf8").split(/\r?\n/)) {
      const match = line.match(new RegExp(`^\\s*${key}\\s*=\\s*([^#]+)`));
      if (match) value = match[1].trim().replace(/^["']|["']$/g, "");
    }
    return value;
  } catch {
    return null;
  }
}

/** Resolve effective Aegis activation and TDD modes (overrides > env > config.toml > defaults). */
export function readAegisConfig(homeDir = os.homedir(), overrides = {}) {
  const overrideActivation =
    overrides.activationMode === "auto" || overrides.activationMode === "explicit"
      ? overrides.activationMode
      : undefined;
  const envActivation = process.env.AEGIS_ACTIVATION_MODE;
  const configuredActivation = readConfigValue(homeDir, "activation_mode");
  const requestedActivation =
    overrideActivation ?? envActivation ?? configuredActivation;
  const activationMode =
    requestedActivation === "auto" || requestedActivation === "explicit"
      ? requestedActivation
      : "auto";

  const overrideTdd =
    overrides.tddMode === "auto" || overrides.tddMode === "off"
      ? overrides.tddMode
      : undefined;
  const envTdd = process.env.AEGIS_TDD_MODE;
  const configuredTdd = readConfigValue(homeDir, "tdd_mode");
  const requestedTdd = overrideTdd ?? envTdd ?? configuredTdd;
  const tddMode =
    requestedTdd === "auto" || requestedTdd === "off" ? requestedTdd : "off";

  return { activationMode, tddMode };
}

/** Strip YAML frontmatter from a Markdown skill file. */
export function stripFrontmatter(content) {
  const normalized = content.replace(/\r\n/g, "\n");
  const match = normalized.match(FRONTMATTER_RE);
  return match ? match[1] : normalized;
}

/** Load the `using-aegis` skill body without frontmatter. */
export function readUsingAegisBody(skillsRoot) {
  const skillPath = path.join(skillsRoot, "using-aegis", "SKILL.md");
  if (!fs.existsSync(skillPath)) {
    throw new Error(`Aegis DSH bootstrap skill is missing: ${skillPath}`);
  }
  return stripFrontmatter(fs.readFileSync(skillPath, "utf8"));
}

/** Normalize filesystem paths for cross-separator and Windows case-insensitive comparison. */
export function normalizeFsPath(p) {
  if (typeof p !== "string") return "";
  const trimmed = p.trim();
  if (!trimmed) return "";
  const isUnc = /^[\\/]{2}/.test(trimmed);
  let normalized = trimmed
    .replace(/[\\/]+/g, "/")
    // Collapse redundant separators so config typos (doubled backslashes,
    // "C:/a//b") cannot silently defeat workspace exclusion. A UNC prefix
    // keeps its leading "//" so it stays distinguishable from a drive path.
    .replace(/\/{2,}/g, "/");
  if (isUnc) normalized = `/${normalized}`;

  if (normalized.length > 1) {
    normalized = normalized.replace(/\/+$/, "");
  }
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

/** Decide whether the current agent session should skip Aegis bootstrap injection. */
export function shouldSkipBootstrap(agent, config = {}) {
  if (!agent) return true;
  const header = agent.session?.header;
  if (header?.origin === "subagent") return true;
  if (header?.parentSession) return true;
  if (typeof header?.delegationDepth === "number" && header.delegationDepth > 0) {
    return true;
  }

  const prefixes = Array.isArray(config.excludeSessionPrefixes)
    ? config.excludeSessionPrefixes
    : DEFAULT_EXCLUDED_PREFIXES;
  const sessionId = String(agent.session?.id ?? header?.id ?? "");
  if (sessionId && prefixes.some((prefix) => prefix && sessionId.startsWith(prefix))) {
    return true;
  }

  const cwd = normalizeFsPath(String(header?.cwd ?? agent.session?.cwd ?? ""));
  const workspaces = Array.isArray(config.excludeWorkspaces)
    ? config.excludeWorkspaces
    : [];
  if (cwd && workspaces.length > 0) {
    for (const rawWs of workspaces) {
      const ex = normalizeFsPath(rawWs);
      if (ex && (cwd === ex || cwd.startsWith(`${ex}/`))) {
        return true;
      }
    }
  }

  return false;
}

/** Build the compact Aegis routing bootstrap block with complete DSH tool mappings. */
export function buildBootstrap(body, { tddMode }) {
  return `<${BOOTSTRAP_MARKER}>
You have Aegis.

Aegis TDD mode: ${tddMode}. off is the default and disables automatic TDD while verification-before-completion still applies; auto routes strict TDD only when risk warrants.

**ROUTING CONTRACT (current task):** Before the first non-readonly tool call, either use DeepSeek Harness's native \`skill\` tool to load the relevant task-specific Aegis skill, or explicitly declare \`Route: fast-path\` with a one-line reason. The compact \`using-aegis\` hot path is already loaded below; do not load it again.

${body.trim()}

**Tool Mapping for DeepSeek Harness:**
- \`Skill\` tool -> DeepSeek Harness's native \`skill\` tool
- \`TodoWrite\` / checklist tracking -> \`todo_write\`
- \`Task tool (general-purpose)\` / subagent dispatch -> \`subagent\`, \`subagent_fork\`, or \`workflow\`
- \`AskUserQuestion\` -> \`ask_user_question\`
- \`Read\`, \`Write\`, \`Edit\`, \`Grep\`, \`Glob\`, and shell references -> the active DSH profile equivalents (\`ops_inspect_local_file\`, \`write\`, \`edit\`, \`ops_grep\`, \`ops_glob\`, \`ops_bash\`, plus \`codegraph_explore\` / \`lsp_*\` when applicable)
</${BOOTSTRAP_MARKER}>`;
}

/** Filter excluded skill names from either candidate-array or `{ candidates, complete }` provider results. */
export function filterSkillCandidates(result, excludedSet) {
  if (!excludedSet || excludedSet.size === 0) return result;
  const keep = (candidate) => !excludedSet.has(candidate?.name);
  if (Array.isArray(result)) {
    return result.filter(keep);
  }
  if (result && Array.isArray(result.candidates)) {
    return {
      ...result,
      candidates: result.candidates.filter(keep),
    };
  }
  return result;
}

/** Install the Aegis routing prompt into DSH static `systemPrompt.section` for KV-cache stability. */
export function installBootstrap(
  ctx,
  { skillsRoot, homeDir = os.homedir(), config = {} },
) {
  const effective = readAegisConfig(homeDir, config);
  if (effective.activationMode === "explicit") return null;

  const bootstrap = buildBootstrap(readUsingAegisBody(skillsRoot), effective);
  const order = Number.isFinite(config.sectionOrder) ? config.sectionOrder : 950;

  return ctx.systemPrompt.section({
    name: "aegis-routing",
    order,
    interpolate: false,
    text: ({ agent, signal } = {}) => {
      if (signal?.aborted || shouldSkipBootstrap(agent, config)) {
        return "";
      }
      return bootstrap;
    },
  });
}
