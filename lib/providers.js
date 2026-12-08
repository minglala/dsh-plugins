/**
 * dsh-jev-verify — multi-provider decision layer (0.9.0).
 *
 * Every tool in this plugin (decision, batch, counsel, triage, guard) funnels
 * through one call site. This module is the seam: one canonical request
 * (`state` + typed `questions`) dispatched to a chosen decision backend, with
 * every backend normalized back into the System One answer shape
 * (`{ model, answers, usage }`) so nothing downstream has to change.
 *
 * WHY THIS EXISTS (verified 2026-10-26):
 *   Eleven decision APIs have converged on the same three question kinds —
 *   yes/no, pick-one, ordered score — but split into TWO contracts:
 *     - System One camp, `POST /v1/systemone`: TypeSafe Jev, Microsoft
 *       Decision-1 on Foundry, Cloudflare Clef, AWS Strands Decider, Kev,
 *       Telnyx, Upstage Solar Decide, Ollama 0.35, LLM Gateway.
 *     - `/decisions` camp: OpenAI (`predicate` instead of `noul`, plus a
 *       `refusal` answer) and Perplexity.
 *   "Swap providers by editing a URL" holds INSIDE a camp; crossing camps needs
 *   an adapter. This module is that adapter.
 *
 * HONESTY RULES this file follows:
 *   - Never invent a provider's wire format. Shapes we could not verify are
 *     implemented tolerantly (accept several field spellings) and fail LOUDLY
 *     with the raw response when nothing parses — a guess is never reported as
 *     an answer.
 *   - Never fake a confidence. Each provider reports `confidenceKind`, and the
 *     tools surface it: calibrated (System One), self-reported (an LLM's own
 *     number), nli-score (a classifier's softmax), or none.
 *   - Never fake a price. Cost is only computed for providers whose price we
 *     actually know; everything else reports 0 tokens priced and says so.
 *
 * @module dsh-jev-verify/providers
 */

/** Canonical question type -> wire type per provider. */
const CANONICAL_TYPES = ["noul", "choice", "score"];

/**
 * How each provider's confidence must be read. Surfaced to the agent so it does
 * not treat an LLM's self-report as a calibrated probability.
 */
export const CONFIDENCE_KIND = {
  calibrated: "calibrated: the provider returns probabilities it was trained and graded on",
  "self-reported": "self-reported: the model estimates its own confidence; treat as a hint, not a probability",
  "nli-score": "nli-score: softmax over candidate labels from a zero-shot NLI classifier",
  none: "none: the provider reports no confidence",
};

/** Provider ids this build can dispatch. */
export const PROVIDER_IDS = ["systemone", "openai-chat", "openai-decisions", "huggingface"];

/**
 * Known-good endpoints. Only values verifiable from published documentation are
 * listed; anything else must be supplied by the user via `providers.<id>.baseURL`.
 */
export const PROVIDER_PRESETS = {
  jev: {
    provider: "systemone",
    baseURL: "https://api.typesafe.ai/v1",
    model: "jev-latest",
    apiKeyEnv: "TYPESAFE_API_KEY",
    note: "TypeSafe Jev (System One) — the original decision API.",
  },
  ollama: {
    provider: "systemone",
    baseURL: "http://127.0.0.1:11434/v1",
    model: "",
    apiKeyEnv: "",
    note: "Ollama v0.35+ serves System One-shaped decisions on /v1/systemone; no API key needed.",
  },
  "openai-compatible": {
    provider: "openai-chat",
    baseURL: "https://api.openai.com/v1",
    model: "",
    apiKeyEnv: "OPENAI_API_KEY",
    note: "Any OpenAI-compatible chat endpoint: OpenAI, DeepSeek, Qwen, Moonshot, OpenRouter, LM Studio, vLLM, Ollama /v1.",
  },
  openai: {
    provider: "openai-decisions",
    baseURL: "https://api.openai.com/v1",
    model: "",
    apiKeyEnv: "OPENAI_API_KEY",
    note: "OpenAI /decisions (public beta): same three question kinds, 'predicate' instead of 'noul', plus 'refusal'.",
  },
  huggingface: {
    provider: "huggingface",
    baseURL: "https://api-inference.huggingface.co",
    model: "facebook/bart-large-mnli",
    apiKeyEnv: "HF_TOKEN",
    note: "Zero-shot NLI classification through the HF Inference API (works on the free tier; a cold model answers 503 until loaded).",
  },
};

