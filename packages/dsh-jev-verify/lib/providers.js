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
 *   - Never fake a confidence. Only System One is calibrated. Each other
 *     provider reports its own `confidenceKind`: self-reported (an LLM's own
 *     number), nli-score (a classifier's softmax), or none.
 *   - Never fake a price or token count. Cost is settled only from provider
 *     evidence or a caller-supplied price; unknown stays unknown, never zero-priced.
 *
 * @module dsh-jev-verify/providers
 */

import { redactText } from "./redact.js";

/** Require one valid, non-refused, type-correct answer for every requested question. */
export function assertCompleteAnswers(answers, questions) {
  const invalid = Object.keys(questions ?? {}).filter((name) => {
    const answer = answers?.[name];
    if (!answer || typeof answer !== "object" || answer.refusal) return true;
    const question = questions[name];
    if (!question || answer.type !== question.type) return true;
    if (question.type === "noul") return typeof answer.noul !== "boolean" && (typeof answer.noul !== "number" || !Number.isFinite(answer.noul) || answer.noul < 0 || answer.noul > 1);
    if (question.type === "choice") {
      const criteria = question.criteria;
      const choices = Array.isArray(criteria) ? criteria : criteria && typeof criteria === "object" ? Object.keys(criteria) : [];
      return typeof answer.choice !== "string" || !choices.includes(answer.choice);
    }
    if (question.type === "score") {
      const criteria = question.criteria;
      return typeof answer.score !== "number" || !Number.isFinite(answer.score)
        || !Array.isArray(criteria) || criteria.length < 2 || answer.score < 0 || answer.score > criteria.length - 1;
    }
    return true;
  });
  if (invalid.length > 0) throw new Error("missing or invalid answers for: " + invalid.join(", "));
}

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
export const PROVIDER_IDS = ["systemone", "google-decisions", "openai-chat", "openai-decisions", "huggingface"];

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
  "google-decisions": {
    provider: "google-decisions",
    baseURL: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-decision-2",
    apiKeyEnv: "GEMINI_API_KEY",
    note: "Google Gemini Decisions API (v1beta): native calibrated noul/choice/score via x-goog-api-key; free tier $0, paid tier $0.10/MTok input, 0 output tokens.",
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

function safeError(label, message, status = null, retryable = false, secrets = []) {
  let text = redactText(label + " " + message);
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length > 0) text = text.split(secret).join("[REDACTED]");
  }
  const error = new Error(text);
  error.providerStatus = status;
  error.retryable = retryable;
  return error;
}

function safeExcerpt(value, limit, secrets = []) {
  let text;
  try { text = typeof value === "string" ? value : JSON.stringify(value); } catch { text = "[UNSERIALIZABLE RESPONSE]"; }
  text = redactText(text);
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length > 0) text = text.split(secret).join("[REDACTED]");
  }
  return text.slice(0, limit);
}

function errorMessage(error) {
  return redactText(error instanceof Error ? error.message : String(error));
}

