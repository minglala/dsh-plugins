/**
 * Redact credentials and common PII before text is persisted or displayed.
 * Counter/token accounting deliberately stays outside this module.
 */

export function redactText(value) {
  if (value === null) return "[NULL]";
  if (value === undefined) return "[UNDEFINED]";
  if (typeof value === "string") return redactString(value);
  try { return redactString(String(value)); } catch { return "[UNSTRINGIFIABLE]"; }
}

function redactString(text) {
  let out = text;
  // Scheme + opaque credentials, including basic base64 and bearer JWT.
  out = out.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [REDACTED]");
  // JSON/query/header/key=value or key: value forms. Keep the key and delimiter.
  out = out.replace(
    /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth(?:orization)?|token|secret|password|passwd|pwd|client[_-]?secret)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;&}\]"'<>]+)/gi,
    (_match, prefix, raw) => prefix + redactValue(String(raw)),
  );
  // Common key/token prefixes (OpenAI/Anthropic-style sk-, Google AIza, GitHub tokens).
  out = out.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]");
  out = out.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED]");
  out = out.replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, "[REDACTED]");
  // Compact JWT/JWE-shaped values; avoid claiming every dotted string is one.
  out = out.replace(/\b(?:eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, "[REDACTED]");
  // Structured PII placeholders preserve the fact that contact data existed.
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[EMAIL]");
  out = out.replace(/(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)/g, "[PHONE]");
  out = out.replace(/(?<!\d)\+[1-9]\d{9,14}(?!\d)/g, "[PHONE]");
  return out;
}

function redactValue(raw) {
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    const quote = raw[0];
    return quote + "[REDACTED]" + quote;
  }
  return "[REDACTED]";
}