/** Trim trailing slashes once, so `base + "/x"` never doubles a slash. */
function baseOf(value, fallback) {
  const raw = typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;
  return raw.replace(/\/+$/, "");
}

/** Clamp a model-reported number into [0,1] or return undefined when unusable. */
function ratio(value) {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return undefined;
  return Math.min(1, Math.max(0, n));
}

/** Pick the most likely key of a probability map, tolerating numeric strings. */
function argmax(map) {
  let bestKey;
  let best = -Infinity;
  for (const [key, raw] of Object.entries(map ?? {})) {
    const value = Number(raw);
    if (Number.isFinite(value) && value > best) {
      best = value;
      bestKey = key;
    }
  }
  return bestKey;
}

/**
 * Normalize one answer from ANY provider into the System One shape.
 *
 * Accepts the spelling variants we verified across the two camps:
 *   noul:   `noul` (System One) / `predicate` (OpenAI decisions) / `bool`
 *   choice: `choice` / `label` / `value`
 *   score:  `score` / `rating` (fractional scores are preserved)
 * and carries `confidence`, `probabilities`, `legend`, `refusal` through.
 *
 * @param {unknown} raw - one provider answer node.
 * @param {string} type - canonical question type (fallback when the node omits it).
 * @returns {object|null} canonical answer, or null when nothing recognizable.
 */
export function normalizeAnswer(raw, type) {
  if (!raw || typeof raw !== "object") return null;
  const node = raw;
  const probabilities = node.probabilities && typeof node.probabilities === "object" ? node.probabilities : undefined;
  const confidence = ratio(node.confidence ?? node.probability);
  const refusal = typeof node.refusal === "string" && node.refusal.length > 0 ? node.refusal : undefined;
  // OpenAI's decisions camp spells yes/no as "predicate".
  const noulRaw = node.noul ?? node.predicate ?? (typeof node.bool === "boolean" ? node.bool : undefined);
  if (typeof noulRaw === "number" || typeof noulRaw === "boolean") {
    const value = typeof noulRaw === "boolean" ? (noulRaw ? 1 : 0) : ratio(noulRaw);
    if (value === undefined) return null;
    return {
      type: "noul",
      noul: Number(value.toFixed(6)),
      ...confidence === undefined ? {} : { confidence },
      ...probabilities === undefined ? {} : { probabilities },
      ...refusal === undefined ? {} : { refusal },
    };
  }
  const choiceRaw = node.choice ?? node.label ?? (type === "choice" ? node.value : undefined);
  if (typeof choiceRaw === "string" && choiceRaw.length > 0) {
    return {
      type: "choice",
      choice: choiceRaw,
      ...confidence === undefined ? {} : { confidence },
      ...probabilities === undefined ? {} : { probabilities },
      ...node.legend && typeof node.legend === "object" ? { legend: node.legend } : {},
      ...refusal === undefined ? {} : { refusal },
    };
  }
  const scoreRaw = node.score ?? node.rating;
  if (typeof scoreRaw === "number" && Number.isFinite(scoreRaw)) {
    return {
      type: "score",
      score: scoreRaw,
      ...confidence === undefined ? {} : { confidence },
      ...probabilities === undefined ? {} : { probabilities },
      ...node.legend && typeof node.legend === "object" ? { legend: node.legend } : {},
      ...refusal === undefined ? {} : { refusal },
    };
  }
  if (refusal !== undefined) return { type, refusal };
  return null;
}

/** Normalize a whole `answers` map; unparseable entries are reported, not dropped. */
export function normalizeAnswers(raw, questions) {
  const out = {};
  const failed = [];
  for (const [name, node] of Object.entries(raw ?? {})) {
    const type = questions?.[name]?.type ?? CANONICAL_TYPES[0];
    const answer = normalizeAnswer(node, type);
    if (answer === null) failed.push(name);
    else out[name] = answer;
  }
  return { answers: out, failed };
}