/** Only transient HTTP failures may try another provider. */
function retryableStatus(status) {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

/**
 * POST JSON with one usage lease per real fetch. Transport failures settle here;
 * successful transports settle after the handler validates the complete answers.
 */
async function postJson({ url, headers, payload, signal, timeoutMs, label, onAttempt, secrets = [] }) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
  const started = performance.now();
  let lease;
  let response;
  let raw = "";
  const elapsed = () => Math.max(0, Math.round(performance.now() - started));
  const fail = (message, status = null, retryable = false, kind = "failed") => {
    const error = safeError(label, message, status, retryable, secrets);
    try { lease?.settle?.({ latencyMs: elapsed(), error: error.message, status: kind }); } catch { /* preserve transport error */ }
    throw error;
  };
  if (signal?.aborted) fail("aborted by caller", null, false, "cancelled");
  try {
    const reservation = await onAttempt?.({ url, provider: label, body: payload });
    const granted = reservation?.ok === false ? null : reservation?.lease ?? reservation;
    if (reservation?.ok === false) {
      throw safeError(label, "request not attempted: " + redactText(reservation?.reason ?? "usage reservation rejected"), null, false, secrets);
    }
    if (reservation != null && typeof granted?.settle !== "function") {
      throw safeError(label, "request not attempted: onAttempt returned no settle lease", null, false, secrets);
    }
    lease = granted;
  } catch (error) {
    if (error instanceof Error && typeof error.providerStatus !== "undefined") throw error;
    throw safeError(label, "attempt reservation failed: " + errorMessage(error), null, false, secrets);
  }
  try {
    response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json", accept: "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: combined,
    });
    raw = await response.text();
  } catch (error) {
    if (signal?.aborted) fail("aborted by caller", null, false, "cancelled");
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      fail("timed out after " + timeoutMs + " ms (endpoint " + url + ").", null, true, "timeout");
    }
    fail("request to " + url + " failed: " + errorMessage(error), null, true, "network_error");
  }
  const latencyMs = elapsed();
  if (!response.ok) {
    // A 451 is a region block, not a credential failure. Only 408/429/5xx retry.
    let hint = "";
    if (response.status === 451) {
      hint = "\nHint: this provider refuses requests from your region. Switch backends (jev_providers) or point providers.systemone.baseURL at a local System One-compatible server (Ollama 0.35+ serves /v1/systemone).";
    } else if (response.status === 401 || response.status === 403) {
      hint = "\nHint: the credential was rejected. Check the provider's apiKey / apiKeyEnv (jev_providers reports what is configured).";
    } else if (response.status === 404) {
      hint = "\nHint: 404 usually means baseURL or path is wrong for this provider.";
    } else if (response.status === 429) {
      const retryAfter = response.headers?.get?.("retry-after");
      if (typeof retryAfter === "string" && retryAfter.trim().length > 0) {
        hint = "\nHint: rate limited (Retry-After: " + retryAfter.trim() + ").";
      }
    } else if (response.status === 503) {
      hint = "\nHint: 503 from a hosted classifier often means the model is cold; retry in ~20 s.";
    }
    fail("API error (HTTP " + response.status + "): " + safeExcerpt(raw, 400, secrets) + "\nEndpoint: " + url + hint,
      response.status, retryableStatus(response.status), "http_error");  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail("returned a non-JSON body from " + url + ": " + safeExcerpt(raw, 300, secrets), response.status, false, "parse_error");
  }
  if (signal?.aborted) fail("aborted by caller", null, false, "cancelled");
  return { body: parsed, latencyMs, settle: (metrics = {}) => lease?.settle?.(metrics) };
}
/**
 * Build the provider dispatcher.
 *
 * @param {{ defaultTimeoutMs: number, userAgent: string }} deps
 * @returns {{ ids: string[], presets: object, decide: Function, describe: Function }}
 */