/** The JSON shape every non-System-One provider is asked to emit. */
function decisionJsonSchema(questions) {
  const answer = {
    type: "object",
    additionalProperties: false,
    properties: {
      type: { type: "string", enum: CANONICAL_TYPES },
      noul: { type: "number" },
      choice: { type: "string" },
      score: { type: "number" },
      confidence: { type: "number" },
    },
  };
  return {
    type: "object",
    additionalProperties: false,
    required: ["answers"],
    properties: {
      answers: {
        type: "object",
        additionalProperties: false,
        required: Object.keys(questions ?? {}),
        properties: Object.fromEntries(Object.keys(questions ?? {}).map((key) => [key, answer])),
      },
    },
  };
}

/** Human-readable question brief for chat-style providers. */
function questionBrief(questions) {
  return Object.entries(questions ?? {}).map(([name, q]) => {
    const base = { name, type: q.type, instructions: q.instructions };
    if (q.type === "choice") base.criteria = q.criteria;
    if (q.type === "score") base.criteria = q.criteria;
    return base;
  });
}

/**
 * POST JSON and decode JSON, with errors that name the provider and endpoint.
 * Cancellation and timeouts surface as plain Errors the tools already format.
 */
async function postJson({ url, headers, payload, signal, timeoutMs, label }) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  const started = performance.now();
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json", accept: "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: combined,
    });
  } catch (error) {
    if (signal?.aborted) throw new Error(label + " aborted by caller");
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error(label + " timed out after " + timeoutMs + " ms (endpoint " + url + ").");
    }
    throw new Error(label + " request to " + url + " failed: " + String(error));
  }
  const raw = await response.text();
  const latencyMs = Math.round(performance.now() - started);
  if (!response.ok) {
    // Turn the common refusals into something the reader can act on. A 451 is a
    // REGION block (observed live: TypeSafe answers 451 from some networks), not
    // a bad request — telling the user to check their key there would be wrong.
    let hint = "";
    if (response.status === 451) {
      hint = "\nHint: this provider refuses requests from your region. Switch backends (jev_providers) or point providers.systemone.baseURL at a local System One-compatible server (Ollama 0.35+ serves /v1/systemone).";
    } else if (response.status === 401 || response.status === 403) {
      hint = "\nHint: the credential was rejected. Check the provider's apiKey / apiKeyEnv (jev_providers reports what is configured).";
    } else if (response.status === 404) {
      hint = "\nHint: 404 usually means baseURL or path is wrong for this provider.";
    } else if (response.status === 503) {
      hint = "\nHint: 503 from a hosted classifier often means the model is cold; retry in ~20 s.";
    }
    throw new Error(label + " API error (HTTP " + response.status + "): " + raw.slice(0, 400) + "\nEndpoint: " + url + hint);
  }
  try {
    return { body: JSON.parse(raw), latencyMs };
  } catch {
    throw new Error(label + " returned a non-JSON body from " + url + ": " + raw.slice(0, 300));
  }
}

/**
 * Build the provider dispatcher.
 *
 * @param {{ defaultTimeoutMs: number, userAgent: string }} deps
 * @returns {{ ids: string[], presets: object, decide: Function, describe: Function }}
 */