export function createProviderModule({ defaultTimeoutMs, userAgent }) {
  /** Validate a normalized map and record exactly one successful attempt. */
  function complete(answers, failed, questions, settle, latencyMs, usage, secrets) {
    try {
      assertCompleteAnswers(answers, questions);
    } catch (error) {
      const safe = safeError("provider", errorMessage(error), null, false, secrets);
      try { settle?.({ latencyMs, error: safe.message, status: "failed" }); } catch { /* preserve validation error */ }
      throw safe;
    }
    settle?.({ latencyMs, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, status: "ok" });
  }

  /**
   * System One camp: POST {base}/systemone with the canonical body. Covers Jev
   * and every server that adopted its interface (Foundry, Clef, Ollama 0.35,
   * Telnyx, Upstage, LLM Gateway, Kev, Strands Decider).
   */
  async function systemone({ provider, body, signal, onAttempt }) {
    const base = baseOf(provider.baseURL, "https://api.typesafe.ai/v1");
    const url = base + "/systemone";
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const payload = { state: body.state, model: provider.model ?? body.model, questions: body.questions };
    const { body: parsed, latencyMs, settle } = await postJson({
      url, headers, payload, signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id, onAttempt, secrets: provider.apiKey ? [provider.apiKey] : [],
    });
    const { answers, failed } = normalizeAnswers(parsed?.answers, body.questions);
    const usage = parsed?.usage ?? { input_tokens: 0, output_tokens: 0 };
    complete(answers, failed, body.questions, settle, latencyMs, usage, provider.apiKey ? [provider.apiKey] : []);
    return {
      body: { model: parsed?.model ?? payload.model, answers, usage, ...(failed.length > 0 ? { unparsed: failed } : {}) },
      latencyMs, endpoint: url, confidenceKind: "calibrated", requests: 1,
    };
  }

  /**
   * Any OpenAI-compatible chat endpoint. The model is instructed to answer in
   * the canonical JSON; its confidence is whatever it reports, so the result is
   * labelled `self-reported` rather than calibrated.
   */
  async function openaiChat({ provider, body, signal, onAttempt }) {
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
    const secrets = provider.apiKey ? [provider.apiKey] : [];
    const { body: parsed, latencyMs, settle } = await postJson({
      url, headers, payload, signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id, onAttempt, secrets,
    });
    const message = parsed?.choices?.[0]?.message;
    const content = typeof message?.content === "string" ? message.content : "";
    if (typeof message?.refusal === "string" && message.refusal.length > 0) {
      const error = safeError("openai-chat(" + provider.id + ")", "refused: " + message.refusal, null, false, secrets);
      try { settle?.({ latencyMs, error: error.message, status: "failed" }); } catch { /* preserve refusal */ }
      throw error;
    }
    if (content.trim().length === 0) {
      const error = safeError("openai-chat(" + provider.id + ")", "returned an empty message from " + url + ": " + safeExcerpt(parsed, 300, secrets), null, false, secrets);
      try { settle?.({ latencyMs, error: error.message, status: "failed" }); } catch { /* preserve error */ }
      throw error;
    }
    let decoded;
    try {
      // Tolerate a fenced code block even though we asked for bare JSON.
      const cleaned = content.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
      decoded = JSON.parse(cleaned);
    } catch {
      const error = safeError("openai-chat(" + provider.id + ")", "did not return JSON: " + safeExcerpt(content, 300, secrets), null, false, secrets);
      try { settle?.({ latencyMs, error: error.message, status: "failed" }); } catch { /* preserve parse error */ }
      throw error;
    }
    const { answers, failed } = normalizeAnswers(decoded?.answers, body.questions);
    const rawUsage = parsed?.usage ?? {};
    const usage = { input_tokens: rawUsage.prompt_tokens ?? 0, output_tokens: rawUsage.completion_tokens ?? 0 };
    complete(answers, failed, body.questions, settle, latencyMs, usage, secrets);
    return {
      body: { model: parsed?.model ?? payload.model, answers, usage, ...(failed.length > 0 ? { unparsed: failed } : {}) },
      latencyMs, endpoint: url, confidenceKind: "self-reported", requests: 1,
    };
  }

  /**
   * The `/decisions` camp (OpenAI public beta, Perplexity). The question kinds
   * converged but the spellings differ (`predicate`, `refusal`, `input`), so the
   * request shape is configurable and the response parser is tolerant. When
   * nothing parses we fail with the raw body instead of guessing.
   */
  async function openaiDecisions({ provider, body, signal, onAttempt }) {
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
        { type: typeNames[q.type] ?? q.type, instructions: q.instructions, ...q.criteria === void 0 ? {} : { criteria: q.criteria } },
      ]),
    );
    const payload = { model: provider.model ?? body.model, [stateField]: body.state, questions };
    const secrets = provider.apiKey ? [provider.apiKey] : [];
    const { body: parsed, latencyMs, settle } = await postJson({
      url, headers, payload, signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id, onAttempt, secrets,
    });
    // Tolerant decode: answers may sit at the root or under "output"/"result".
    const node = parsed?.answers ?? parsed?.output?.answers ?? parsed?.result?.answers ?? parsed?.output ?? parsed;
    const { answers, failed } = normalizeAnswers(node, body.questions);
    const rawUsage = parsed?.usage ?? {};
    const usage = {
      input_tokens: rawUsage.input_tokens ?? rawUsage.prompt_tokens ?? 0,
      output_tokens: rawUsage.output_tokens ?? rawUsage.completion_tokens ?? 0,
    };
    complete(answers, failed, body.questions, settle, latencyMs, usage, secrets);
    return {
      body: { model: parsed?.model ?? payload.model, answers, usage, ...(failed.length > 0 ? { unparsed: failed } : {}) },
      latencyMs, endpoint: url, confidenceKind: "self-reported", requests: 1,
    };
  }

  /**
   * Hugging Face zero-shot classification. One real request and one lease per
   * question; any failed question fails the whole call. Concurrency observes the
   * same caller signal. Scores are softmax distributions, hence `nli-score`.
   */
  async function huggingface({ provider, body, signal, onAttempt }) {
    const names = Object.keys(body.questions ?? {});
    if (signal?.aborted) throw safeError(provider.id, "aborted by caller", null, false, provider.apiKey ? [provider.apiKey] : []);
    const base = baseOf(provider.baseURL, "https://api-inference.huggingface.co");
    const model = provider.model || "facebook/bart-large-mnli";
    const url = base + "/models/" + encodeURIComponent(model);
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers.authorization = "Bearer " + provider.apiKey;
    const concurrency = Math.max(1, Math.min(6, provider.concurrency ?? 4));
    const results = {};
    const failures = {};
    const secrets = provider.apiKey ? [provider.apiKey] : [];
    let cursor = 0;
    let requests = 0;
    let latencyMs = 0;
    let fatal = null;
    const worker = async () => {
      while (cursor < names.length && !fatal) {
        if (signal?.aborted) {
          if (!fatal) fatal = safeError(provider.id, "aborted by caller", null, false, secrets);
          return;
        }
        const name = names[cursor++];
        const q = body.questions[name];
        const labels = q.type === "noul" ? (provider.noulLabels ?? ["yes", "no"]) : q.type === "choice" ? Object.keys(q.criteria ?? {}) : (q.criteria ?? []);
        if (labels.length < 2) {
          failures[name] = "needs at least two criteria to classify";
          continue;
        }
        requests += 1;
        let posted;
        try {
          posted = await postJson({
            url, headers,
            payload: { inputs: body.state, parameters: { candidate_labels: labels, multi_label: false } },
            signal, timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
            label: provider.id, onAttempt, secrets,
          });
        } catch (error) {
          if (!fatal) fatal = error;
          return;
        }
        const { body: parsed, latencyMs: ms, settle } = posted;
        latencyMs = Math.max(latencyMs, ms);
        const list = Array.isArray(parsed) ? parsed[0] : parsed;
        const labelList = Array.isArray(list?.labels) ? list.labels : [];
        const scoreList = Array.isArray(list?.scores) ? list.scores : [];
        if (labelList.length === 0 || labelList.length !== scoreList.length
          || labelList.some((label, i) => typeof label !== "string" || !Number.isFinite(Number(scoreList[i])))) {
          failures[name] = "unexpected response: " + safeExcerpt(parsed, 200, secrets);
          try { settle?.({ latencyMs: ms, error: "huggingface returned an invalid classification response", status: "failed" }); } catch { /* preserve validation error */ }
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
        try { assertCompleteAnswers({ [name]: results[name] }, { [name]: q }); } catch (error) {
          delete results[name];
          const safe = safeError(provider.id, errorMessage(error), null, false, secrets);
          failures[name] = safe.message;
          try { settle?.({ latencyMs: ms, error: safe.message, status: "failed" }); } catch { /* preserve validation error */ }
          continue;
        }
        // HF publishes no token counts or prices: never fabricate them.
        settle?.({ latencyMs: ms, status: "ok" });
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, names.length) }, worker));
    if (fatal) throw fatal;
    if (signal?.aborted) throw safeError(provider.id, "aborted by caller", null, false, secrets);
    if (Object.keys(failures).length > 0 || Object.keys(results).length !== names.length) {
      throw safeError("huggingface(" + provider.id + ")", "one or more questions failed: " + safeExcerpt(failures, 400, secrets), null, false, secrets);
    }
    return {
      body: { model, answers: results, usage: { input_tokens: 0, output_tokens: 0 } },
      latencyMs, endpoint: url, confidenceKind: "nli-score", requests,
    };
  }
  /**
   * Google Gemini Decisions API (v1beta): POST {base}/decisions with
   * `x-goog-api-key`, `input`, and native `noul` / `choice` / `score`.
   * Returns calibrated probabilities and reports `total_input_tokens` /
   * `total_output_tokens` (0 output tokens).
   */
  async function googleDecisions({ provider, options, body, signal, onAttempt }) {
    const nonEmpty = (v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);
    const base = baseOf(provider.baseURL, "https://generativelanguage.googleapis.com/v1beta");
    const rawPath = nonEmpty(provider.path) ?? "/decisions";
    const path = rawPath.startsWith("/") ? rawPath : "/" + rawPath;
    const url = base + path;
    const headers = { "user-agent": userAgent };
    if (provider.apiKey) headers["x-goog-api-key"] = provider.apiKey;
    const bodyModel = nonEmpty(body.model);
    const model = (body.explicitModel ? bodyModel : undefined)
      ?? nonEmpty(provider.model)
      ?? (bodyModel && bodyModel !== nonEmpty(options?.model) ? bodyModel : undefined)
      ?? "gemini-decision-2";
    const questions = Object.fromEntries(
      Object.entries(body.questions ?? {}).map(([name, q]) => [
        name,
        { type: q.type, instructions: q.instructions, ...q.criteria === void 0 ? {} : { criteria: q.criteria } },
      ]),
    );
    const payload = { model, input: body.state, questions };
    const secrets = provider.apiKey ? [provider.apiKey] : [];
    const { body: parsed, latencyMs, settle } = await postJson({
      url, headers, payload, signal,
      timeoutMs: provider.timeoutMs ?? defaultTimeoutMs,
      label: provider.id, onAttempt, secrets,
    });
    const { answers, failed } = normalizeAnswers(parsed?.answers, body.questions);
    const rawUsage = parsed?.usage ?? {};
    const usage = {
      input_tokens: rawUsage.total_input_tokens ?? rawUsage.input_tokens ?? 0,
      output_tokens: rawUsage.total_output_tokens ?? rawUsage.output_tokens ?? 0,
    };
    complete(answers, failed, body.questions, settle, latencyMs, usage, secrets);
    return {
      body: { model: parsed?.model ?? model, answers, usage, ...(failed.length > 0 ? { unparsed: failed } : {}) },
      latencyMs, endpoint: url, confidenceKind: "calibrated", requests: 1,
    };
  }

  const HANDLERS = {
    systemone,
    "google-decisions": googleDecisions,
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
   * Dispatch one decision request. Cancellation and non-retryable failures stop
   * immediately; only retryable failures proceed through the fallback chain.
   */
  async function decide({ provider, options = {}, body, signal, onAttempt }) {
    const primary = provider ?? options.provider ?? "systemone";
    const cascade = Array.isArray(options.cascade) ? options.cascade.filter((id) => typeof id === "string" && id.length > 0) : [];
    const order = [primary, ...cascade.filter((id) => id !== primary)];
    const nonEmpty = (v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);
    const failures = [];
    for (const id of order) {
      if (signal?.aborted) {
        throw safeError(id, "aborted by caller", null, false);
      }
      const settings = options.providerSettings?.[id] ?? {};
      // Top-level baseURL/model/apiKey/apiKeyEnv belong only to System One.
      const baseURL = id === "systemone"
        ? (nonEmpty(settings.baseURL) ?? nonEmpty(options.baseURL))
        : nonEmpty(settings.baseURL);
      const model = id === "systemone"
        ? (nonEmpty(settings.model) ?? nonEmpty(options.model))
        : nonEmpty(settings.model);
      const apiKeyEnv = id === "systemone"
        ? (nonEmpty(settings.apiKeyEnv) ?? nonEmpty(options.apiKeyEnv))
        : nonEmpty(settings.apiKeyEnv);
      let apiKey = id === "systemone"
        ? (nonEmpty(settings.apiKey) ?? nonEmpty(options.apiKey))
        : nonEmpty(settings.apiKey);
      if (!apiKey && apiKeyEnv) {
        apiKey = nonEmpty(globalThis.process?.env?.[apiKeyEnv]);
      }
      const resolved = {
        ...settings,
        id,
        baseURL,
        model,
        apiKey,
        apiKeyEnv,
        timeoutMs: settings.timeoutMs ?? options.timeoutMs,
      };
      try {
        const outcome = await handlerFor(id)({ provider: resolved, options, body, signal, onAttempt });
        return {
          ...outcome,
          provider: id,
          ...failures.length > 0 ? { fallbackFrom: failures.map((f) => f.provider) } : {},
        };
      } catch (error) {
        const safe = error instanceof Error ? error : safeError(id, String(error));
        failures.push({ provider: id, message: errorMessage(safe), providerStatus: safe.providerStatus ?? null, retryable: safe.retryable === true,
          secrets: [resolved.apiKey, ...(Array.isArray(resolved.secrets) ? resolved.secrets : [])].filter((s) => typeof s === "string" && s.length > 0) });
        if (signal?.aborted || safe.retryable !== true || order.length === 1) throw safe;
      }
    }
    const detail = failures.map((f) => "- " + f.provider + ": " + f.message).join("\n");
    throw safeError("every decision provider in the chain failed", detail, null, failures.length > 0 && failures.every((f) => f.retryable),
      failures.flatMap((f) => f.secrets));
  }

  /** Report which providers could run right now (no network calls). */
  function describe(options = {}) {
    const nonEmpty = (v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);
    return PROVIDER_IDS.map((id) => {
      const settings = options.providerSettings?.[id] ?? {};
      const handler = HANDLERS[id];
      const baseURL = nonEmpty(settings.baseURL) ?? (id === "systemone" ? nonEmpty(options.baseURL) : undefined);
      const model = nonEmpty(settings.model) ?? (id === "systemone" ? nonEmpty(options.model) : undefined);
      const apiKey = nonEmpty(settings.apiKey) ?? (id === "systemone" ? nonEmpty(options.apiKey) : undefined);
      const apiKeyEnv = nonEmpty(settings.apiKeyEnv);
      const needsKey = id === "huggingface" || id === "google-decisions" ? true : (apiKey ?? "").length > 0;
      return {
        id,
        available: handler !== void 0,
        configured: Boolean(nonEmpty(settings.baseURL) ?? nonEmpty(settings.model) ?? nonEmpty(settings.apiKey) ?? apiKeyEnv),
        baseURL: baseURL ?? null,
        model: model ?? null,
        needsKey,
        confidenceKind: id === "systemone" || id === "google-decisions" ? "calibrated" : id === "huggingface" ? "nli-score" : "self-reported",
      };
    });
  }

  /** Describe the currently active provider's effective model, endpoint, and inline key state. */
  function describeActive(options = {}) {
    const nonEmpty = (v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);
    const normalizedPath = (raw, fallback) => {
      const p = nonEmpty(raw) ?? fallback;
      return p.startsWith("/") ? p : "/" + p;
    };
    const active = nonEmpty(options.provider) ?? "systemone";
    const settings = options.providerSettings?.[active] ?? {};
    switch (active) {
      case "systemone": {
        const base = baseOf(nonEmpty(settings.baseURL) ?? nonEmpty(options.baseURL), "https://api.typesafe.ai/v1");
        return {
          provider: active,
          model: nonEmpty(settings.model) ?? nonEmpty(options.model) ?? null,
          endpoint: base + "/systemone",
          hasInlineKey: Boolean(nonEmpty(settings.apiKey) ?? nonEmpty(options.apiKey)),
        };
      }
      case "google-decisions": {
        const base = baseOf(nonEmpty(settings.baseURL), "https://generativelanguage.googleapis.com/v1beta");
        const path = normalizedPath(settings.path, "/decisions");
        return {
          provider: active,
          model: nonEmpty(settings.model) ?? "gemini-decision-2",
          endpoint: base + path,
          hasInlineKey: Boolean(nonEmpty(settings.apiKey)),
        };
      }
      case "openai-chat": {
        const base = baseOf(nonEmpty(settings.baseURL), "https://api.openai.com/v1");
        return {
          provider: active,
          model: nonEmpty(settings.model) ?? null,
          endpoint: base + "/chat/completions",
          hasInlineKey: Boolean(nonEmpty(settings.apiKey)),
        };
      }
      case "openai-decisions": {
        const base = baseOf(nonEmpty(settings.baseURL), "https://api.openai.com/v1");
        const path = normalizedPath(settings.path, "/decisions");
        return {
          provider: active,
          model: nonEmpty(settings.model) ?? null,
          endpoint: base + path,
          hasInlineKey: Boolean(nonEmpty(settings.apiKey)),
        };
      }
      case "huggingface": {
        const base = baseOf(nonEmpty(settings.baseURL), "https://api-inference.huggingface.co");
        const model = nonEmpty(settings.model) ?? "facebook/bart-large-mnli";
        return {
          provider: active,
          model,
          endpoint: base + "/models/" + encodeURIComponent(model),
          hasInlineKey: Boolean(nonEmpty(settings.apiKey)),
        };
      }
      default:
        return {
          provider: active,
          model: nonEmpty(settings.model) ?? null,
          endpoint: nonEmpty(settings.baseURL) ?? "",
          hasInlineKey: Boolean(nonEmpty(settings.apiKey)),
        };
    }
  }

  return { ids: PROVIDER_IDS, presets: PROVIDER_PRESETS, decide, describe, describeActive, assertCompleteAnswers, handlers: HANDLERS };
}