export function createProviderModule({ defaultTimeoutMs, userAgent }) {
  /**
   * System One camp: POST {base}/systemone with the canonical body. Covers Jev
   * and every server that adopted its interface (Foundry, Clef, Ollama 0.35,
   * Telnyx, Upstage, LLM Gateway, Kev, Strands Decider).
   */
  async function systemone({ provider, options, body, signal }) {
    const base = baseOf(provider.baseURL, "https://api.typesafe.ai/v1");
    const url = base + "/systemone";
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const payload = { state: body.state, model: body.model, questions: body.questions };
    const { body: parsed, latencyMs } = await postJson({
      url,
      headers,
      payload,
      signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id,
    });
    const { answers, failed } = normalizeAnswers(parsed?.answers, body.questions);
    if (Object.keys(answers).length === 0) {
      throw new Error("systemone(" + provider.id + ") returned no recognizable answers from " + url + ": " + JSON.stringify(parsed).slice(0, 400));
    }
    return {
      body: {
        model: parsed?.model ?? body.model,
        answers,
        usage: parsed?.usage ?? { input_tokens: 0, output_tokens: 0 },
        ...failed.length > 0 ? { unparsed: failed } : {},
      },
      latencyMs,
      endpoint: url,
      confidenceKind: "calibrated",
    };
  }

  /**
   * Any OpenAI-compatible chat endpoint. The model is instructed to answer in
   * the canonical JSON; its confidence is whatever it reports, so the result is
   * labelled `self-reported` rather than calibrated.
   */
  async function openaiChat({ provider, options, body, signal }) {
    const base = baseOf(provider.baseURL, "https://api.openai.com/v1");
    const url = base + "/chat/completions";
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const schema = decisionJsonSchema(body.questions);
    const jsonMode = provider.jsonMode ?? "object";
    const payload = {
      model: provider.model ?? body.model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "You are a decision model. Judge the given state and answer every question. " +
            "Reply with JSON only: {\"answers\":{<question name>:{\"type\":\"noul|choice|score\"," +
            "\"noul\":<0..1 probability of yes>,\"choice\":<one criteria key>,\"score\":<level number>," +
            "\"confidence\":<0..1>}}}. No prose, no markdown.",
        },
        { role: "user", content: JSON.stringify({ state: body.state, questions: questionBrief(body.questions) }) },
      ],
      ...jsonMode === "schema"
        ? { response_format: { type: "json_schema", json_schema: { name: "decisions", strict: false, schema } } }
        : jsonMode === "object"
          ? { response_format: { type: "json_object" } }
          : {},
    };
    const { body: parsed, latencyMs } = await postJson({
      url,
      headers,
      payload,
      signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id,
    });
    const message = parsed?.choices?.[0]?.message;
    const content = typeof message?.content === "string" ? message.content : "";
    if (typeof message?.refusal === "string" && message.refusal.length > 0) {
      throw new Error("openai-chat(" + provider.id + ") refused: " + message.refusal);
    }
    if (content.trim().length === 0) {
      throw new Error("openai-chat(" + provider.id + ") returned an empty message from " + url + ": " + JSON.stringify(parsed).slice(0, 300));
    }
    let decoded;
    try {
      // Tolerate a fenced code block even though we asked for bare JSON.
      const cleaned = content.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
      decoded = JSON.parse(cleaned);
    } catch {
      throw new Error("openai-chat(" + provider.id + ") did not return JSON: " + content.slice(0, 300));
    }
    const { answers, failed } = normalizeAnswers(decoded?.answers, body.questions);
    if (Object.keys(answers).length === 0) {
      throw new Error("openai-chat(" + provider.id + ") produced no recognizable answers: " + content.slice(0, 300));
    }
    const usage = parsed?.usage ?? {};
    return {
      body: {
        model: parsed?.model ?? payload.model,
        answers,
        usage: {
          input_tokens: usage.prompt_tokens ?? 0,
          output_tokens: usage.completion_tokens ?? 0,
        },
        ...failed.length > 0 ? { unparsed: failed } : {},
      },
      latencyMs,
      endpoint: url,
      confidenceKind: "self-reported",
    };
  }

  /**
   * The `/decisions` camp (OpenAI public beta, Perplexity). The question kinds
   * converged but the spellings differ (`predicate`, `refusal`, `input`), so the
   * request shape is configurable and the response parser is tolerant. When
   * nothing parses we fail with the raw body instead of guessing.
   */
  async function openaiDecisions({ provider, options, body, signal }) {
    const base = baseOf(provider.baseURL, "https://api.openai.com/v1");
    const path = provider.path ?? "/decisions";
    const url = base + path;
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const typeNames = { noul: "predicate", choice: "choice", score: "score", ...(provider.typeNames ?? {}) };
    const stateField = provider.stateField ?? "input";
    const questions = Object.fromEntries(
      Object.entries(body.questions ?? {}).map(([name, q]) => [
        name,
        {
          type: typeNames[q.type] ?? q.type,
          instructions: q.instructions,
          ...q.criteria === void 0 ? {} : { criteria: q.criteria },
        },
      ]),
    );
    const payload = { model: provider.model ?? body.model, [stateField]: body.state, questions };
    const { body: parsed, latencyMs } = await postJson({
      url,
      headers,
      payload,
      signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id,
    });
    // Tolerant decode: answers may sit at the root or under "output"/"result".
    const node = parsed?.answers ?? parsed?.output?.answers ?? parsed?.result?.answers ?? parsed?.output ?? parsed;
    const { answers, failed } = normalizeAnswers(node, body.questions);
    if (Object.keys(answers).length === 0) {
      throw new Error(
        "openai-decisions(" + provider.id + ") returned a body this build cannot decode (experimental adapter). " +
        "Set providers.decisions.stateField / typeNames to match your server, or report the shape. Raw: " +
        JSON.stringify(parsed).slice(0, 500),
      );
    }
    const usage = parsed?.usage ?? {};
    return {
      body: {
        model: parsed?.model ?? payload.model,
        answers,
        usage: {
          input_tokens: usage.input_tokens ?? usage.prompt_tokens ?? 0,
          output_tokens: usage.output_tokens ?? usage.completion_tokens ?? 0,
        },
        ...failed.length > 0 ? { unparsed: failed } : {},
      },
      latencyMs,
      endpoint: url,
      confidenceKind: "self-reported",
    };
  }

  /**
   * Hugging Face zero-shot classification. One call per question because the
   * candidate labels differ; the fan-out is bounded. Scores are the classifier's
   * softmax over labels, hence `nli-score`.
   */
  async function huggingface({ provider, options, body, signal }) {
    const base = baseOf(provider.baseURL, "https://api-inference.huggingface.co");
    const model = provider.model || "facebook/bart-large-mnli";
    const url = base + "/models/" + encodeURIComponent(model);
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const concurrency = Math.max(1, Math.min(6, provider.concurrency ?? 4));
    const names = Object.keys(body.questions ?? {});
    const results = {};
    const failures = {};
    let cursor = 0;
    let latencyMs = 0;
    const worker = async () => {
      while (cursor < names.length) {
        const name = names[cursor++];
        const q = body.questions[name];
        const labels = q.type === "noul" ? (provider.noulLabels ?? ["yes", "no"]) : q.type === "choice" ? Object.keys(q.criteria ?? {}) : (q.criteria ?? []);
        if (labels.length < 2) {
          failures[name] = "needs at least two criteria to classify";
          continue;
        }
        const { body: parsed, latencyMs: ms } = await postJson({
          url,
          headers,
          payload: { inputs: body.state, parameters: { candidate_labels: labels, multi_label: false } },
          signal,
          timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
          label: provider.id,
        });
        latencyMs = Math.max(latencyMs, ms);
        const list = Array.isArray(parsed) ? parsed[0] : parsed;
        const labelList = Array.isArray(list?.labels) ? list.labels : [];
        const scoreList = Array.isArray(list?.scores) ? list.scores : [];
        if (labelList.length === 0 || labelList.length !== scoreList.length) {
          failures[name] = "unexpected response: " + JSON.stringify(parsed).slice(0, 200);
          continue;
        }
        const probabilities = Object.fromEntries(labelList.map((label, i) => [label, Number(scoreList[i])]));
        if (q.type === "noul") {
          const yes = probabilities[labels[0]] ?? 0;
          results[name] = { type: "noul", noul: Number(yes.toFixed(6)), probabilities };
        } else if (q.type === "choice") {
          const best = argmax(probabilities) ?? labelList[0];
          results[name] = { type: "choice", choice: best, confidence: Number((probabilities[best] ?? 0).toFixed(6)), probabilities };
        } else {
          // Ordered levels: report the expectation (so a 0..3 scale reads as 2.4)
          // plus the winning level and the full distribution.
          const levels = q.criteria ?? [];
          let expected = 0;
          for (let i = 0; i < levels.length; i += 1) expected += i * Number(probabilities[levels[i]] ?? 0);
          const best = argmax(probabilities);
          results[name] = {
            type: "score",
            score: Number(expected.toFixed(3)),
            confidence: Number((probabilities[best] ?? 0).toFixed(6)),
            legend: Object.fromEntries(levels.map((label, i) => [String(i), label])),
            probabilities: Object.fromEntries(levels.map((label, i) => [String(i), probabilities[label] ?? 0])),
          };
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, names.length) }, worker));
    if (Object.keys(results).length === 0) {
      throw new Error("huggingface(" + provider.id + ") decoded no answers: " + JSON.stringify(failures).slice(0, 400));
    }
    return {
      body: {
        model,
        answers: results,
        usage: { input_tokens: 0, output_tokens: 0 },
        ...Object.keys(failures).length > 0 ? { unparsed: Object.keys(failures) } : {},
      },
      latencyMs,
      endpoint: url,
      confidenceKind: "nli-score",
    };
  }

  const HANDLERS = {
    systemone,
    "openai-chat": openaiChat,
    "openai-decisions": openaiDecisions,
    huggingface,
  };

  /** Resolve a provider id to its handler. Unknown ids are a loud error. */
  function handlerFor(id) {
    const handler = HANDLERS[id];
    if (handler === void 0) {
      throw new Error("unknown decision provider '" + id + "'. Available: " + Object.keys(HANDLERS).join(", "));
    }
    return handler;
  }

  /**
   * Dispatch one decision request.
   *
   * The provider is chosen by (1) the explicit `provider` argument, (2) the
   * configured default, (3) `systemone`. `options.cascade` is tried in order
   * after the primary fails, and the winner reports `fallbackFrom`.
   */
  async function decide({ provider, options, body, signal }) {
    const primary = provider ?? options.provider ?? "systemone";
    const cascade = Array.isArray(options.cascade) ? options.cascade.filter((id) => typeof id === "string" && id.length > 0) : [];
    const order = [primary, ...cascade.filter((id) => id !== primary)];
    const failures = [];
    for (const id of order) {
      const settings = options.providerSettings?.[id] ?? {};
      const resolved = {
        id,
        baseURL: settings.baseURL ?? options.baseURL,
        model: settings.model ?? options.model,
        apiKey: settings.apiKey ?? options.apiKey,
        apiKeyEnv: settings.apiKeyEnv ?? options.apiKeyEnv,
        timeoutMs: settings.timeoutMs ?? options.timeoutMs,
        ...settings,
      };
      try {
        const outcome = await handlerFor(id)({ provider: resolved, options, body, signal });
        return {
          ...outcome,
          provider: id,
          ...failures.length > 0 ? { fallbackFrom: failures.map((f) => f.provider) } : {},
        };
      } catch (error) {
        failures.push({ provider: id, message: error instanceof Error ? error.message : String(error) });
        if (signal?.aborted) throw error;
      }
    }
    const detail = failures.map((f) => "- " + f.provider + ": " + f.message).join("\n");
    throw new Error("every decision provider in the chain failed:\n" + detail);
  }

  /** Report which providers could run right now (no network calls). */
  function describe(options) {
    return PROVIDER_IDS.map((id) => {
      const settings = options.providerSettings?.[id] ?? {};
      const handler = HANDLERS[id];
      const needsKey = id !== "systemone" ? true : (settings.apiKey ?? options.apiKey ?? "").length > 0;
      return {
        id,
        available: handler !== void 0,
        configured: Boolean(settings.baseURL ?? settings.model ?? settings.apiKey ?? settings.apiKeyEnv),
        baseURL: settings.baseURL ?? (id === "systemone" ? (options.baseURL ?? null) : null),
        model: settings.model ?? (id === "systemone" ? (options.model ?? null) : null),
        needsKey,
        confidenceKind: id === "systemone" ? "calibrated" : id === "huggingface" ? "nli-score" : "self-reported",
      };
    });
  }

  return { ids: PROVIDER_IDS, presets: PROVIDER_PRESETS, decide, describe, handlers: HANDLERS };
}
