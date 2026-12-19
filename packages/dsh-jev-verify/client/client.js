/*!
 * dsh-jev-verify — browser half.
 * Registers the "Jev" card into Settings > Plugins > Plugin configuration
 * (settings.plugin.item slot, keyed by the jev-verify namespace), so the API
 * key, model, guard and dashboard switches are editable in the GUI without
 * touching the terminal.
 *
 * Styling mirrors the official DSH plugin cards
 * (@deepseek-ai/dsh-client-ui-settings-plugins): a <li> card with a 16px
 * radius, a collapsible header (title + description + chevron), stacked
 * fields separated by hairlines, and a right-aligned discard/save footer.
 * Every colour reads a --dsw-alias-* variable, so light and dark themes are
 * inherited from the shell instead of being hard-coded here.
 * Hand-written, build-free, defensive: any failure degrades only this card.
 */
window.__ModuleLoader__.load({ id: "dsh-jev-verify", factory: (require) => {
  globalThis.__DSH_JEV_CLIENT_VERSION__ = "0.9.4";
  "use strict";
  var module = { exports: {} };
  var react = require("react");
  var h = react.createElement;
  var useState = react.useState;
  var useEffect = react.useEffect;
  var useRef = react.useRef;
  var useSyncExternalStore = react.useSyncExternalStore;

  var NS = "jev-verify";

  /* ------------------------------------------------------------------ *
   * Styles. Scoped with a djev- prefix and injected once, following the  *
   * official card metrics (see PluginCard.module.css / fields.module.css)*
   * ------------------------------------------------------------------ */
  var CSS = [
    ".djev-card{border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);border-radius:16px;list-style:none;transition:border-color .16s,background .16s}",
    ".djev-card:hover{border-color:var(--dsw-alias-label-dimmed)}",
    ".djev-cardOpen{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}",
    ".djev-header{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;align-items:center;gap:12px;padding:14px 16px;display:flex}",
    ".djev-header:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}",
    ".djev-headText{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}",
    ".djev-name{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}",
    ".djev-description{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}",
    ".djev-tag{flex:none;border:1px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-secondary);border-radius:6px;padding:1px 7px;font-size:11px;line-height:1.6;white-space:nowrap}",
    ".djev-tagOk{color:var(--dsw-alias-label-success);border-color:var(--dsw-alias-label-success)}",
    ".djev-tagWarn{color:var(--dsw-alias-label-warning);border-color:var(--dsw-alias-label-warning)}",
    ".djev-chevron{color:var(--dsw-alias-label-tertiary);flex:none;transition:transform .16s;width:14px;height:14px}",
    ".djev-chevronOpen{transform:rotate(180deg)}",
    ".djev-body{border-top:.5px solid var(--dsw-alias-border-l2);margin:0 16px;padding-bottom:8px}",
    ".djev-group{color:var(--dsw-alias-label-tertiary);margin:14px 0 0;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}",
    ".djev-field{flex-direction:column;gap:6px;padding:12px 0;display:flex}",
    ".djev-field+.djev-field{border-top:.5px solid var(--dsw-alias-border-l2)}",
    ".djev-head{align-items:center;gap:8px;display:flex}",
    ".djev-label{min-width:0;color:var(--dsw-alias-label-primary);flex:1;font-size:13px;font-weight:500;line-height:1.5}",
    ".djev-input{border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);height:34px;width:100%;box-sizing:border-box;font:inherit;color:var(--dsw-alias-label-primary);border-radius:8px;padding:0 12px;font-size:13px;line-height:1.5}",
    ".djev-input:focus-visible{border-color:var(--dsw-alias-brand-primary);outline:none}",
    ".djev-input:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}",
    ".djev-inputInvalid{border-color:var(--dsw-alias-label-error)}",
    ".djev-hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}",
    ".djev-invalid{color:var(--dsw-alias-label-error);margin:0;font-size:12px;line-height:1.5}",
    ".djev-cardEmbedded{border-radius:12px}",
    ".djev-cardEmbedded>.djev-header{cursor:default}",
    ".djev-presets{display:flex;flex-wrap:wrap;gap:6px;padding:10px 0 4px}",
    ".djev-presetBtn{appearance:none;font:inherit;font-size:12px;line-height:1.4;padding:4px 10px;border-radius:7px;cursor:pointer;border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);transition:border-color .14s,color .14s,background .14s}",
    ".djev-presetBtn:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}",
    ".djev-presetBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}",
    ".djev-presetBtn:disabled{opacity:.45;cursor:default}",
    ".djev-endpointRow{display:flex;gap:8px;align-items:center}",
    ".djev-endpointUrl{flex:1;min-width:0}",
    ".djev-endpointPort{flex:none;width:112px}",
    ".djev-preview{margin:0;padding:5px 9px;border-radius:6px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.4;word-break:break-all}",
    ".djev-secretRow{display:flex;gap:8px;align-items:center}",
    ".djev-secretRow>.djev-input{flex:1;min-width:0}",
    ".djev-secretBtn{flex:none;appearance:none;font:inherit;font-size:12px;height:34px;padding:0 10px;border-radius:8px;cursor:pointer;border:.5px solid var(--dsw-alias-border-l4);background:0 0;color:var(--dsw-alias-label-secondary)}",
    ".djev-secretBtn:hover:not(:disabled){color:var(--dsw-alias-label-error);border-color:var(--dsw-alias-label-error)}",
    ".djev-secretBtn:disabled{opacity:.45;cursor:default}",
    ".djev-badge{flex:none;font-size:11px;line-height:1.4;padding:1px 7px;border-radius:6px;border:.5px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-tertiary);white-space:nowrap}",
    ".djev-badgeOk{color:var(--dsw-alias-label-success);border-color:var(--dsw-alias-label-success)}",
    ".djev-details{border-top:.5px solid var(--dsw-alias-border-l2);margin-top:8px}",
    ".djev-summary{cursor:pointer;list-style:none;padding:12px 0;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);user-select:none}",
    ".djev-summary::-webkit-details-marker{display:none}",
    ".djev-summary:hover{color:var(--dsw-alias-label-primary)}",
    ".djev-detailsBody{padding-bottom:6px}",
    ".djev-toggleRow{color:var(--dsw-alias-label-primary);justify-content:space-between;align-items:flex-start;gap:16px;font-size:13px;line-height:1.5;display:flex;padding:12px 0;cursor:pointer}",
    ".djev-toggleRow+.djev-toggleRow{border-top:.5px solid var(--dsw-alias-border-l2)}",
    ".djev-toggleText{flex:1;min-width:0}",
    ".djev-toggleHint{display:block;color:var(--dsw-alias-label-tertiary);margin-top:2px;font-size:12px}",
    ".djev-switch{appearance:none;cursor:pointer;flex:none;margin:2px 0 0;width:34px;height:20px;border-radius:10px;border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-4);position:relative;transition:background .16s,border-color .16s}",
    ".djev-switch:after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-label-tertiary);transition:transform .16s,background .16s}",
    ".djev-switch:checked{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}",
    ".djev-switch:checked:after{transform:translateX(14px);background:#fff}",
    ".djev-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}",
    ".djev-switch:disabled{opacity:.4;cursor:default}",
    ".djev-footer{border-top:.5px solid var(--dsw-alias-border-l2);justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px;display:flex}",
    ".djev-status{min-width:0;flex:1;margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}",
    ".djev-ok{color:var(--dsw-alias-label-success)}",
    ".djev-failed{color:var(--dsw-alias-label-error)}",
    ".djev-discard,.djev-save{appearance:none;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}",
    ".djev-discard{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:0 0}",
    ".djev-discard:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}",
    ".djev-save{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}",
    ".djev-discard:disabled,.djev-save:disabled{opacity:.4;cursor:default}",
    ".djev-discard:focus-visible,.djev-save:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}",
    ".djev-note{color:var(--dsw-alias-label-tertiary);margin:14px 0 0;font-size:12px;line-height:1.6}",
    /* ---- inline tool view (how one jev_decision call renders in a turn) ---- */
    ".djev-tv{border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);border-radius:12px;overflow:hidden;font-size:13px}",
    ".djev-tvHead{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;background:0 0;border:0;width:100%;font:inherit;color:inherit;text-align:left}",
    ".djev-tvHead:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}",
    ".djev-tvDot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--dsw-alias-label-tertiary)}",
    ".djev-tvDotRun{background:var(--dsw-alias-brand-primary)}",
    ".djev-tvDotOk{background:var(--dsw-alias-label-success)}",
    ".djev-tvDotErr{background:var(--dsw-alias-label-error)}",
    ".djev-tvTitle{color:var(--dsw-alias-label-primary);font-weight:500}",
    ".djev-tvMeta{color:var(--dsw-alias-label-tertiary);font-size:12px;margin-left:auto;white-space:nowrap}",
    ".djev-tvBody{border-top:.5px solid var(--dsw-alias-border-l2);padding:10px 12px;display:flex;flex-direction:column;gap:8px}",
    ".djev-tvState{color:var(--dsw-alias-label-tertiary);font-size:12px;margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;max-height:120px;overflow:auto}",
    ".djev-ans{display:grid;gap:4px;padding:8px 0}",
    ".djev-ans+.djev-ans{border-top:.5px solid var(--dsw-alias-border-l2)}",
    ".djev-ansTop{display:flex;align-items:baseline;gap:8px}",
    ".djev-ansName{color:var(--dsw-alias-label-tertiary);font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
    ".djev-ansVal{color:var(--dsw-alias-label-primary);font-weight:600}",
    ".djev-ansConf{margin-left:auto;color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums}",
    ".djev-bar{height:4px;border-radius:2px;background:var(--dsw-alias-bg-layer-4);overflow:hidden}",
    ".djev-barFill{height:100%;border-radius:2px;background:var(--dsw-alias-brand-primary)}",
    ".djev-barOk{background:var(--dsw-alias-label-success)}",
    ".djev-barWarn{background:var(--dsw-alias-label-warning)}",
    ".djev-barBad{background:var(--dsw-alias-label-error,#c62828)}",
    ".djev-ansWhy{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}",
    ".djev-chips{display:flex;gap:6px;flex-wrap:wrap;padding:2px 0 6px}",
    ".djev-chip{border-radius:10px;padding:1px 8px;font-size:11px;background:var(--dsw-alias-bg-layer-2,#0000000d);color:var(--dsw-alias-label-secondary)}",
    ".djev-chipOk{color:var(--dsw-alias-label-success,#1a7f37)}",
    ".djev-chipWarn{color:var(--dsw-alias-label-warning,#9a6700)}",
    ".djev-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;padding:2px 0 8px}",
    ".djev-stat{display:flex;flex-direction:column;gap:1px}",
    ".djev-statVal{font-variant-numeric:tabular-nums;font-size:14px;color:var(--dsw-alias-label-primary)}",
    ".djev-statLabel{font-size:11px;color:var(--dsw-alias-label-tertiary)}",
    ".djev-recent{display:flex;gap:8px;align-items:baseline;padding:2px 0;font-size:12px}",
    ".djev-recentMain{flex:1;color:var(--dsw-alias-label-secondary);word-break:break-word}",
    ".djev-recentTs{color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums}",
    ".djev-tvFoot{border-top:.5px solid var(--dsw-alias-border-l2);display:flex;gap:12px;flex-wrap:wrap;padding:8px 12px;color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums}",
    ".djev-table{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}",
    ".djev-table th,.djev-table td{border-bottom:.5px solid var(--dsw-alias-border-l2);padding:5px 8px;text-align:left;vertical-align:top}",
    ".djev-table th{color:var(--dsw-alias-label-tertiary);font-weight:500;font-size:11px}",
    ".djev-table td.djev-tdIdx{color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,Menlo,monospace}",
    ".djev-table td.djev-tdLabel{max-width:320px;word-break:break-word}",
    ".djev-rowRec td{background:var(--dsw-alias-bg-layer-2,#0000000d);font-weight:600}",
    ".djev-pillWrap{position:relative;display:inline-flex}",
    ".djev-pill{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:12px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2,#0000000d);color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums;cursor:pointer}",
    ".djev-pill:hover{background:var(--dsw-alias-bg-layer-3,#00000014)}",
    ".djev-pillWarn{color:var(--dsw-alias-label-warning,#9a6700)}",
    ".djev-pillBad{color:var(--dsw-alias-label-error,#c62828)}",
    ".djev-pillDot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-success,#1a7f37);flex:none}",
    ".djev-pillDotWarn{background:var(--dsw-alias-label-warning,#9a6700)}",
    ".djev-pillDotBad{background:var(--dsw-alias-label-error,#c62828)}",
    ".djev-pillPop{position:absolute;right:0;bottom:calc(100% + 8px);z-index:40;width:270px;border-radius:10px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1,#fff);box-shadow:0 8px 24px rgba(0,0,0,.18);padding:10px 12px;color:var(--dsw-alias-label-primary);text-align:left}",
    ".djev-pillPopTitle{font-size:12px;font-weight:600;margin-bottom:2px}",
    ".djev-pillPopSub{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-bottom:8px;line-height:1.5}",
    ".djev-pillMeter{margin:7px 0}",
    ".djev-pillMeterHead{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--dsw-alias-label-secondary);margin-bottom:3px}",
    ".djev-pillRows{margin-top:8px;border-top:.5px solid var(--dsw-alias-border-l2);padding-top:6px;display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--dsw-alias-label-tertiary)}",
    ".djev-pillRow{display:flex;justify-content:space-between;gap:8px}",
    ".djev-pillLead span{color:var(--dsw-alias-label-secondary)}",
    ".djev-pillLead b{color:var(--dsw-alias-label-primary);font-weight:600;font-size:12px}",
    ".djev-pillRow b{color:var(--dsw-alias-label-secondary);font-weight:500}",
    ".djev-pillMuted span,.djev-pillMuted b{color:var(--dsw-alias-label-tertiary);font-weight:400}",
    ".djev-pillSpent b{color:var(--dsw-alias-label-error,#c62828)}",
    ".djev-pillFoot{margin-top:9px;display:flex;justify-content:space-between;align-items:center;gap:8px;color:var(--dsw-alias-label-tertiary);font-size:10px}",
    ".djev-pillBtn{border:.5px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:6px;padding:1px 6px;font-size:10px;cursor:pointer}",
    ".djev-noteChoose{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}",
    ".djev-panel{width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}",
    ".djev-frame{flex:1;width:100%;height:100%;min-height:0;border:0;display:block;background:var(--dsw-alias-bg-base)}",
    ".djev-toolbar{flex:none;display:flex;align-items:center;gap:12px;padding:8px 12px;border-bottom:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3)}",
    ".djev-toolbarMode{font-size:12px;color:var(--dsw-alias-label-tertiary)}",
    ".djev-toolbarMode strong{font-weight:600;color:var(--dsw-alias-label-primary)}",
    ".djev-toolbarBtn{margin-left:auto;font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;cursor:pointer;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:.5px solid var(--dsw-alias-border-l4)}",
    ".djev-toolbarBtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
    ".djev-toolbarBtn:disabled{opacity:.6;cursor:default}",
    ".djev-toolbarErr{font-size:11px;color:var(--dsw-alias-label-error,#f85149)}",
  ].join("");

  var CSS_TAG_ID = "dsh-jev-verify/client-card.css";
  function ensureStyles() {
    try {
      if (typeof document === "undefined") return;
      var existing = document.querySelector('style[data-plugin-css="' + CSS_TAG_ID + '"]');
      if (existing) {
        if (existing.textContent !== CSS) existing.textContent = CSS;
        return;
      }
      var tag = document.createElement("style");
      tag.dataset.plugin = "dsh-jev-verify";
      tag.dataset.pluginCss = CSS_TAG_ID;
      tag.textContent = CSS;
      document.head.appendChild(tag);
    } catch (e) { /* styling failure must never break the card */ }
  }

  /* ------------------------------------------------------------------ *
   * Decision backends, presets & endpoint/port helpers.                *
   * ------------------------------------------------------------------ */
  var UNSET_SENTINEL = { __djevUnset: true };

  var PROVIDER_SPECS = [
    {
      id: "systemone",
      label: "System One（Jev / 本地端口 / Ollama）",
      defaultBaseURL: "https://api.typesafe.ai/v1",
      defaultModel: "jev-latest",
      defaultApiKeyEnv: "TYPESAFE_API_KEY",
      defaultPath: "/systemone",
      confidenceBadge: "校准概率",
      endpointHint: "例如 https://api.typesafe.ai/v1 或 http://127.0.0.1:8765/v1（Ollama 0.35 为 11434）；改动会同步顶层 System One 字段。",
    },
    {
      id: "google-decisions",
      label: "Google Gemini Decisions API",
      defaultBaseURL: "https://generativelanguage.googleapis.com/v1beta",
      defaultModel: "gemini-decision-2",
      defaultApiKeyEnv: "GEMINI_API_KEY",
      defaultPath: "/decisions",
      confidenceBadge: "校准概率（Free $0 / Paid $0.10/MTok）",
      endpointHint: "默认 https://generativelanguage.googleapis.com/v1beta（使用 x-goog-api-key）；如走本地反代或网关可填对应地址与端口。",
    },
    {
      id: "openai-chat",
      label: "OpenAI 兼容 Chat（DeepSeek / Qwen / LM Studio / vLLM）",
      defaultBaseURL: "https://api.openai.com/v1",
      defaultModel: "",
      defaultApiKeyEnv: "OPENAI_API_KEY",
      defaultPath: "/chat/completions",
      confidenceBadge: "模型自报",
      endpointHint: "例如 https://api.deepseek.com/v1 或 http://127.0.0.1:1234/v1。",
    },
    {
      id: "openai-decisions",
      label: "OpenAI /decisions（Beta）",
      defaultBaseURL: "https://api.openai.com/v1",
      defaultModel: "",
      defaultApiKeyEnv: "OPENAI_API_KEY",
      defaultPath: "/decisions",
      confidenceBadge: "模型自报",
      endpointHint: "例如 https://api.openai.com/v1（使用 predicate 协议，非 Google）。",
    },
    {
      id: "huggingface",
      label: "Hugging Face 零样本 NLI",
      defaultBaseURL: "https://api-inference.huggingface.co",
      defaultModel: "facebook/bart-large-mnli",
      defaultApiKeyEnv: "HF_TOKEN",
      defaultPath: "",
      confidenceBadge: "NLI 分布",
      endpointHint: "默认 https://api-inference.huggingface.co，按问题逐条调用 /models/<model>。",
    },
  ];

  var PROVIDER_SPEC_BY_ID = {};
  var PROVIDER_IDS = [];
  PROVIDER_SPECS.forEach(function (spec) {
    PROVIDER_SPEC_BY_ID[spec.id] = spec;
    PROVIDER_IDS.push(spec.id);
  });

  var PRESETS = [
    {
      label: "TypeSafe Jev",
      values: {
        provider: "systemone",
        "providers.systemone.baseURL": "https://api.typesafe.ai/v1",
        "providers.systemone.model": "jev-latest",
        "providers.systemone.apiKeyEnv": "TYPESAFE_API_KEY",
      },
    },
    {
      label: "本地端口 (Ollama 11434)",
      values: {
        provider: "systemone",
        "providers.systemone.baseURL": "http://127.0.0.1:11434/v1",
        "providers.systemone.model": "",
        "providers.systemone.apiKeyEnv": "",
      },
    },
    {
      label: "本地端口 (8765)",
      values: {
        provider: "systemone",
        "providers.systemone.baseURL": "http://127.0.0.1:8765/v1",
        "providers.systemone.model": "",
        "providers.systemone.apiKeyEnv": "",
      },
    },
    {
      label: "Google Gemini Decision 2",
      values: {
        provider: "google-decisions",
        "providers.google-decisions.baseURL": "https://generativelanguage.googleapis.com/v1beta",
        "providers.google-decisions.model": "gemini-decision-2",
        "providers.google-decisions.apiKeyEnv": "GEMINI_API_KEY",
        "providers.google-decisions.path": "/decisions",
      },
    },
    {
      label: "OpenAI 兼容 Chat",
      values: {
        provider: "openai-chat",
        "providers.openai-chat.baseURL": "https://api.openai.com/v1",
        "providers.openai-chat.model": "",
        "providers.openai-chat.apiKeyEnv": "OPENAI_API_KEY",
      },
    },
    {
      label: "Hugging Face NLI",
      values: {
        provider: "huggingface",
        "providers.huggingface.baseURL": "https://api-inference.huggingface.co",
        "providers.huggingface.model": "facebook/bart-large-mnli",
        "providers.huggingface.apiKeyEnv": "HF_TOKEN",
      },
    },
  ];

  function trimNonEmpty(v) {
    return typeof v === "string" && v.trim().length > 0 ? v.trim() : "";
  }

  function isValidBaseURL(urlStr) {
    var s = trimNonEmpty(urlStr);
    if (!s) return true;
    if (!/^https?:\/\//i.test(s)) return false;
    try {
      var u = new URL(s);
      return (u.protocol === "http:" || u.protocol === "https:") && !!u.hostname;
    } catch (e) {
      return false;
    }
  }

  function isValidPort(portStr) {
    var s = portStr == null ? "" : String(portStr).trim();
    if (!s) return true;
    if (!/^\d+$/.test(s)) return false;
    var n = Number(s);
    return Number.isInteger(n) && n >= 1 && n <= 65535;
  }

  function parseEndpointPort(urlStr) {
    var s = trimNonEmpty(urlStr);
    if (!s || !/^https?:\/\//i.test(s)) return "";
    try {
      return new URL(s).port || "";
    } catch (e) {
      return "";
    }
  }

  function applyEndpointPort(urlStr, portStr, fallbackBaseURL) {
    var rawPort = portStr == null ? "" : String(portStr).trim();
    var rawUrl = trimNonEmpty(urlStr);
    var seed = rawUrl || trimNonEmpty(fallbackBaseURL) || "http://127.0.0.1/v1";
    if (!rawUrl && rawPort) seed = "http://127.0.0.1/v1";
    var hadTrailingSlash = /\/$/.test(seed);
    var u;
    try {
      u = new URL(seed);
    } catch (e) {
      return rawUrl;
    }
    if (rawPort === "") {
      u.port = "";
    } else if (isValidPort(rawPort)) {
      u.port = String(Number(rawPort));
    } else {
      return rawUrl;
    }
    var out = u.toString();
    if (!hadTrailingSlash && out.slice(-1) === "/") out = out.slice(0, -1);
    return out;
  }

  function previewEndpoint(providerId, baseURL, pathOverride, model) {
    var spec = PROVIDER_SPEC_BY_ID[providerId] || PROVIDER_SPEC_BY_ID.systemone;
    var base = (trimNonEmpty(baseURL) || spec.defaultBaseURL).replace(/\/+$/, "");
    if (spec.id === "huggingface") {
      var m = trimNonEmpty(model) || spec.defaultModel;
      return "POST " + base + "/models/" + encodeURIComponent(m);
    }
    var p = trimNonEmpty(pathOverride) || spec.defaultPath;
    if (p && p.charAt(0) !== "/") p = "/" + p;
    return "POST " + base + p;
  }

  function isSecretSet(snapshot, path, value, layers) {
    if (snapshot && Array.isArray(snapshot.secrets)) {
      for (var i = 0; i < snapshot.secrets.length; i++) {
        var entry = snapshot.secrets[i];
        if (entry && Array.isArray(entry.path) && entry.path.join(".") === path) {
          return entry.set === true;
        }
      }
    }
    var hit = layerGet(value, path);
    if (hit === void 0 && layers) hit = layerGet(layers, path);
    return typeof hit === "string" && hit.length > 0;
  }

  function providerAuthBadge(providerId, snapshot, value, layers) {
    var id = PROVIDER_SPEC_BY_ID[providerId] ? providerId : "systemone";
    var spec = PROVIDER_SPEC_BY_ID[id];
    var secretPath = "providers." + id + ".apiKey";
    var envPath = "providers." + id + ".apiKeyEnv";
    var basePath = "providers." + id + ".baseURL";
    var hasSecret = isSecretSet(snapshot, secretPath, value, layers)
      || (id === "systemone" && isSecretSet(snapshot, "apiKey", value, layers));
    if (hasSecret) return { state: "literal", label: "已存 Key", envName: "" };
    var env = layerGet(value, envPath);
    if (env === void 0 && layers) env = layerGet(layers, envPath);
    if (env === void 0 && id === "systemone") {
      env = layerGet(value, "apiKeyEnv");
      if (env === void 0 && layers) env = layerGet(layers, "apiKeyEnv");
    }
    var envName = typeof env === "string" ? env.trim() : "";
    if (envName) {
      var shortEnv = envName.length > 22 ? envName.slice(0, 21) + "…" : envName;
      return { state: "env", label: "环境变量 " + shortEnv, envName: envName };
    }
    var base = layerGet(value, basePath);
    if (base === void 0 && layers) base = layerGet(layers, basePath);
    if (base === void 0 && id === "systemone") {
      base = layerGet(value, "baseURL");
      if (base === void 0 && layers) base = layerGet(layers, "baseURL");
    }
    var effBase = trimNonEmpty(base) || spec.defaultBaseURL;
    if (env === void 0 && spec.defaultApiKeyEnv && !/127\.0\.0\.1|localhost/i.test(effBase)) {
      var defShort = spec.defaultApiKeyEnv.length > 22 ? spec.defaultApiKeyEnv.slice(0, 21) + "…" : spec.defaultApiKeyEnv;
      return { state: "env", label: "默认 " + defShort, envName: spec.defaultApiKeyEnv };
    }
    if (/127\.0\.0\.1|localhost/i.test(effBase)) {
      return { state: "local", label: "本地免密", envName: "" };
    }
    return { state: "none", label: "未配置", envName: "" };
  }

  /* ------------------------------------------------------------------ *
   * Field specs. Grouped so the body reads as sections rather than a    *
   * flat list, mirroring how official cards name what each control does.*
   * ------------------------------------------------------------------ */
  var GLOBAL_LIMIT_FIELDS = [
    { path: "cascade", label: "级联兜底后端（cascade）", control: "list", providerList: true,
      hint: "逗号分隔，默认后端遇到网络/429/5xx 时按顺序尝试。可选：" + PROVIDER_IDS.join(", ") + "。" },
    { path: "timeoutMs", label: "全局单次超时（毫秒）", control: "text", numeric: true, min: 1000, max: 120000,
      hint: "默认 15000。网络慢时上调；过小会让判定被误判为失败。" },
    { path: "maxQuestionsPerCall", label: "每次最多问题数", control: "text", numeric: true, min: 1, max: 50,
      hint: "默认 25（服务端上限 50）。一次调用内并行评估，不额外计费。" },
  ];

  var SECONDARY_GROUPS = [
    {
      heading: "工具",
      fields: [
        { path: "enabled", label: "启用 Jev 决策工具", control: "toggle",
          hint: "注册 jev_decision / jev_overview；关闭后 Jev 完全退出会话。" },
        { path: "verifyEnabled", label: "注册 jev_verify 自检工具", control: "toggle",
          hint: "让 Agent 能对内置基准跑一次真实 API 自检并给出实测报告。" },
      ],
    },
    {
      heading: "自动护栏",
      fields: [
        { path: "autoGuard.enabled", label: "高危命令 / 循环检测走 Jev", control: "toggle",
          hint: "确定性规则先拦；不确定的命令再交给 Jev 判定风险。" },
        { path: "autoGuard.denyThreshold", label: "拒绝阈值", control: "text", numeric: true, min: 0.5, max: 1,
          hint: "0.5–1 之间。Jev 置信度达到该值即拒绝执行。" },
        { path: "autoGuard.safetyCheck", label: "高风险命令安全判定", control: "toggle",
          hint: "对 bash/pwsh/run_code 等工具的调用做执行前安全判定。" },
        { path: "autoGuard.loopCheck", label: "循环 / 停滞检测", control: "toggle",
          hint: "同一状态反复出现时注入一次纠偏提示（每会话有限次）。" },
        { path: "autoGuard.determinismFirst", label: "确定性规则优先", control: "toggle",
          hint: "明显凭据外泄等模式直接拒绝，不消耗 Jev 调用。" },
        { path: "autoGuard.tools", label: "受护栏工具名", control: "list",
          hint: "逗号分隔，例如 bash, pwsh, run_code, terminal。" },
        { path: "autoGuard.statusTool", label: "注册 jev_guard_status 状态工具", control: "toggle",
          hint: "让 Agent 随时查询护栏计数器与预算。" },
        { path: "autoGuard.maxJevCallsPerSession", label: "会话护栏预算（次 Jev 调用）", control: "text", numeric: true, min: 1, max: 1000,
          hint: "默认 50。到达上限后护栏只做确定性规则判定。" },
        { path: "autoGuard.loopConsecutive", label: "停滞判定连续次数", control: "text", numeric: true, min: 2, max: 10,
          hint: "默认 3：同一状态连续出现 3 次即提示。" },
        { path: "autoGuard.loopCooldownMs", label: "停滞提示冷却（毫秒）", control: "text", numeric: true, min: 0, max: 3600000,
          hint: "默认 60000：两次提示之间的最小间隔。" },
        { path: "autoGuard.loopMinChars", label: "停滞判定最小字符数", control: "text", numeric: true, min: 0, max: 100000,
          hint: "默认 200：短输出不参与停滞比对。" },
      ],
    },
    {
      heading: "自动预判",
      fields: [
        { path: "autoTriage.enabled", label: "首步自动预判工具路由", control: "toggle",
          hint: "每轮首步用一次轻量判定建议应调用哪个 Jev 工具；关闭后仅保留系统提示指引。" },
        { path: "autoTriage.minChars", label: "最小触发字符数", control: "text", numeric: true, min: 0, max: 10000,
          hint: "默认 12：短于该长度跳过预判。" },
        { path: "autoTriage.timeoutMs", label: "预判超时（毫秒）", control: "text", numeric: true, min: 200, max: 60000,
          hint: "默认 4000：超时或失败即放行本轮。" },
        { path: "autoTriage.maxCallsPerSession", label: "会话预判上限（次）", control: "text", numeric: true, min: 1, max: 5000,
          hint: "默认 200。" },
      ],
    },
    {
      heading: "看板",
      fields: [
        { path: "dashboard.enabled", label: "独立 /jev 网页看板", control: "toggle",
          hint: "对话内可用 jev_overview 获得同样的指标，通常无需开启。" },
        { path: "dashboard.sidebar", label: "侧边栏入口", control: "toggle",
          hint: "在 GUI 侧边栏显示 Jev 看板入口。" },
        { path: "dashboard.full", label: "完整看板模式", control: "toggle",
          hint: "关闭时降级为用量状态页，无需重启。" },
        { path: "dashboard.basePath", label: "看板路径", control: "text",
          hint: "默认 /jev（修改后需重启生效）。" },
      ],
    },
    {
      heading: "使用额度",
      fields: [
        { path: "quota.enabled", label: "启用本机用量与额度面板", control: "toggle",
          hint: "统计本实例真实调用/成本/时延。TypeSafe 没有余额接口，面板只报本机实测 + 本地自设额度。" },
        { path: "quota.enforce", label: "超额硬性停止", control: "toggle",
          hint: "开启后达到任一上限即明确报错并停止调用；默认关闭 = 仅展示，不影响判定。" },
        { path: "quota.warnAtPercent", label: "告警阈值（%）", control: "text", numeric: true, min: 1, max: 100,
          hint: "默认 80：占任一上限达到该比例即标黄。" },
        { path: "quota.dailyCallLimit", label: "每日调用上限（次）", control: "text", numeric: true, min: 0, max: 1000000,
          hint: "0 = 不设限。" },
        { path: "quota.dailyCostLimitUsd", label: "每日成本上限（美元）", control: "text", numeric: true, min: 0, max: 10000,
          hint: "0 = 不设限。按 $0.042/MTok 输入价估算（输出免费）。" },
        { path: "quota.sessionCallLimit", label: "本实例调用上限（次）", control: "text", numeric: true, min: 0, max: 1000000,
          hint: "0 = 不设限。" },
        { path: "quota.persist", label: "保存本地历史", control: "toggle",
          hint: "默认开启：写入 $DSH_HOME/jev-usage.json，重启后累计不归零。关闭则仅内存（重启归零）。" },
        { path: "quota.historyDays", label: "历史保留天数", control: "text", numeric: true, min: 1, max: 365,
          hint: "默认 30 天。" },
        { path: "quota.declaredBalanceUsd", label: "自报余额（美元，用于算剩余）", control: "text", numeric: true, min: 0, max: 100000,
          hint: "TypeSafe 没有余额接口，插件读不到账户余额。填你在控制台充值的金额，面板就显示 剩余 = 该金额 - 本机实测花费；0 = 不显示剩余。" },
        { path: "quota.balanceSince", label: "自报余额起始日（YYYY-MM-DD）", control: "text",
          hint: "只统计该日期起的本机花费；留空 = 全部已记录历史。" },
      ],
    },
  ];

  var PROVIDER_FIELD_SPECS = {};
  PROVIDER_SPECS.forEach(function (spec) {
    var pfx = "providers." + spec.id + ".";
    var list = [
      { path: pfx + "baseURL", label: "API 端点 / 端口", control: "endpoint", providerId: spec.id,
        placeholder: spec.defaultBaseURL, hint: spec.endpointHint },
      { path: pfx + "model", label: "模型", control: "text",
        placeholder: spec.defaultModel,
        hint: spec.defaultModel ? "留空默认使用 " + spec.defaultModel + "。" : "填写该端点支持的模型名。" },
      { path: pfx + "apiKey", label: "API Key", control: "secret",
        hint: "只写入本机 settings，从不回显原文；留空保持不变，点右侧清除可移除已存值。" },
      { path: pfx + "apiKeyEnv", label: "环境变量名", control: "text",
        placeholder: spec.defaultApiKeyEnv,
        hint: spec.id === "systemone"
          ? "例如 TYPESAFE_API_KEY；本地免密端口可留空。"
          : (spec.defaultApiKeyEnv ? "默认 " + spec.defaultApiKeyEnv + "。API Key 留空时从该环境变量读取。" : "API Key 留空时从该环境变量读取。") },
    ];
    if (spec.id === "google-decisions") {
      list.push({ path: pfx + "path", label: "决策路径（path）", control: "text", placeholder: "/decisions",
        hint: "默认 /decisions；仅兼容反代需要调整。" });
    }
    if (spec.id === "openai-chat") {
      list.push({ path: pfx + "jsonMode", label: "结构化输出方式（jsonMode）", control: "select",
        options: [
          { value: "object", label: "object（json_object，兼容性最好）" },
          { value: "schema", label: "schema（json_schema，严格模式）" },
          { value: "none", label: "none（仅靠提示词）" },
        ],
        hint: "部分兼容服务不支持 json_schema 时保持 object。" });
    }
    if (spec.id === "openai-decisions") {
      list.push({ path: pfx + "path", label: "决策路径（path）", control: "text", placeholder: "/decisions",
        hint: "默认 /decisions；Perplexity 等实现可能不同。" });
      list.push({ path: pfx + "stateField", label: "输入字段名（stateField）", control: "text", placeholder: "input",
        hint: "默认 input；部分实现用 state。" });
    }
    if (spec.id === "huggingface") {
      list.push({ path: pfx + "concurrency", label: "单次并发数（1–6）", control: "text", numeric: true, optional: true, min: 1, max: 6,
        hint: "留空使用默认并发 4；清空后保存将取消覆盖。" });
    }
    list.push({ path: pfx + "timeoutMs", label: "后端超时覆盖（毫秒，可选）", control: "text", numeric: true, optional: true, min: 1, max: 600000,
      hint: "留空沿用全局单次超时；清空后保存将取消覆盖。" });
    PROVIDER_FIELD_SPECS[spec.id] = list;
  });

  /** Field spec by path, so save() can coerce text controls to their type. */
  var FIELD_BY_PATH = {};
  [
    { path: "provider", control: "select" },
    { path: "apiKey", control: "secret" },
    { path: "apiKeyEnv", control: "text" },
    { path: "model", control: "text" },
    { path: "baseURL", control: "text" },
  ].forEach(function (f) { FIELD_BY_PATH[f.path] = f; });
  GLOBAL_LIMIT_FIELDS.forEach(function (f) { FIELD_BY_PATH[f.path] = f; });
  PROVIDER_SPECS.forEach(function (spec) {
    PROVIDER_FIELD_SPECS[spec.id].forEach(function (f) { FIELD_BY_PATH[f.path] = f; });
  });
  SECONDARY_GROUPS.forEach(function (g) {
    g.fields.forEach(function (f) { FIELD_BY_PATH[f.path] = f; });
  });

  function isSecretPath(path) {
    var field = FIELD_BY_PATH[path];
    return !!(field && field.control === "secret");
  }

  var SYSTEMONE_SYNC_KEYS = ["baseURL", "model", "apiKey", "apiKeyEnv"];

  /**
   * Draft -> ordered mutation ops.
   *
   * Every op carries a SEGMENT ARRAY: SettingsScope.set(field) wraps its
   * argument as path: [field], so passing the dotted name stored one literal
   * "dashboard.basePath" key that the schema never saw - the write reported
   * success and changed nothing.
   *
   * - Secret fields: UNSET_SENTINEL -> unset; empty string -> skip (never wipe
   *   a stored secret accidentally); non-empty string -> set.
   * - Optional numeric fields: empty/null -> unset.
   * - Editing providers.systemone.{baseURL,model,apiKey,apiKeyEnv} mirrors to
   *   the top-level fields unless the draft already sets them explicitly, so
   *   jev_verify and providers.systemone stay consistent. Non-systemone
   *   providers never touch top-level fields.
   * @param draft - { dotted path: editor value }
   */
  function buildOps(draft) {
    if (draft == null) return [];
    var ops = [];
    function pushForPath(path, raw) {
      var field = FIELD_BY_PATH[path];
      var segs = pathSegments(path);
      if (raw === UNSET_SENTINEL) {
        ops.push({ op: "unset", path: segs });
        return true;
      }
      if (isSecretPath(path)) {
        if (raw === undefined || raw === null || raw === "") return false;
        ops.push({ op: "set", path: segs, value: raw });
        return true;
      }
      if (field && field.optional && field.numeric && (raw === "" || raw === null || raw === undefined)) {
        ops.push({ op: "unset", path: segs });
        return true;
      }
      var next = raw;
      // Numeric controls collect text; the config schema expects a number.
      if (field && field.numeric && typeof next === "string" && next.trim() !== "" && isFinite(Number(next))) {
        next = Number(next);
      }
      ops.push({ op: "set", path: segs, value: next });
      return true;
    }
    var keys = Object.keys(draft);
    keys.forEach(function (path) {
      var emitted = pushForPath(path, draft[path]);
      if (!emitted) return;
      for (var i = 0; i < SYSTEMONE_SYNC_KEYS.length; i++) {
        var k = SYSTEMONE_SYNC_KEYS[i];
        if (path === "providers.systemone." + k && !Object.prototype.hasOwnProperty.call(draft, k)) {
          pushForPath(k, draft[path]);
        }
      }
    });
    return ops;
  }

  function pathGet(obj, path) {
    return path.split(".").reduce(function (acc, k) {
      return acc == null ? acc : acc[k];
    }, obj);
  }

  /** A dotted field path as the segment array the settings service expects. */
  function pathSegments(path) {
    return String(path == null ? "" : path).split(".").filter(function (k) { return k !== ""; });
  }

  /**
   * Top-level keys of a raw settings layer that still carry their dots.
   *
   * SettingsScope.set(field) wraps its argument as path: [field], so a dotted
   * field name used to be stored as ONE literal key ("dashboard.basePath") that
   * the service then resolves to the schema default - the save looked fine and
   * changed nothing. Nested writes fix new saves; this finds the old ones.
   */
  function legacyFlatPaths(userLayer) {
    if (userLayer == null || typeof userLayer !== "object") return [];
    return Object.keys(userLayer).filter(function (k) { return k.indexOf(".") !== -1; });
  }

  /** Scopes whose legacy flat keys were already rewritten (one repair each). */
  var MIGRATED = new WeakSet();

  /**
   * Read a dotted path, tolerating a store that keeps the dots inside the key
   * (settings.yaml holds `autoGuard.maxJevCallsPerSession` as one flat key).
   */
  function layerGet(obj, path) {
    if (obj == null) return void 0;
    var hit = pathGet(obj, path);
    if (hit === void 0 && Object.prototype.hasOwnProperty.call(obj, path)) hit = obj[path];
    return hit;
  }

  /**
   * The settings scope decodes its payload with the schemastery it bundles,
   * which can be older than the one this plugin resolved against. When that
   * decode drops the value the snapshot still carries the two raw layers
   * (`base` = this plugin's composed config, `user` = saved overrides), with
   * only secrets redacted; reading those keeps the card honest and editable
   * instead of painting an empty form.
   */
  function rawLayersOf(snapshot) {
    if (!snapshot) return null;
    var base = snapshot.base && typeof snapshot.base === "object" ? snapshot.base : null;
    var user = snapshot.user && typeof snapshot.user === "object" ? snapshot.user : null;
    if (!base && !user) return null;
    return Object.assign({}, base || {}, user || {});
  }

  /**
   * Which key source the badge must advertise, read from the decoded value and
   * — when the scope could not decode it — from the raw layers. Kept pure so
   * the "未配置 while a key is right there" regression is testable offline.
   */
  function keySourceOf(value, layers) {
    var read = function (path) {
      var hit = layerGet(value, path);
      if (hit === void 0 && layers) hit = layerGet(layers, path);
      return hit;
    };
    var literal = read("apiKey");
    var env = read("apiKeyEnv");
    return { keyState: literal ? "literal" : env ? "env" : "none", envName: env };
  }

  function Chevron(props) {
    return h("svg", {
      className: "djev-chevron" + (props.open ? " djev-chevronOpen" : ""),
      viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true",
      fill: "none", stroke: "currentColor", strokeWidth: "1.5",
      strokeLinecap: "round", strokeLinejoin: "round",
    }, h("path", { d: "M4 6l4 4 4-4" }));
  }

  function TextField(props) {
    var invalid = props.invalid;
    return h("div", { className: "djev-field" },
      h("div", { className: "djev-head" },
        h("label", { className: "djev-label", htmlFor: props.id }, props.label)),
      h("input", {
        id: props.id,
        className: "djev-input" + (invalid ? " djev-inputInvalid" : ""),
        type: props.secret ? "password" : "text",
        autoComplete: props.secret ? "off" : undefined,
        inputMode: props.numeric ? "numeric" : undefined,
        "aria-invalid": invalid ? true : undefined,
        value: props.value == null ? "" : String(props.value),
        disabled: props.disabled,
        placeholder: props.placeholder || "",
        onChange: function (e) { props.onChange(e.target.value); },
      }),
      h("p", { className: invalid ? "djev-invalid" : "djev-hint" },
        invalid ? props.invalidLabel : props.hint));
  }

  function SelectField(props) {
    return h("div", { className: "djev-field" },
      h("div", { className: "djev-head" },
        h("label", { className: "djev-label", htmlFor: props.id }, props.label),
        props.badge ? h("span", { className: "djev-badge" }, props.badge) : null),
      h("select", {
        id: props.id,
        className: "djev-input",
        value: props.value == null ? "" : String(props.value),
        disabled: props.disabled,
        onChange: function (e) { props.onChange(e.target.value); },
      }, (props.options || []).map(function (opt) {
        return h("option", { key: opt.value, value: opt.value }, opt.label);
      })),
      props.hint ? h("p", { className: "djev-hint" }, props.hint) : null);
  }

  function EndpointPortField(props) {
    var invalid = props.urlInvalid || props.portInvalid;
    var invalidLabel = props.urlInvalid
      ? "端点地址需为有效的 http:// 或 https:// URL。"
      : "端口需为 1–65535 之间的整数（或留空）。";
    return h("div", { className: "djev-field" },
      h("div", { className: "djev-head" },
        h("label", { className: "djev-label", htmlFor: props.id }, props.label)),
      h("div", { className: "djev-endpointRow" },
        h("input", {
          id: props.id,
          className: "djev-input djev-endpointUrl" + (props.urlInvalid ? " djev-inputInvalid" : ""),
          type: "text",
          "aria-invalid": props.urlInvalid ? true : undefined,
          value: props.urlValue == null ? "" : String(props.urlValue),
          disabled: props.disabled,
          placeholder: props.placeholder || "",
          onChange: function (e) { props.onUrlChange(e.target.value); },
        }),
        h("input", {
          id: props.portId,
          className: "djev-input djev-endpointPort" + (props.portInvalid ? " djev-inputInvalid" : ""),
          type: "text",
          inputMode: "numeric",
          "aria-label": "端口",
          "aria-invalid": props.portInvalid ? true : undefined,
          value: props.portValue == null ? "" : String(props.portValue),
          disabled: props.disabled,
          placeholder: "端口",
          onChange: function (e) { props.onPortChange(e.target.value); },
        })),
      props.preview ? h("p", { className: "djev-preview" }, props.preview) : null,
      h("p", { className: invalid ? "djev-invalid" : "djev-hint" },
        invalid ? invalidLabel : props.hint));
  }

  function SecretField(props) {
    var clearing = props.clearing === true;
    var hint = clearing
      ? "保存后将清除已存 Key（点击放弃修改可取消）。"
      : props.hint;
    return h("div", { className: "djev-field" },
      h("div", { className: "djev-head" },
        h("label", { className: "djev-label", htmlFor: props.id }, props.label),
        h("span", { className: "djev-badge" + (props.isSet && !clearing ? " djev-badgeOk" : "") },
          clearing ? "待清除" : props.isSet ? "已设置" : "未设置")),
      h("div", { className: "djev-secretRow" },
        h("input", {
          id: props.id,
          className: "djev-input",
          type: "password",
          autoComplete: "off",
          value: clearing || props.value == null ? "" : String(props.value),
          disabled: props.disabled,
          placeholder: props.isSet && !clearing ? "已保存（输入新值替换）" : "留空使用环境变量",
          onChange: function (e) { props.onChange(e.target.value); },
        }),
        props.isSet && !clearing
          ? h("button", {
              type: "button",
              className: "djev-secretBtn",
              disabled: props.disabled,
              onClick: props.onClear,
            }, "清除已存 Key")
          : null),
      h("p", { className: "djev-hint" }, hint));
  }

  function ToggleField(props) {
    return h("label", { className: "djev-toggleRow" },
      h("span", { className: "djev-toggleText" },
        props.label,
        props.hint ? h("span", { className: "djev-toggleHint" }, props.hint) : null),
      h("input", {
        className: "djev-switch",
        type: "checkbox",
        checked: !!props.value,
        disabled: props.disabled,
        onChange: function (e) { props.onChange(e.target.checked); },
      }));
  }

  function JevCard(props) {
    var scope = props.scope;
    var embedded = props.embedded === true;
    var snapshot = useSyncExternalStore(scope.subscribe.bind(scope), scope.getSnapshot.bind(scope));
    var value = (snapshot && snapshot.value) || {};
    // A decode failure (older bundled schemastery vs. a wider server schema)
    // must never make the card look "unconfigured": fall back to the raw layers.
    var layers = value && Object.keys(value).length > 0 ? null : rawLayersOf(snapshot);
    var decoded = layers === null;
    var writable = snapshot ? !!snapshot.writable : true;

    var [open, setOpen] = useState(embedded);
    var [draft, setDraft] = useState(null);
    var [portDrafts, setPortDrafts] = useState({});
    var [saving, setSaving] = useState(false);
    var [failed, setFailed] = useState(false);
    var [failReason, setFailReason] = useState("");
    var [savedAt, setSavedAt] = useState(0);

    // Repair documents written by <= 0.8.2: rewrite each literal dotted key as
    // its nested path in the same atomic mutation, so the value the user saved
    // actually applies (they used to be stored flat and silently ignored).
    useEffect(function () {
      try {
        if (!scope || MIGRATED.has(scope) || typeof scope.mutate !== "function") return;
        var flats = legacyFlatPaths(snapshot && snapshot.user);
        if (flats.length === 0) return;
        MIGRATED.add(scope);
        var ops = [];
        flats.forEach(function (k) {
          ops.push({ op: "set", path: pathSegments(k), value: snapshot.user[k] });
          ops.push({ op: "unset", path: [k] });
        });
        Promise.resolve(scope.mutate(ops)).catch(function () {});
      } catch (e) { /* a migration failure must never break the card */ }
    }, [snapshot]);

    var dirty = draft != null && Object.keys(draft).length > 0;

    useEffect(function () {
      if (savedAt > 0) {
        var t = setTimeout(function () { setSavedAt(0); }, 3000);
        return function () { clearTimeout(t); };
      }
    }, [savedAt]);

    function current(path) {
      if (draft != null && Object.prototype.hasOwnProperty.call(draft, path)) return draft[path];
      var hit = layerGet(value, path);
      if (hit === void 0 && layers) hit = layerGet(layers, path);
      // For systemone, inherit top-level baseURL/model/apiKeyEnv for display.
      if (hit === void 0 && path.indexOf("providers.systemone.") === 0) {
        var sub = path.slice("providers.systemone.".length);
        if (sub === "baseURL" || sub === "model" || sub === "apiKeyEnv") {
          hit = layerGet(value, sub);
          if (hit === void 0 && layers) hit = layerGet(layers, sub);
        }
      }
      return hit;
    }
    function edit(path, val) {
      setDraft(function (prev) {
        var next = Object.assign({}, prev || {});
        next[path] = val;
        return next;
      });
      setFailed(false);
      setFailReason("");
    }
    function clearPortDraft(providerId) {
      setPortDrafts(function (prev) {
        if (!prev || !Object.prototype.hasOwnProperty.call(prev, providerId)) return prev;
        var next = Object.assign({}, prev);
        delete next[providerId];
        return next;
      });
    }
    function applyPreset(preset) {
      if (!preset || !preset.values) return;
      setDraft(function (prev) {
        return Object.assign({}, prev || {}, preset.values);
      });
      setPortDrafts({});
      setFailed(false);
      setFailReason("");
    }
    function discard() {
      setDraft(null);
      setPortDrafts({});
      setFailed(false);
      setFailReason("");
    }
    function save() {
      if (draft == null) return;
      setSaving(true);
      setFailed(false);
      setFailReason("");
      var ops = buildOps(draft);
      if (ops.length === 0) { setSaving(false); return; }
      var run;
      try {
        var snapNow = scope && typeof scope.getSnapshot === "function" ? scope.getSnapshot() : snapshot;
        if (typeof scope.mutate === "function") {
          run = Promise.resolve(snapNow && snapNow.revision != null ? scope.mutate(ops, snapNow.revision) : scope.mutate(ops));
        } else {
          var chain = Promise.resolve();
          ops.forEach(function (op) {
            chain = chain.then(function () { return scope.set(op.path.join("."), op.value); });
          });
          run = chain;
        }
      } catch (e) {
        run = Promise.reject(e);
      }
      run.then(function (accepted) {
        setSaving(false);
        if (accepted === false) {
          setFailed(true);
          setFailReason("refused");
          return;
        }
        setDraft(null);
        setPortDrafts({});
        setSavedAt(Date.now());
      }, function () {
        setSaving(false);
        setFailed(true);
        setFailReason("error");
      });
    }

    var rawProvider = current("provider");
    var activeProvider = PROVIDER_SPEC_BY_ID[rawProvider] ? rawProvider : "systemone";
    var activeSpec = PROVIDER_SPEC_BY_ID[activeProvider];
    var activeFields = PROVIDER_FIELD_SPECS[activeProvider];
    var authBadge = providerAuthBadge(activeProvider, snapshot, value, layers);

    /**
     * Validate numeric bounds, endpoint URLs, explicit ports, and cascade ids.
     */
    function fieldInvalid(f) {
      if (f.control === "endpoint") {
        if (!isValidBaseURL(current(f.path))) return true;
        if (portDrafts && Object.prototype.hasOwnProperty.call(portDrafts, f.providerId)) {
          if (!isValidPort(portDrafts[f.providerId])) return true;
        }
        return false;
      }
      if (f.providerList) {
        var listVal = current(f.path);
        if (Array.isArray(listVal)) {
          for (var i = 0; i < listVal.length; i++) {
            if (PROVIDER_IDS.indexOf(listVal[i]) === -1) return true;
          }
        }
        return false;
      }
      if (!f.numeric) return false;
      var v = current(f.path);
      if (v === undefined || v === null || v === "") return false;
      var n = Number(v);
      if (!isFinite(n)) return true;
      if (f.min != null && n < f.min) return true;
      if (f.max != null && n > f.max) return true;
      return false;
    }
    var hasInvalid = false;
    activeFields.forEach(function (f) { if (fieldInvalid(f)) hasInvalid = true; });
    GLOBAL_LIMIT_FIELDS.forEach(function (f) { if (fieldInvalid(f)) hasInvalid = true; });
    SECONDARY_GROUPS.forEach(function (g) {
      g.fields.forEach(function (f) { if (fieldInvalid(f)) hasInvalid = true; });
    });

    function renderField(f) {
      var id = "dsh-jev-" + f.path.replace(/\./g, "-");
      if (f.control === "toggle") {
        return h(ToggleField, {
          key: f.path, label: f.label, hint: f.hint, value: !!current(f.path),
          disabled: !writable, onChange: function (v) { edit(f.path, v); },
        });
      }
      if (f.control === "select") {
        return h(SelectField, {
          key: f.path, id: id, label: f.label, hint: f.hint,
          badge: f.badge, options: f.options,
          value: current(f.path) == null ? (f.defaultValue || "") : current(f.path),
          disabled: !writable,
          onChange: function (v) { edit(f.path, v); },
        });
      }
      if (f.control === "endpoint") {
        var urlVal = current(f.path);
        var spec = PROVIDER_SPEC_BY_ID[f.providerId];
        var portVal = Object.prototype.hasOwnProperty.call(portDrafts, f.providerId)
          ? portDrafts[f.providerId]
          : parseEndpointPort(urlVal);
        var urlInvalid = !isValidBaseURL(urlVal);
        var portInvalid = !isValidPort(portVal);
        var preview = previewEndpoint(
          f.providerId,
          urlVal,
          current("providers." + f.providerId + ".path"),
          current("providers." + f.providerId + ".model"),
        );
        return h(EndpointPortField, {
          key: f.path, id: id, portId: "dsh-jev-providers-" + f.providerId + "-port",
          label: f.label, hint: f.hint, placeholder: f.placeholder,
          urlValue: urlVal, portValue: portVal,
          urlInvalid: urlInvalid, portInvalid: portInvalid,
          preview: preview, disabled: !writable,
          onUrlChange: function (v) {
            clearPortDraft(f.providerId);
            edit(f.path, v);
          },
          onPortChange: function (p) {
            setPortDrafts(function (prev) {
              var next = Object.assign({}, prev || {});
              next[f.providerId] = p;
              return next;
            });
            if (isValidPort(p)) {
              edit(f.path, applyEndpointPort(urlVal, p, spec.defaultBaseURL));
            }
          },
        });
      }
      if (f.control === "secret") {
        var rawSecret = current(f.path);
        var clearing = rawSecret === UNSET_SENTINEL;
        var secretSet = isSecretSet(snapshot, f.path, value, layers)
          || (f.path === "providers.systemone.apiKey" && isSecretSet(snapshot, "apiKey", value, layers));
        return h(SecretField, {
          key: f.path, id: id, label: f.label, hint: f.hint,
          value: clearing ? "" : rawSecret,
          isSet: secretSet, clearing: clearing,
          disabled: !writable,
          onChange: function (v) { edit(f.path, v); },
          onClear: function () { edit(f.path, UNSET_SENTINEL); },
        });
      }
      if (f.control === "list") {
        var raw = current(f.path);
        var invalidList = fieldInvalid(f);
        return h(TextField, {
          key: f.path, id: id, label: f.label, hint: f.hint,
          value: Array.isArray(raw) ? raw.join(", ") : raw == null ? "" : String(raw),
          disabled: !writable,
          invalid: invalidList,
          invalidLabel: "存在未知后端 ID；可选：" + PROVIDER_IDS.join(", ") + "。",
          onChange: function (v) {
            edit(f.path, v.split(/[,\s]+/).filter(function (s) { return s.length > 0; }));
          },
        });
      }
      return h(TextField, {
        key: f.path, id: id, label: f.label, hint: f.hint,
        numeric: f.numeric,
        placeholder: f.placeholder,
        value: current(f.path), disabled: !writable,
        invalid: fieldInvalid(f),
        invalidLabel: f.path === "autoGuard.denyThreshold" ? "需为 0.5–1 之间的数值。" : "需为有效数值。",
        onChange: function (v) { edit(f.path, v); },
      });
    }

    var body = [];
    body.push(h("p", { className: "djev-group", key: "g-model" }, "模型与端点"));
    body.push(h("div", { className: "djev-presets", key: "presets" },
      PRESETS.map(function (preset) {
        return h("button", {
          key: preset.label,
          type: "button",
          className: "djev-presetBtn",
          disabled: !writable,
          onClick: function () { applyPreset(preset); },
        }, preset.label);
      })));
    body.push(h(SelectField, {
      key: "provider",
      id: "dsh-jev-provider",
      label: "默认决策后端",
      badge: activeSpec.confidenceBadge,
      value: activeProvider,
      options: PROVIDER_SPECS.map(function (spec) {
        return { value: spec.id, label: spec.label };
      }),
      hint: "切换后端后点击「保存」立即生效；各后端的端点、模型与 Key 彼此隔离。",
      disabled: !writable,
      onChange: function (v) { edit("provider", v); },
    }));
    activeFields.forEach(function (f) { body.push(renderField(f)); });
    body.push(h("p", { className: "djev-group", key: "g-global" }, "级联与超时"));
    GLOBAL_LIMIT_FIELDS.forEach(function (f) { body.push(renderField(f)); });
    SECONDARY_GROUPS.forEach(function (g, gi) {
      body.push(h("details", { className: "djev-details", key: "sec-" + gi },
        h("summary", { className: "djev-summary" }, g.heading),
        h("div", { className: "djev-detailsBody" },
          g.fields.map(function (f) { return renderField(f); }))));
    });

    var isOpen = embedded || open;
    var headerContent = [
      h("span", { className: "djev-headText", key: "ht" },
        h("span", { className: "djev-name" }, "Jev 模型与端点"),
        h("span", { className: "djev-description" },
          "支持 TypeSafe System One、本地端口、Google Gemini Decisions API 与 OpenAI 兼容端点。")),
      dirty ? h("span", { className: "djev-tag", key: "dirty" }, "未保存") : null,
      h("span", {
        key: "auth",
        className: "djev-tag" + (authBadge.state === "literal" || authBadge.state === "local" ? " djev-tagOk" : authBadge.state === "none" ? " djev-tagWarn" : ""),
        title: authBadge.state === "literal" ? "当前后端已保存明文 Key（不会回显）"
          : authBadge.state === "env" ? "服务端调用时读取环境变量 " + authBadge.envName
          : authBadge.state === "local" ? "本地回环端点通常无需 API Key"
          : "未配置 API Key 或环境变量",
      }, authBadge.label),
      embedded ? null : h(Chevron, { key: "chev", open: isOpen }),
    ];
    var header = embedded
      ? h("div", { className: "djev-header" }, headerContent)
      : h("button", {
        type: "button",
        className: "djev-header",
        "aria-expanded": isOpen,
        onClick: function () { setOpen(!open); },
      }, headerContent);

    var tag = embedded ? "div" : "li";
    return h(tag, { className: "djev-card" + (isOpen ? " djev-cardOpen" : "") + (embedded ? " djev-cardEmbedded" : "") },
      header,
      isOpen ? h("div", { className: "djev-body" },
        !writable ? h("p", { className: "djev-hint", role: "status" }, "当前部署为只读，无法保存。") : null,
        !decoded ? h("p", { className: "djev-hint", role: "status" }, "服务端配置值未能解码（schema 版本差异），下方按原始配置图层显示；修改与保存不受影响。") : null,
        body,
        h("div", { className: "djev-footer" },
          savedAt > 0 && !failed
            ? h("p", { className: "djev-status djev-ok", role: "status" }, "已保存，立即生效（无需重启）")
            : null,
          failed
            ? h("p", { className: "djev-status djev-failed", role: "status" },
                failReason === "refused"
                  ? "保存被宿主拒绝（可能存在只读字段或版本冲突），请重试或查看日志。"
                  : "保存失败，请查看服务端日志。")
            : null,
          h("button", {
            type: "button", className: "djev-discard",
            disabled: !dirty || saving, onClick: discard,
          }, "放弃修改"),
          h("button", {
            type: "button", className: "djev-save",
            disabled: !dirty || saving || hasInvalid || !writable, onClick: save,
          }, saving ? "保存中…" : "保存")),
        h("p", { className: "djev-note" },
          "保存后可用 jev_providers(probe=true) 实测连通性。Key 只写本机 settings 且不会回显原文；dashboard.basePath 修改后需重启生效。"))
        : null);
  }

  /* ------------------------------------------------------------------ *
   * Inline tool view: how one jev_decision / jev_overview call renders   *
   * inside a turn (slot tool.call.toolview, keyed by wire tool name).    *
   * This is the "is Jev actually working?" surface: every call shows its *
   * answers, confidence, latency and cost right where it happened.       *
   * ------------------------------------------------------------------ */

  /** Parse the JSON argument/result text a tool call carries. */
  function parseJSON(text) {
    if (typeof text !== "string" || text.length === 0) return null;
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  /**
   * Flatten a settled result's content blocks to text. Mirrors the host-side
   * renderer: text blocks verbatim, anything else as readable JSON.
   */
  function contentText(content) {
    if (!Array.isArray(content)) return "";
    var parts = [];
    for (var i = 0; i < content.length; i++) {
      var b = content[i];
      if (!b || typeof b !== "object") continue;
      if (typeof b.text === "string") parts.push(b.text);
      else if (b.type === "text" && typeof b.value === "string") parts.push(b.value);
      else {
        try { parts.push(JSON.stringify(b)); } catch (e) { /* skip */ }
      }
    }
    return parts.join("\n");
  }

  /** Confidence dot/bar tone: high confidence reads as success, low as warning. */
  function toneFor(confidence) {
    if (typeof confidence !== "number" || !isFinite(confidence)) return "";
    if (confidence >= 0.8) return " djev-barOk";
    if (confidence >= 0.5) return "";
    return " djev-barWarn";
  }

  /**
   * Read one answer's decided value and its confidence.
   *
   * Wire shapes verified against the live API (jev-1.13.0):
   *   noul   -> { type:"noul",   noul: 0.98 }            (no `confidence`; the
   *             probability IS the confidence)
   *   choice -> { type:"choice", choice:"negative", confidence:1, probabilities:{...} }
   *   score  -> { type:"score",  score:2.98, confidence:0.98, legend:{...} }
   */
  function readAnswer(a) {
    if (!a || typeof a !== "object") return { value: "—", confidence: null, legend: null };

    if (typeof a.noul === "number") {
      // noul carries no `confidence` field: the probability IS the belief, so
      // the confidence of the DECIDED side is noul for "yes" and 1 - noul for
      // "no". Reporting raw noul showed a confident "no" (0.02) as "2% sure".
      return { value: a.noul >= 0.5 ? "yes" : "no", confidence: a.noul >= 0.5 ? a.noul : 1 - a.noul, legend: null };
    }
    if (a.noul === true || a.noul === false) {
      return { value: a.noul ? "yes" : "no", confidence: typeof a.confidence === "number" ? a.confidence : null, legend: null };
    }
    if (a.choice !== undefined) {
      return { value: String(a.choice), confidence: typeof a.confidence === "number" ? a.confidence : null, legend: null };
    }
    if (a.score !== undefined) {
      // A score legend maps level -> its label; showing it is the difference
      // between "2.98" and "major (2.98)".
      var legend = a.legend && typeof a.legend === "object" ? a.legend : null;
      var label = null;
      // Prefer the probability distribution: it is the model's actual belief,
      // whereas the raw score can be fractional (2.98) and would round to a
      // different level than the distribution peaks at.
      var probs = a.probabilities && typeof a.probabilities === "object" ? a.probabilities : null;
      if (probs) {
        var bestKey = null, bestVal = -Infinity;
        Object.keys(probs).forEach(function (k) {
          var v = Number(probs[k]);
          if (isFinite(v) && v > bestVal) { bestVal = v; bestKey = k; }
        });
        if (bestKey !== null) label = bestKey;
      }
      if (label === null && legend) {
        var rounded = String(Math.round(Number(a.score)));
        if (Object.prototype.hasOwnProperty.call(legend, rounded)) label = rounded;
      }
      if (label !== null && legend && Object.prototype.hasOwnProperty.call(legend, label)) {
        label = legend[label];
      } else if (label !== null) {
        label = "level " + label;
      }
      var shown = label ? label + "（" + a.score + "）" : String(a.score);
      return { value: shown, confidence: typeof a.confidence === "number" ? a.confidence : null, legend: legend };
    }
    return { value: "—", confidence: typeof a.confidence === "number" ? a.confidence : null, legend: null };
  }

  /** One answer row: the question name, its decided value, and the confidence bar. */
  function AnswerRow(props) {
    var a = props.answer || {};
    var read = readAnswer(a);
    var conf = read.confidence;
    var pct = conf == null ? 0 : Math.max(0, Math.min(1, conf));
    return h("div", { className: "djev-ans" },
      h("div", { className: "djev-ansTop" },
        h("span", { className: "djev-ansName" }, props.name),
        h("span", { className: "djev-ansVal" }, read.value),
        conf == null ? null : h("span", { className: "djev-ansConf" },
          "置信度 " + Math.round(pct * 100) + "%")),
      conf == null ? null : h("div", { className: "djev-bar", role: "img",
        "aria-label": "confidence " + Math.round(pct * 100) + "%" },
        h("div", { className: "djev-barFill" + toneFor(conf), style: { width: (pct * 100) + "%" } })),
      a.reasoning || a.reason ? h("p", { className: "djev-ansWhy" },
        String(a.reasoning || a.reason).slice(0, 400)) : null);
  }

  /** Round a 0..1 ratio to a whole percentage, or null when unusable. */
  function pct(ratio) {
    return typeof ratio === "number" && isFinite(ratio) ? Math.round(Math.max(0, Math.min(1, ratio)) * 100) : null;
  }

  /** One labelled figure on a board view (overview / guard / verify). */
  function Stat(props) {
    return h("div", { className: "djev-stat" },
      h("span", { className: "djev-statVal" }, props.value),
      h("span", { className: "djev-statLabel" }, props.label));
  }

  /**
   * Rebuild the wire answer shape from a persisted presentation answer.
   *
   * presentationMeta stores the decided value in a tool-agnostic form
   * (noul -> the yes-probability, choice -> the chosen option, score -> the
   * number). Decoding it back into the wire shape lets both paths share
   * readAnswer/AnswerRow, so the meta card and the legacy text card can never
   * disagree about what a decision means.
   */
  function metaAnswerToWire(a) {
    if (!a || typeof a !== "object") return a;
    if (a.type === "noul" && typeof a.value === "number") return { noul: a.value };
    if (a.type === "choice") return { choice: a.value, confidence: a.confidence, probabilities: a.probabilities };
    if (a.type === "score") return { score: a.value, confidence: a.confidence, legend: a.legend, probabilities: a.probabilities };
    return Object.assign({}, a);
  }

  /** jev_decision: one row per question with its decided value and confidence. */
  function DecisionBody(props) {
    var answers = props.answers || {};
    var names = Object.keys(answers);
    if (names.length === 0) return null;
    return h("div", null, names.map(function (n) {
      return h(AnswerRow, { key: n, name: n, answer: metaAnswerToWire(answers[n]) });
    }));
  }
  /** jev_overview: status chips, aggregate stats, and the recent-activity feed. */
  function OverviewBody(props) {
    var m = props.meta || {};
    var st = m.status || {};
    var sum = m.summary || {};
    var recent = (m.recent || []).slice().reverse();
    var guards = (m.guards || []).slice().reverse();
    return h("div", null,
      h("div", { className: "djev-chips" },
        h("span", { className: "djev-chip" }, "模型 " + (st.model || "—")),
        h("span", { className: "djev-chip " + (st.keyConfigured ? "djev-chipOk" : "djev-chipWarn") },
          st.keyConfigured ? "API Key 已配置" : "API Key 未配置"),
        h("span", { className: "djev-chip " + (st.guardActive ? "djev-chipOk" : "djev-chipWarn") },
          st.guardActive ? "自动护栏已启用" : "自动护栏未启用"),
        st.denyThreshold == null ? null : h("span", { className: "djev-chip" }, "拦截阈值 " + st.denyThreshold)),
      h("div", { className: "djev-stats" },
        h(Stat, { key: "calls", value: sum.calls, label: "次判定" }),
        h(Stat, { key: "verifies", value: sum.verifies, label: "次实测" }),
        h(Stat, { key: "deny", value: sum.guardDenials, label: "次拦截" }),
        h(Stat, { key: "adv", value: sum.guardAdvisories, label: "次提示" }),
        h(Stat, { key: "med", value: sum.medianLatencyMs == null ? "—" : sum.medianLatencyMs + " ms", label: "中位延迟" }),
        h(Stat, { key: "avg", value: sum.avgLatencyMs == null ? "—" : sum.avgLatencyMs + " ms", label: "平均延迟" }),
        h(Stat, { key: "conf", value: sum.avgConfidence == null ? "—" : pct(sum.avgConfidence) + "%", label: "平均置信度" }),
        h(Stat, { key: "tok", value: sum.totalInputTokens, label: "input tokens" }),
        h(Stat, { key: "cost", value: "$" + Number(sum.totalCostUs || 0).toFixed(6), label: "累计成本" })),
      Object.keys(sum.typeCounts || {}).length
        ? h("div", { className: "djev-chips" },
            h("span", { className: "djev-chip" }, "问题类型"),
            Object.keys(sum.typeCounts).map(function (k) {
              return h("span", { key: "t" + k, className: "djev-chip" }, k + " ×" + sum.typeCounts[k]);
            }))
        : null,
      m.usage && !m.usage.error
        ? h("div", { className: "djev-chips" },
            h("span", { className: "djev-chip " + (m.usage.status === "ok" ? "djev-chipOk" : "djev-chipWarn") },
              "额度 " + (m.usage.status || "ok")),
            h("span", { className: "djev-chip" },
              "今日 " + (((m.usage.used || {}).dailyCalls) || 0) + " 次"
                + (m.usage.limits && m.usage.limits.dailyCalls ? " / " + m.usage.limits.dailyCalls : "")),
            h("span", { className: "djev-chip" }, "今日 $" + Number(((m.usage.used || {}).dailyCostUsd) || 0).toFixed(6)),
            h("span", { className: "djev-chip" }, m.usage.enforce ? "超额即停止调用" : "仅展示（不拦截）"))
        : null,
      recent.length ? h("p", { className: "djev-ansWhy" }, "最近调用（新→旧）") : null,
      recent.map(function (e, i) {
        return h("div", { key: "r" + i, className: "djev-recent" },
          h("span", { className: "djev-tvDot " + (e.kind === "guard" ? "djev-tvDotErr" : "djev-tvDotOk") }),
          h("span", { className: "djev-recentMain" },
            e.kind === "decision"
              ? (e.questions || []).map(function (q) {
                  return q.name + "=" + (q.value == null ? "—" : q.value)
                    + (typeof q.confidence === "number" ? "（" + pct(q.confidence) + "%）" : "");
                }).join("、")
              : e.kind === "guard" ? (e.action + " · " + (e.detail || "")) : (e.report || "")),
          e.ts ? h("span", { className: "djev-recentTs" }, String(e.ts).slice(11, 19)) : null);
      }),
      guards.length ? h("p", { className: "djev-ansWhy" }, "护栏事件（新→旧）") : null,
      guards.map(function (g, i) {
        return h("div", { key: "g" + i, className: "djev-recent" },
          h("span", { className: "djev-tvDot djev-tvDotErr" }),
          h("span", { className: "djev-recentMain" }, (g.action || "?") + " · " + (g.detail || "")),
          g.ts ? h("span", { className: "djev-recentTs" }, String(g.ts).slice(11, 19)) : null);
      }));
  }

  /** jev_guard_status: whether the guard is armed, and what it has done. */
  function GuardBody(props) {
    var m = props.meta || {};
    var s = m.safety || {};
    var l = m.loop || {};
    return h("div", null,
      h("div", { className: "djev-chips" },
        h("span", { className: "djev-chip " + (m.enabled ? "djev-chipOk" : "djev-chipWarn") },
          m.enabled ? "护栏运行中" : "护栏未启用"),
        h("span", { className: "djev-chip" }, "拦截阈值 " + (m.denyThreshold == null ? "—" : m.denyThreshold)),
        h("span", { className: "djev-chip" }, "本会话剩余预算 " + (m.budgetRemaining == null ? "—" : m.budgetRemaining))),
      h("div", { className: "djev-stats" },
        h(Stat, { key: "checks", value: s.checks, label: "次安全判定" }),
        h(Stat, { key: "jev", value: s.jevCalls, label: "次 Jev 调用" }),
        h(Stat, { key: "denied", value: s.denied, label: "次拦截" }),
        h(Stat, { key: "det", value: s.deterministicDenied, label: "次规则拦截" }),
        h(Stat, { key: "audit", value: s.auditCalls, label: "次执行审计" }),
        h(Stat, { key: "loop", value: l.checks, label: "次循环检查" }),
        h(Stat, { key: "injected", value: l.injected, label: "次停滞提示" })),
      (m.tools || []).length
        ? h("p", { className: "djev-ansWhy" }, "受护栏工具：" + m.tools.join("、"))
        : h("p", { className: "djev-ansWhy" }, "受护栏工具：（未武装 — 检查 autoGuard.enabled 与工具名清单）"),
      s.lastSeenTool ? h("p", { className: "djev-ansWhy" }, "最近工具：" + s.lastSeenTool) : null,
      h("p", { className: "djev-tvFoot" },
        h("span", null, m.enabled ? "每次高风险调用都先经 Jev 判定，记录可审计" : "启用 autoGuard 后，高风险调用会先经 Jev 判定")));
  }
  /** jev_verify: the measured benchmark numbers, or an honest "not run". */
  function VerifyBody(props) {
    var m = props.meta || {};
    if (m.verified !== true) {
      return h("p", { className: "djev-tvState" }, m.reason || "验证未运行 — 未配置 API Key，不伪造结果。");
    }
    var failures = m.failures || [];
    return h("div", null,
      h("div", { className: "djev-chips" },
        h("span", { className: "djev-chip djev-chipOk" }, "实测数据"),
        h("span", { className: "djev-chip" }, "模型 " + (m.model || "—")),
        h("span", { className: "djev-chip" }, m.questionCount + " 题 / " + m.caseCount + " 用例")),
      h("div", { className: "djev-stats" },
        h(Stat, { key: "acc", value: m.accuracy == null ? "—" : pct(m.accuracy) + "%", label: "准确率" }),
        h(Stat, { key: "ok", value: m.correct + "/" + m.questionCount, label: "答对" }),
        h(Stat, { key: "hc", value: m.highConfidenceAccuracy == null ? "—" : pct(m.highConfidenceAccuracy) + "%", label: "高置信准确率" }),
        h(Stat, { key: "med", value: m.medianMs + " ms", label: "中位延迟" }),
        h(Stat, { key: "p95", value: m.p95Ms + " ms", label: "p95 延迟" }),
        h(Stat, { key: "tok", value: m.inputTokens, label: "input tokens" }),
        h(Stat, { key: "cost", value: m.estimatedUsd == null ? "—" : "$" + Number(m.estimatedUsd).toFixed(6), label: "成本" })),
      failures.length ? h("p", { className: "djev-ansWhy" }, "误判用例：") : null,
      failures.map(function (f, i) {
        return h("p", { key: "f" + i, className: "djev-tvState" },
          (f.caseId ? f.caseId + "/" : "") + f.question + "：期望 " + JSON.stringify(f.expected)
            + "，实得 " + JSON.stringify(f.actual)
            + (f.confidence == null ? "" : "（置信度 " + pct(f.confidence) + "%）"));
      }),
      m.ranAt ? h("p", { className: "djev-tvFoot" }, h("span", null, "实测时间 " + m.ranAt)) : null);
  }
  /** jev_choose: ranked candidate table with the recommended pick highlighted. */
  function ChooseBody(props) {
    var m = props.meta || {};
    var ranking = m.ranking || [];
    var rows = ranking.map(function (r) {
      return h("tr", { key: r.index, className: r.index === m.recommended ? "djev-rowRec" : null },
        h("td", { className: "djev-tdIdx" }, "#" + r.index),
        h("td", { className: "djev-tdLabel" }, r.label),
        h("td", null, r.fit == null ? "—" : r.fit + "/3"),
        h("td", null, r.risk == null ? "—" : Math.round(r.risk * 100) + "%"),
        h("td", null, r.composite == null ? "—" : Math.round(r.composite * 100) + "%"),
        h("td", null, r.confidence == null ? "—" : pct(r.confidence) + "%"));
    });
    var rec = m.recommended == null ? null : (ranking[m.recommended] || null);
    return h("div", null,
      ranking.length
        ? h("table", { className: "djev-table" },
            h("thead", null, h("tr", null,
              h("th", null, "#"), h("th", null, "候选方案"),
              h("th", null, "契合"), h("th", null, "风险"),
              h("th", null, "综合"), h("th", null, "置信"))),
            h("tbody", null, rows))
        : h("p", { className: "djev-tvState" }, m.reason || "（无评分数据）"),
      rec ? h("p", { className: "djev-noteChoose" },
          "推荐：#" + rec.index + " " + rec.label + " — Jev 只做特征打分，最终判断由你综合做出")
        : null,
      h("p", { className: "djev-tvFoot" },
        h("span", null, (m.optionCount || 0) + " 个候选"),
        h("span", null, "结构化结果（presentationMeta）")));
  }
  /**
   * jev_usage: what THIS instance really spent, against budgets the user set
   * LOCALLY. TypeSafe exposes no balance endpoint (every /v1/usage-like path
   * answers 404), so the panel must never imply it knows the provider-side
   * balance: it reports measured usage and repeats the honest note.
   */
  function UsageBody(props) {
    var m = props.meta || {};
    var used = m.used || {};
    var lim = m.limits || {};
    var pc = m.percent || {};
    var today = m.today || {};
    var hist = m.history || [];
    var proj = m.projection || {};
    var st = m.status || "ok";
    var warnAt = m.warnAtPercent == null ? 80 : m.warnAtPercent;
    function money(v) { return "$" + (Number(v) || 0).toFixed(6); }
    function dur(ms) {
      if (ms == null || ms <= 0) return "—";
      var mins = Math.round(ms / 60000);
      if (mins < 60) return mins + " 分";
      return Math.floor(mins / 60) + " 小时 " + (mins % 60) + " 分";
    }
    function limitText(n, render) { return n == null ? "未设上限" : render(n); }
    function meter(label, text, percent) {
      var p = percent == null ? null : percent;
      var cls = p == null ? "djev-barOk" : p >= 100 ? "djev-barBad" : p >= warnAt ? "djev-barWarn" : "djev-barOk";
      return h("div", { key: label, style: { padding: "2px 0" } },
        h("div", { className: "djev-ansWhy" },
          label + "：" + text + (p == null ? "" : "（" + Math.round(p) + "%）")),
        h("div", { className: "djev-bar" },
          h("div", { className: "djev-barFill " + cls,
            style: { width: String(Math.min(100, Math.max(0, p == null ? 0 : p))) + "%" } })));
    }
    var spark = "";
    if (hist.length) {
      var max = 0;
      for (var i = 0; i < hist.length; i++) max = Math.max(max, hist[i].calls || 0);
      var glyphs = "▁▂▃▄▅▆▇█";
      for (var j = 0; j < hist.length; j++) {
        var v = hist[j].calls || 0;
        var idx = max <= 0 ? 0 : Math.min(glyphs.length - 1, Math.round((v / max) * (glyphs.length - 1)));
        spark += glyphs.charAt(idx);
      }
    }
    var byTool = Object.keys(m.byTool || {});
    return h("div", null,
      h("div", { className: "djev-chips" },
        h("span", { className: "djev-chip " + (m.enabled === false ? "djev-chipWarn" : st === "ok" ? "djev-chipOk" : "djev-chipWarn") },
          m.enabled === false ? "额度面板未启用" : "额度状态 " + st),
        h("span", { className: "djev-chip" }, "告警阈值 " + warnAt + "%"),
        h("span", { className: "djev-chip" }, "至本日重置 " + dur(m.resetInMs)),
        h("span", { className: "djev-chip " + (m.enforce ? "djev-chipWarn" : "") },
          m.enforce ? "超额即停止调用" : "仅展示（不拦截）")),
      h("div", { className: "djev-stats" },
        m.balance && m.balance.declaredUsd
          ? h(Stat, { key: "rem", value: money(Math.max(0, m.balance.remainingUsd)), label: "剩余（自报 $" + Number(m.balance.declaredUsd).toFixed(2) + " - 实测）" })
          : null,
        h(Stat, { key: "dc", value: String(used.dailyCalls || 0), label: "今日调用" + (lim.dailyCalls == null ? "" : " / " + lim.dailyCalls) }),
        h(Stat, { key: "dcc", value: money(used.dailyCostUsd), label: "今日成本" + (lim.dailyCostUsd == null ? "" : " / " + money(lim.dailyCostUsd)) }),
        h(Stat, { key: "sc", value: String(used.sessionCalls || 0), label: "本实例调用" + (lim.sessionCalls == null ? "" : " / " + lim.sessionCalls) }),
        h(Stat, { key: "tin", value: String(today.inputTokens || 0), label: "今日 input tokens" }),
        h(Stat, { key: "tout", value: String(today.outputTokens || 0), label: "今日 output tokens" }),
        h(Stat, { key: "med", value: today.medianLatencyMs == null ? "—" : today.medianLatencyMs + " ms", label: "今日中位延迟" }),
        h(Stat, { key: "p95", value: today.p95LatencyMs == null ? "—" : today.p95LatencyMs + " ms", label: "今日 p95" }),
        h(Stat, { key: "proj", value: proj.projectedDailyCalls == null ? "—" : String(proj.projectedDailyCalls), label: "全天预计调用" })),
      meter("每日调用", (used.dailyCalls || 0) + " / " + limitText(lim.dailyCalls, String), lim.dailyCalls ? pc.dailyCalls : null),
      meter("每日成本", money(used.dailyCostUsd) + " / " + limitText(lim.dailyCostUsd, money), lim.dailyCostUsd ? pc.dailyCostUsd : null),
      meter("本实例调用", (used.sessionCalls || 0) + " / " + limitText(lim.sessionCalls, String), lim.sessionCalls ? pc.sessionCalls : null),
      proj.hoursToDailyLimit == null ? null
        : h("p", { className: "djev-ansWhy" },
            "按当前节奏（约 " + (proj.callsPerHour || 0) + " 次/小时）预计 " + proj.hoursToDailyLimit + " 小时后触达每日上限。"),
      spark ? h("p", { className: "djev-tvState" }, "近 " + hist.length + " 天每日调用：" + spark) : null,
      byTool.length
        ? h("div", { className: "djev-chips" },
            h("span", { className: "djev-chip" }, "今日按工具"),
            byTool.map(function (k) {
              return h("span", { key: "b" + k, className: "djev-chip" }, k + " ×" + m.byTool[k]);
            }))
        : null,
      m.provider && m.provider.note ? h("p", { className: "djev-ansWhy" }, m.provider.note) : null,
      h("p", { className: "djev-tvFoot" },
        h("span", null, m.persistence && m.persistence.enabled ? "本地历史：" + (m.persistence.file || "jev-usage.json") : "仅内存统计（重启归零）"),
        h("span", null, "本机实测 + 本地自设额度，非供应商余额")));
  }
  /**
   * The inline view for one Jev tool call.
   *
   * Two ways in, one shape out:
   *   1. Preferred — block.meta, the tool's own presentation payload persisted
   *      on tool/result (dsh-tools ToolResult.meta). It is already structured,
   *      so the card renders without re-parsing anything.
   *   2. Legacy — hosts without presentationMeta only carry the human-readable
   *      render text; that path parses it as JSON when it can.
   *
   * Running calls show what was asked; settled calls show real figures.
   */
  function JevToolView(props) {
    var block = props.block || {};
    var isResult = block.kind === "tool-result";
    var running = !isResult;
    var isError = !!(isResult && block.isError);
    var toolName = props.toolName || (block.call && block.call.toolName) || block.name || "";

    // Running calls carry argsRaw on the block itself; settled ones nest it
    // under block.call (backfilled from the in-window tool/call).
    var argsRaw = (block.call && block.call.argsRaw) || block.argsRaw || "";
    var args = parseJSON(argsRaw) || {};
    // The tool's wire schema takes `questions` as an ARRAY of {name,type,...}
    // (the host converts it to the API's dictionary form), so normalize both
    // shapes here and keep the question name alongside each entry.
    var questions = [];
    var rawQuestions = args.questions;
    if (Array.isArray(rawQuestions)) {
      questions = rawQuestions.filter(function (q) { return q && typeof q === "object"; });
    } else if (rawQuestions && typeof rawQuestions === "object") {
      Object.keys(rawQuestions).forEach(function (k) {
        var q = rawQuestions[k];
        if (q && typeof q === "object") questions.push(Object.assign({ name: k }, q));
      });
    }
    var state = typeof args.state === "string" ? args.state : "";
    var optTexts = Array.isArray(args.options) ? args.options.filter(function (t) { return typeof t === "string"; }) : [];
    var optCount = optTexts.length;
    var optContext = typeof args.context === "string" ? args.context : "";

    var resultText = isResult ? contentText(block.content) : "";
    // Preferred structured path (see the header comment).
    var view = isResult && block.meta && typeof block.meta === "object" && typeof block.meta.kind === "string"
      ? block.meta : null;
    var payload = parseJSON(resultText);
    var answers = view && view.kind === "decision" && view.answers ? view.answers
      : payload && payload.answers ? payload.answers : null;
    var answerNames = answers ? Object.keys(answers) : [];
    var kind = view ? view.kind : answerNames.length > 0 ? "decision" : "text";
    var sum = view && view.summary ? view.summary : {};

    // `__forceOpen` is a test-only escape hatch: the offline render tests mount
    // this view as static markup, where click state cannot be driven. It never
    // affects the shipped behaviour (the slot passes no such prop).
    var [open, setOpen] = useState(props.__forceOpen === true);
    var [showState, setShowState] = useState(false);

    var dot = running ? " djev-tvDotRun" : isError ? " djev-tvDotErr" : " djev-tvDotOk";
    var label = running
      ? (toolName === "jev_batch" ? "Jev 批量判定中…" : toolName === "jev_choose" ? "Jev 方案选型中…" : toolName === "jev_verify" ? "Jev 实测中…" : toolName === "jev_overview" ? "读取 Jev 总览…"
        : toolName === "jev_guard_status" ? "读取护栏状态…" : toolName === "jev_usage" ? "读取 Jev 额度…" : "Jev 判定中…")
      : isError ? "Jev 调用失败"
      : kind === "overview" ? "Jev 调用总览"
      : kind === "guard" ? "Jev 护栏状态"
      : kind === "verify" ? "Jev 实测验证"
      : kind === "usage" ? "Jev 使用额度"
      : kind === "choose" ? "Jev 方案选型"
      : kind === "batch" ? "Jev 批量判定"
      : "Jev 判定完成";

    // Header chips: the numbers that matter for this kind of call.
    var chips = [];
    if (running) {
      // Only jev_decision/jev_choose submit work items; showing "0 个问题" for
      // jev_overview / jev_guard_status / jev_verify was pure noise.
      if (toolName === "jev_choose") chips.push(optCount ? optCount + " 个候选" : "方案选型中");
      else if (toolName === "jev_decision") chips.push(questions.length ? questions.length + " 个问题" : "问题提交中");
    }
    else if (kind === "decision") {
      var ms = view ? view.latencyMs : payload && payload.latencyMs;
      var cost = view ? view.estimatedCostUs : payload && payload.estimatedCostUs;
      var model = view ? view.model : payload && payload.model;
      if (typeof ms === "number") chips.push(Math.round(ms) + " ms");
      if (typeof cost === "number") chips.push("$" + cost.toFixed(6));
      if (model) chips.push(String(model));
    } else if (kind === "choose") {
      var ms2 = view ? view.latencyMs : payload && payload.latencyMs;
      var cost2 = view ? view.estimatedCostUs : payload && payload.estimatedCostUs;
      var model2 = view ? view.model : payload && payload.model;
      if (typeof ms2 === "number") chips.push(Math.round(ms2) + " ms");
      if (typeof cost2 === "number") chips.push("$" + cost2.toFixed(6));
      if (model2) chips.push(String(model2));
    } else if (kind === "batch") {
      var bMs = view ? view.latencyMs : payload && payload.latencyMs;
      var bCost = view ? view.estimatedCostUs : payload && payload.estimatedCostUs;
      var bModel = view ? view.model : payload && payload.model;
      if (view && view.itemCount) chips.push(view.itemCount + " 条 x " + (view.questionCount || 0) + " 问");
      if (view && view.failed) chips.push(view.failed + " 条失败");
      if (typeof bMs === "number") chips.push(Math.round(bMs) + " ms");
      if (typeof bCost === "number") chips.push("$" + bCost.toFixed(6));
      if (bModel) chips.push(String(bModel));
    } else if (kind === "overview") {
      chips.push(sum.calls + " 次判定");
      if (sum.guardDenials) chips.push(sum.guardDenials + " 次拦截");
      chips.push("$" + Number(sum.totalCostUs || 0).toFixed(6));
    } else if (kind === "guard") {
      chips.push(view.enabled ? "已启用" : "未启用");
      if (view.denyThreshold != null) chips.push("阈值 " + view.denyThreshold);
    } else if (kind === "verify") {
      chips.push(view.verified === true ? "实测准确率 " + (view.accuracy == null ? "—" : pct(view.accuracy) + "%") : "未运行");
    } else if (kind === "usage") {
      var uUsed = view.used || {};
      chips.push("额度 " + (view.enabled === false ? "未启用" : view.status || "ok"));
      chips.push("今日 " + (uUsed.dailyCalls || 0) + " 次");
      chips.push("$" + Number(uUsed.dailyCostUsd || 0).toFixed(6));
      if (view.enforce) chips.push("超额即停止");
    }

    return h("div", { className: "djev-tv", "data-dsh-jev-toolview": "1", "data-dsh-jev-kind": kind },
      h("button", {
        type: "button", className: "djev-tvHead", "aria-expanded": open,
        onClick: function () { setOpen(!open); },
      },
        h("span", { className: "djev-tvDot" + dot }),
        h("span", { className: "djev-tvTitle" }, label),
        chips.length ? h("span", { className: "djev-tvMeta" }, chips.join(" · ")) : null,
        h(Chevron, { open: open })),
      open ? h("div", { className: "djev-tvBody" },
        kind === "decision" && state
          ? h("div", null,
              h("p", { className: "djev-ansWhy" },
                "判定输入" + (state.length > 90 ? "（前 90 字）" : "")),
              h("p", { className: "djev-tvState" },
                showState ? state : state.slice(0, 90) + (state.length > 90 ? "…" : "")),
              state.length > 90
                ? h("button", {
                    type: "button", className: "djev-discard",
                    style: { padding: "2px 10px", fontSize: "12px" },
                    onClick: function () { setShowState(!showState); },
                  }, showState ? "收起" : "展开全文")
                : null)
          : null,

        // C5: the ranking table only showed 60-char labels, and the context that
        // produced them was never rendered — a model-facing decision was not
        // auditable from the UI. Show what was actually submitted.
        kind === "choose" && (optContext || optTexts.length)
          ? h("div", null,
              optContext
                ? h("div", null,
                    h("p", { className: "djev-ansWhy" }, "选型背景"),
                    h("p", { className: "djev-tvState" }, optContext))
                : null,
              optTexts.length
                ? h("div", null,
                    h("p", { className: "djev-ansWhy" }, "候选方案（提交原文）"),
                    optTexts.map(function (t, i) {
                      return h("p", { key: "o" + i, className: "djev-tvState" }, "#" + (i + 1) + " " + t);
                    }))
                : null)
          : null,

        running
          ? h("p", { className: "djev-ansWhy" },
              questions.length
                ? "已提交 " + questions.length + " 个问题："
                  + questions.map(function (q) { return q && q.name; }).filter(Boolean).join("、")
                : "等待 Jev 返回…")
          : null,

        isError ? h("p", { className: "djev-tvState" }, resultText || "（无错误详情）") : null,

        !running && !isError && kind === "overview" ? h(OverviewBody, { meta: view }) : null,
        !running && !isError && kind === "guard" ? h(GuardBody, { meta: view }) : null,
        !running && !isError && kind === "verify" ? h(VerifyBody, { meta: view }) : null,
        !running && !isError && kind === "usage" ? h(UsageBody, { meta: view }) : null,
        !running && !isError && kind === "decision" ? h(DecisionBody, { answers: answers }) : null,
        !running && !isError && kind === "choose" ? h(ChooseBody, { meta: view }) : null,

        // 0.8.5 jev_batch: show the actual table the tool produced. The model
        // gets the markdown, but a batch is the one result a human wants to
        // scan — and a failed row must be visible as failed, not blank.
        !running && !isError && kind === "batch" && view && Array.isArray(view.columns)
          ? h("div", null,
              h("p", { className: "djev-ansWhy" },
                view.itemCount + " 条 x " + view.questionCount + " 问"
                  + (view.failed ? "（" + view.failed + " 条失败）" : "")
                  + (view.endpoint ? " · " + view.endpoint : "")),
              h("table", { style: { borderCollapse: "collapse", width: "100%", fontSize: "12px" } },
                h("thead", null,
                  h("tr", null,
                    h("th", { style: { textAlign: "left", padding: "4px 6px", borderBottom: "1px solid var(--dsh-border, #ddd)" } }, "#"),
                    h("th", { style: { textAlign: "left", padding: "4px 6px", borderBottom: "1px solid var(--dsh-border, #ddd)" } }, "文本"),
                    view.columns.map(function (c, i) {
                      return h("th", { key: "c" + i, style: { textAlign: "left", padding: "4px 6px", borderBottom: "1px solid var(--dsh-border, #ddd)" } },
                        c.name + " (" + c.type + ")");
                    }))),
                h("tbody", null, view.rows.map(function (row, i) {
                  return h("tr", { key: "r" + i },
                    h("td", { style: { padding: "4px 6px", opacity: 0.6 } }, String(row.index)),
                    h("td", { style: { padding: "4px 6px" }, title: row.label },
                      row.label.length > 40 ? row.label.slice(0, 40) + "…" : row.label),
                    (row.cells || []).map(function (cell, j) {
                      return h("td", { key: "v" + j, style: { padding: "4px 6px", color: cell === "失败" ? "#c0392b" : "inherit" } }, cell);
                    }));
                }))),
              view.failed
                ? h("div", null, view.rows.filter(function (r) { return r.error; }).map(function (r, i) {
                    return h("p", { key: "e" + i, className: "djev-tvState" }, "失败 #" + r.index + " " + r.label + " — " + r.error);
                  }))
                : null)
          : null,

        !running && !isError && kind === "decision" && answerNames.length === 0 && questions.length > 0
          ? h("div", null, questions.map(function (q, i) {
              return h("p", { key: i, className: "djev-ansWhy" },
                (q && q.name ? q.name + " — " : "") + (q && q.instructions ? q.instructions : ""));
            }))
          : null,

        !running && !isError && kind === "text"
          ? h("p", { className: "djev-tvState" }, resultText.slice(0, 1200) || "（无输出）")
          : null,

        !running && !isError && (kind === "decision" || kind === "choose")
          ? h("p", { className: "djev-tvFoot" },
              h("span", null, ((view && view.inputTokens)
                || (payload && payload.usage && payload.usage.input_tokens) || 0) + " input tokens"),
              h("span", null, view ? "结构化结果（presentationMeta）" : "真实 API 调用，可审计"))
          : null)
        : null);
  }
  /**
   * Register the legacy plugin-configuration card.
   *
   * The caller supplies the bound scope because the service is requested
   * conditionally (see apply): dsh >= 0.1.7 ships no `settingsScope` and no
   * `settings.plugin.item` slot, so this card is a no-op there.
   */
  function registerCard(ctx, scope) {
    ctx.slots.inject("settings.plugin.item", function* () {
      yield ctx.slots.register(
        {
          name: "settings.plugin.item",
          key: NS,
          // No `hooks` face: hook sources must be observable objects
          // ({ getSnapshot, subscribe }); a primitive here makes the renderer's
          // observableHook throw "Invalid value used as weak map key" and the
          // whole entry dies before the card is painted. The card reads its
          // config through its own settingsScope binding instead.
          inject: function () { return {}; },
        },
        function JevSlot() {
          return h(JevCard, { scope: scope });
        },
      );
    });
  }

  /* ------------------------------------------------------------------ *
   * Composer usage pill (0.8.2).                                        *
   *                                                                     *
   * A compact always-on readout next to the send button, modelled on   *
   * dsh-opencode-go usage pill: it polls one read-only JSON route the   *
   * server half registers, shows today's calls/cost and the local       *
   * quota meters, and expands into a small popover. Every failure path  *
   * (no route, 401, bad JSON, no fetch) degrades to a quiet label.      *
   * ------------------------------------------------------------------ */

  /** Route candidates, tried in order; the second is the full dashboard API. */
  var PILL_ROUTES = ["/jev/api/usage", "/jev/api"];
  // 0.8.5: 20s (was 60s) so a fresh call shows up in the pill while the user is
  // still looking at it — the 60s tick looked like a broken counter.
  var PILL_REFRESH_MS = 20000;

  var EMPTY_PILL_STATE = { pill: null, error: "", at: 0, open: false, busy: false };

  /** Accept either the pill projection or a raw usage snapshot from jev_usage. */
  function pillFromRaw(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.kind === "jev-usage-pill") {
      var passthrough = Object.assign({}, raw);
      if (passthrough.budgetConfigured == null) passthrough.budgetConfigured = pillHasBudget({ limits: passthrough.limits });
      if (!passthrough.all) passthrough.all = { calls: Number(passthrough.allCalls) || 0, costUs: Number(passthrough.allCostUs) || 0 };
      return passthrough;
    }
    var snap = raw.usage && typeof raw.usage === "object" ? raw.usage : raw;
    if (!snap || typeof snap !== "object" || !snap.quota) return null;
    var q = snap.quota || {};
    var win = snap.windows || {};
    var today = win.today || {};
    var session = win.session || null;
    return {
      kind: "jev-usage-pill",
      ok: true,
      asOf: snap.asOf || new Date().toISOString(),
      status: q.status || "ok",
      budgetConfigured: pillHasBudget(q),
      all: { calls: (win.all && win.all.calls) || 0, costUs: (win.all && win.all.costUs) || 0 },
      enabled: q.enabled !== false,
      enforce: q.enforce === true,
      warnAtPercent: q.warnAtPercent == null ? 80 : q.warnAtPercent,
      resetInMs: q.resetInMs == null ? null : q.resetInMs,
      limits: q.limits || {},
      used: q.used || {},
      percent: q.percent || {},
      balance: q.balance || null,
      persistence: snap.persistence || null,
      projection: q.projection || null,
      today: {
        calls: today.calls || 0,
        costUs: today.costUs || 0,
        inputTokens: today.inputTokens || 0,
        outputTokens: today.outputTokens || 0,
        medianLatencyMs: today.medianLatencyMs == null ? null : today.medianLatencyMs,
        p95LatencyMs: today.p95LatencyMs == null ? null : today.p95LatencyMs,
        guards: today.guards || { denied: 0, advised: 0 }
      },
      byTool: today.byTool || {},
      session: session ? { calls: session.calls || 0, since: session.since || null } : null,
      history: (snap.history || []).map(function (row) { return { day: row && row.day, calls: (row && row.calls) || 0 }; })
    };
  }

  /**
   * True only when the user configured at least one LOCAL budget. TypeSafe is a
   * metered API with no balance endpoint: without a local budget there is no
   * quota to be "normal", no percentage to fill and nothing to reset — so the
   * panel must not imply any of that.
   */
  function pillHasBudget(q) {
    try {
      if (q && q.budgetConfigured === true) return true;
      var lim = (q && q.limits) || {};
      return lim.dailyCalls != null || lim.dailyCostUsd != null || lim.sessionCalls != null;
    } catch (e) { return false; }
  }

  function pillMoney(usd) {
    var n = Number(usd) || 0;
    return n >= 0.01 ? "$" + n.toFixed(4) : "$" + n.toFixed(6);
  }

  function pillDur(ms) {
    var n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return "-";
    var mins = Math.round(n / 60000);
    if (mins < 60) return mins + " 分钟";
    return Math.floor(mins / 60) + " 小时 " + (mins % 60) + " 分";
  }

  /** One-line label for the collapsed pill. Never empty, never throws. */
  function pillLabel(pill) {
    try {
      if (!pill || pill.ok === false) return "Jev · 额度不可用";
      if (pill.enabled === false) return "Jev · 额度已关闭";
      var today = pill.today || {};
      var calls = Number(today.calls) || 0;
      var cost = Number(today.costUs) || 0;
      // Money first: TypeSafe bills per call, so the cost is the number a user
      // actually wants in the collapsed pill.
      // 0.8.5: a declared balance makes "剩余" the number worth the pixels.
      var bal = pill.balance;
      if (bal && Number(bal.declaredUsd) > 0) {
        var rem = Number(bal.remainingUsd) || 0;
        return "Jev · 剩余 " + (rem > 0 ? pillMoney(rem) : "$0") + " · 今日 " + calls + " 次";
      }
      if (cost > 0) return "Jev · 今日 " + pillMoney(cost) + " · " + calls + " 次";
      return "Jev · 今日 " + calls + " 次";
    } catch (e) {
      return "Jev · 额度不可用";
    }
  }

  function pillTone(pill) {
    if (!pill || pill.ok === false) return "Bad";
    if (pill.enabled === false) return "";
    var pct = pill.percent || {};
    var worst = Math.max(Number(pct.dailyCalls) || 0, Number(pct.dailyCostUsd) || 0, Number(pct.sessionCalls) || 0);
    if (pill.status === "exceeded" || worst >= 100) return "Bad";
    if (pill.status === "warn" || worst >= (Number(pill.warnAtPercent) || 80)) return "Warn";
    return "";
  }

  function pillStatusText(pill) {
    if (pill.status === "exceeded") return "已超额度";
    if (pill.status === "warn") return "接近额度";
    return "额度正常";
  }

  function pillMeter(label, valueText, pct) {
    var p = Number(pct);
    var width = Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : 0;
    var cls = "djev-barFill" + (Number.isFinite(p) && p >= 100 ? " djev-barBad" : Number.isFinite(p) && p >= 80 ? " djev-barWarn" : "");
    return h("div", { className: "djev-pillMeter", key: label },
      h("div", { className: "djev-pillMeterHead" },
        h("span", null, label),
        h("span", null, valueText),
      ),
      h("div", { className: "djev-bar" }, h("div", { className: cls, style: { width: width + "%" } })),
    );
  }

  /** Pure popover body: no hooks, so the offline tests can render it directly. */
  function PillBody(props) {
    var pill = props && props.pill;
    var error = props && props.error;
    if (!pill || pill.ok === false) {
      return h("div", { className: "djev-pillPop" },
        h("div", { className: "djev-pillPopTitle" }, "Jev 本机用量"),
        h("div", { className: "djev-pillPopSub" }, (error || (pill && pill.error) || "暂时读不到本机用量") + "。这里只显示本机实测数据；对话内可用 jev_usage 查看完整面板。"),
      );
    }
    var today = pill.today || {};
    var used = pill.used || {};
    var limits = pill.limits || {};
    var percent = pill.percent || {};
    var session = pill.session || null;
    var guards = today.guards || {};
    var byTool = pill.byTool || {};
    var topTools = Object.keys(byTool).map(function (name) { return { name: name, calls: Number(byTool[name]) || 0 }; })
      .sort(function (a, b) { return b.calls - a.calls; }).slice(0, 3);
    var rows = [];
    var hasBudget = pillHasBudget({ limits: limits, budgetConfigured: pill.budgetConfigured });
    var all = pill.all || {};
    // Money first: TypeSafe bills per call, so cost leads; call counts follow.
    var bal = pill.balance || null;
    var hasBalance = !!(bal && Number(bal.declaredUsd) > 0);
    // Money first: with a declared top-up the remaining money leads, otherwise
    // today's measured cost does. Never a percentage of a budget that is not set.
    if (hasBalance) {
      var rem = Number(bal.remainingUsd) || 0;
      rows.push(h("div", { className: "djev-pillRow djev-pillLead" + (rem <= 0 ? " djev-pillSpent" : ""), key: "rem" },
        h("span", null, rem <= 0 ? "剩余（已用尽）" : "剩余"),
        h("b", null, pillMoney(Math.max(0, rem)))));
      rows.push(h("div", { className: "djev-pillRow", key: "balsrc" },
        h("span", null, "自报 $" + Number(bal.declaredUsd).toFixed(2) + " - 本机实测" + (bal.since ? "（" + bal.since + " 起）" : "")),
        h("b", null, pillMoney(Number(bal.spendUsd) || 0))));
    }
    rows.push(h("div", { className: "djev-pillRow" + (hasBalance ? "" : " djev-pillLead"), key: "cost" },
      h("span", null, "今日成本"),
      h("b", null, pillMoney(Number(today.costUs) || 0))));
    rows.push(h("div", { className: "djev-pillRow", key: "all" },
      h("span", null, pill.persistence && pill.persistence.enabled ? "累计（本机实测）" : "累计（本插件实例）"),
      h("b", null, pillMoney(Number(all.costUs) || 0) + " · " + (Number(all.calls) || 0) + " 次")));
    if (!hasBalance) {
      rows.push(h("div", { className: "djev-pillRow djev-pillMuted", key: "remnone" },
        h("span", null, "剩余"),
        h("b", null, "未自报余额（TypeSafe 无余额接口）")));
    }
    if (!hasBudget) {
      rows.push(h("div", { className: "djev-pillRow", key: "calls" },
        h("span", null, "今日调用"),
        h("b", null, (Number(today.calls) || 0) + " 次")));
    }
    rows.push(h("div", { className: "djev-pillRow", key: "tok" },
      h("span", null, "今日 tokens"),
      h("b", null, (Number(today.inputTokens) || 0) + " 入 / " + (Number(today.outputTokens) || 0) + " 出")));
    rows.push(h("div", { className: "djev-pillRow", key: "lat" },
      h("span", null, "今日判定时延"),
      h("b", null, today.medianLatencyMs == null ? "暂无" : "中位 " + today.medianLatencyMs + " ms")));
    rows.push(h("div", { className: "djev-pillRow", key: "guard" },
      h("span", null, "护栏拦截"),
      h("b", null, (Number(guards.denied) || 0) + " 次")));
    if (session) {
      rows.push(h("div", { className: "djev-pillRow", key: "sess" },
        h("span", null, "本插件实例"),
        h("b", null, (Number(session.calls) || 0) + " 次")));
    }
    if (topTools.length) {
      rows.push(h("div", { className: "djev-pillRow", key: "tools" },
        h("span", null, "按工具"),
        h("b", null, topTools.map(function (t) { return t.name + " " + t.calls; }).join(" · "))));
    }
    if (hasBudget) {
      // A reset countdown only exists for a LOCALLY configured budget; showing
      // one without a budget is the deception the panel must never repeat.
      rows.push(h("div", { className: "djev-pillRow", key: "reset" },
        h("span", null, "本地预算重置"),
        h("b", null, pillDur(pill.resetInMs) + "后")));
    }
    var children = [
      h("div", { className: "djev-pillPopTitle", key: "title" }, hasBudget ? "Jev 本机用量 · " + pillStatusText(pill) : "Jev 本机用量 · 按量计费"),
      h("div", { className: "djev-pillPopSub", key: "sub" },
        hasBudget
          ? (pill.enforce === true ? "本地自设预算，触顶会拦截新的 Jev 调用。" : "本地自设预算，触顶只告警，不拦截调用。")
          : (hasBalance
            ? "剩余 = 你自报的余额 - 本机实测花费（本机账本，非供应商余额；TypeSafe 没有余额接口，数字不会自动更新）。"
            : "直连 TypeSafe 按量计费，本机未设任何上限，只报本机实测用量。TypeSafe 没有余额接口，剩余需在设置里填「自报余额」。")),
    ];
    if (hasBudget) {
      children.push(pillMeter("今日调用（本地自设上限）", (Number(used.dailyCalls) || 0) + (limits.dailyCalls == null ? "" : " / " + limits.dailyCalls), percent.dailyCalls));
      children.push(pillMeter("今日成本（本地自设上限）", pillMoney(used.dailyCostUsd) + (limits.dailyCostUsd == null ? "" : " / $" + Number(limits.dailyCostUsd).toFixed(2)), percent.dailyCostUsd));
      children.push(pillMeter("本实例调用（本地自设上限）", (Number(used.sessionCalls) || 0) + (limits.sessionCalls == null ? "" : " / " + limits.sessionCalls), percent.sessionCalls));
    }
    children.push(h("div", { className: "djev-pillRows", key: "rows" }, rows));
    children.push(h("div", { className: "djev-pillFoot", key: "foot" },
      h("span", null, (props.at ? new Date(props.at).toLocaleTimeString() : "尚未刷新") + " · 本机实测，非账户余额"),
      h("button", { type: "button", className: "djev-pillBtn", onClick: props.onRefresh, disabled: props.busy === true }, props.busy ? "刷新中" : "刷新"),
    ));
    return h("div", { className: "djev-pillPop" }, children);
  }

  /** Poll the read-only usage route; resolves to a pill object or {ok:false}. */
  function fetchPill() {
    if (typeof fetch !== "function") return Promise.resolve({ kind: "jev-usage-pill", ok: false, error: "此环境不支持 fetch" });
    var index = 0;
    function attempt() {
      return fetch(PILL_ROUTES[index], { credentials: "same-origin", headers: { accept: "application/json" } })
        .then(function (res) {
          if (!res || !res.ok) throw new Error("HTTP " + (res && res.status ? res.status : "?"));
          return res.json();
        })
        .then(function (body) {
          var pill = pillFromRaw(body);
          if (!pill) throw new Error("unexpected payload");
          return pill;
        })
        .catch(function (err) {
          index += 1;
          if (index < PILL_ROUTES.length) return attempt();
          return { kind: "jev-usage-pill", ok: false, error: String((err && err.message) || err) };
        });
    }
    return attempt();
  }

  /** The collapsed pill plus its popover. Degrades to a quiet label. */
  function UsagePill() {
    var pair = useState(EMPTY_PILL_STATE);
    var st = (pair && pair[0]) || EMPTY_PILL_STATE;
    var set = pair && typeof pair[1] === "function" ? pair[1] : function () { };
    function patch(next) {
      try {
        set(function (prev) { return Object.assign({}, EMPTY_PILL_STATE, prev || {}, next); });
      } catch (e) { /* read-only stub */ }
    }
    var effect = typeof useEffect === "function" ? useEffect : null;
    if (effect) {
      effect(function () {
        var alive = true;
        function load(busy) {
          patch({ busy: busy === true && true });
          fetchPill().then(function (pill) {
            if (!alive) return;
            patch({ pill: pill, error: pill && pill.ok === false ? pill.error : "", at: Date.now(), busy: false });
          }).catch(function (err) {
            if (!alive) return;
            patch({ pill: null, error: String((err && err.message) || err), at: Date.now(), busy: false });
          });
        }
        load(false);
        var timer = typeof setInterval === "function" ? setInterval(function () { load(true); }, PILL_REFRESH_MS) : null;
        function onVisible() {
          try {
            if (typeof document !== "undefined" && document.visibilityState === "visible") load(true);
          } catch (e) { /* ignore */ }
        }
        if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", onVisible);
        return function () {
          alive = false;
          if (timer && typeof clearInterval === "function") clearInterval(timer);
          if (typeof document !== "undefined" && document.removeEventListener) document.removeEventListener("visibilitychange", onVisible);
        };
      }, []);
    }
    var tone = pillTone(st.pill);
    var wrapRef = typeof useRef === "function" ? useRef(null) : null;
    if (effect) {
      effect(function () {
        if (!st.open) return;
        function onDown(e) {
          try {
            var el = wrapRef && wrapRef.current;
            if (el && e && e.target && el.contains(e.target)) return;
            patch({ open: false });
          } catch (err) { /* ignore */ }
        }
        function onKey(e) {
          try {
            if (e && (e.key === "Escape" || e.keyCode === 27)) patch({ open: false });
          } catch (err) { /* ignore */ }
        }
        if (typeof document !== "undefined" && document.addEventListener) {
          document.addEventListener("mousedown", onDown, true);
          document.addEventListener("keydown", onKey, true);
        }
        return function () {
          if (typeof document !== "undefined" && document.removeEventListener) {
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("keydown", onKey, true);
          }
        };
      }, [st.open]);
    }
    return h("div", { className: "djev-pillWrap", ref: wrapRef },
      h("button", {
        type: "button",
        className: "djev-pill" + (tone ? " djev-pill" + tone : ""),
        title: st.pill ? pillLabel(st.pill) + " · 点击展开" : "Jev 本机用量（未取到数据）",
        onClick: function () { patch({ open: !st.open }); },
      },
        h("span", { className: "djev-pillDot" + (tone ? " djev-pillDot" + tone : "") }),
        h("span", null, pillLabel(st.pill)),
      ),
      st.open ? h(PillBody, {
        pill: st.pill,
        error: st.error,
        at: st.at,
        busy: st.busy,
        onRefresh: function () { patch({ busy: true }); fetchPill().then(function (pill) { patch({ pill: pill, error: pill && pill.ok === false ? pill.error : "", at: Date.now(), busy: false }); }); },
      }) : null,
    );
  }

  /**
   * Mount the pill in the composer's right-hand slot. The slot is declared by
   * dsh-client-ui-conversation; when that package is absent the inject never
   * fires and the rest of the plugin is unaffected.
   */
  function registerUsagePill(ctx) {
    ctx.slots.inject("conversation.input.right", function* () {
      yield ctx.slots.register(
        {
          name: "conversation.input.right",
          id: "jev-usage",
          order: 900,
          inject: function () { return {}; },
        },
        UsagePill,
      );
    });
  }

  /**
  /**
   * Own how Jev's calls render inside a turn. The slot is keyed by wire tool
   * name, so registering the names below takes over exactly those calls and
   * leaves every other tool on the generic row.
   */
  function registerToolViews(ctx) {
    ctx.slots.inject("tool.call.toolview", function* () {
      var names = ["jev_decision", "jev_choose", "jev_batch", "jev_overview", "jev_guard_status", "jev_verify", "jev_usage"];
      for (var i = 0; i < names.length; i++) {
        yield ctx.slots.register(
          {
            name: "tool.call.toolview",
            key: names[i],
            inject: function () { return {}; },
          },
          JevToolView,
        );
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Sidebar dashboard panel.
   *
   * Embeds the existing host-served `/jev/` page directly in a same-origin
   * iframe (single source of truth). Root-relative `<basePath>/` follows
   * whichever port the host binds, and the trailing slash ensures `./api`
   * inside dashboard-page.html resolves to `<basePath>/api`.
   *
   * Visibility follows live config (`dashboard.enabled && dashboard.sidebar`),
   * so switching it off in the plugin settings removes the entry immediately.
   * ------------------------------------------------------------------ */
  var DASH_PANEL_ID = "jev-dashboard";

  function JevDashIcon(props) {
    var size = props && typeof props.size === "number" ? props.size : 18;
    return h(
      "svg",
      {
        width: size, height: size, viewBox: "0 0 16 16", fill: "none",
        stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
      h("path", { d: "M2 13.5h12" }),
      h("path", { d: "M4 13.5V8.5M7 13.5V5.5M10 13.5V9.5M13 13.5V3.5" }),
    );
  }

  /** Same-origin page URL with trailing slash so `./api` resolves to `<basePath>/api`. */
  function dashPageUrl(basePath) {
    var raw = typeof basePath === "string" && basePath.trim() ? basePath.trim() : "/jev";
    var withLead = raw.charAt(0) === "/" ? raw : "/" + raw;
    var trimmed = withLead.replace(/\/+$/, "");
    return (trimmed || "/jev") + "/";
  }

  function JevDashboardPanel(props) {
    var url = props && props.url ? props.url : dashPageUrl();
    var full = !(props && props.full === false);
    var onToggle = props && typeof props.onToggle === "function" ? props.onToggle : null;
    var busy = !!(props && props.busy);
    var toggleLabel = full ? "降级为用量状态页" : "切换到完整看板";
    return h(
      "div",
      { className: "djev-panel" },
      h(
        "div",
        { className: "djev-toolbar" },
        h("span", { className: "djev-toolbarMode" },
          "页面模式：",
          h("strong", null, full ? "完整看板" : "用量状态页")),
        onToggle
          ? h("button", {
            type: "button",
            className: "djev-toolbarBtn",
            disabled: busy,
            title: "写入 dashboard.full，立即生效，无需重启",
            onClick: function () { onToggle(!full); },
          }, busy ? "切换中…" : toggleLabel)
          : null,
        props && props.error
          ? h("span", { className: "djev-toolbarErr" }, String(props.error))
          : null),
      h("iframe", {
        className: "djev-frame",
        // Key on mode: the page must reload when it flips, otherwise the
        // iframe keeps the previously rendered document.
        key: full ? "full" : "status",
        src: url,
        title: "Jev Dashboard",
        referrerPolicy: "no-referrer",
      }),
    );
  }

  /**
   * Keep the sidebar entry in sync with live config, and let the panel flip
   * `/jev/` between the full dashboard and the usage status page.
   *
   * `dashboard.enabled` gates whether the entry exists at all; `dashboard.full`
   * only chooses which page `/jev/` serves, so the entry (and this button) stay
   * reachable in both modes. The server reads both per request, so a click
   * needs neither a reload nor a host restart.
   *
   * Returns a disposer that removes whatever is currently registered.
   */
  function watchDashboardEntry(ctx, registered, mark) {
    var disposers = [];
    var shown = null;
    var registeredPush = registered;
    /** Live config form, resolved before the panel is mounted. */
    var form = null;

    function teardown() {
      for (var i = 0; i < disposers.length; i++) {
        try { disposers[i](); } catch (e) { /* ignore */ }
      }
      disposers = [];
      shown = null;
    }

    function mount(basePath) {
      if (shown === basePath) return;
      teardown();
      shown = basePath;
      var url = dashPageUrl(basePath);
      // Both slots are registered together: the entry is useless without its
      // panel, and the panel is unreachable without the entry.
      try {
        disposers.push(
          ctx.slots.inject("sidebar.panellist", function* () {
            yield ctx.slots.register(
              {
                name: "sidebar.panellist", id: DASH_PANEL_ID, order: 60,
                locale: NS, label: function () { return "Jev 看板"; },
              },
              JevDashIcon,
            );
          }),
        );
      } catch (e) { /* host without the sidebar slot */ }
      try {
        disposers.push(
          ctx.slots.inject("main", function* () {
            yield ctx.slots.register(
              { name: "main", key: DASH_PANEL_ID, locale: NS },
              function JevDashboardSlot() {
                // Re-render trigger only: the mode itself is read from the
                // config snapshot below, at render time, so the first paint is
                // already correct (an effect-only read paints one stale frame).
                var tickState = useState(0);
                var tick = tickState[0];
                var setTick = tickState[1];
                var busyState = useState(false);
                var busy = busyState[0];
                var setBusy = busyState[1];
                var errState = useState("");
                var writeError = errState[0];
                var setWriteError = errState[1];

                var full = true;
                if (form && typeof form.getSnapshot === "function") {
                  try {
                    var snapNow = form.getSnapshot();
                    var dashNow = snapNow && snapNow.status === "ready" && snapNow.value ? snapNow.value.dashboard : null;
                    full = !(dashNow && dashNow.full === false);
                  } catch (e) { /* keep the default */ }
                }

                useEffect(function () {
                  if (!form || typeof form.subscribe !== "function") return undefined;
                  var off = form.subscribe(function () {
                    setTick(function (n) { return n + 1; });
                  });
                  return function () { if (typeof off === "function") { try { off(); } catch (e) { /* ignore */ } } };
                }, []);

                function onToggle(next) {
                  if (!form || typeof form.mutate !== "function" || busy) return;
                  setBusy(true);
                  setWriteError("");
                  var snap = null;
                  try { snap = form.getSnapshot(); } catch (e) { snap = null; }
                  var ops = [{ op: "set", path: ["dashboard", "full"], value: next === true }];
                  var run;
                  try {
                    run = snap && snap.revision != null ? form.mutate(ops, snap.revision) : form.mutate(ops);
                  } catch (e) {
                    run = Promise.reject(e);
                  }
                  Promise.resolve(run).then(
                    function () { setBusy(false); },
                    function (e) {
                      setBusy(false);
                      setWriteError(String(e && e.message ? e.message : e || "写入失败"));
                    },
                  );
                }

                return h(JevDashboardPanel, {
                  url: url,
                  full: full,
                  busy: busy,
                  error: writeError,
                  onToggle: onToggle,
                });
              },
            );
          }),
        );
      } catch (e) { /* host without the main slot */ }
      if (registeredPush) registeredPush.push("dashboard");
      if (typeof mark === "function") mark();
    }

    function sync(value) {
      var dash = value && value.dashboard ? value.dashboard : null;
      // `full` deliberately does NOT participate: the entry must survive a
      // downgrade, otherwise the toggle would hide its own button.
      var want = !!(dash && dash.enabled === true && dash.sidebar !== false);
      if (want) mount(dash && typeof dash.basePath === "string" ? dash.basePath : "/jev");
      else teardown();
      try {
        document.documentElement.setAttribute(
          "data-dsh-jev-dashboard",
          want ? "mounted:" + (shown || "") + (dash && dash.full === false ? ":status" : ":full") : "off",
        );
      } catch (e) { /* ignore */ }
    }

    // configForms is a browser service; request it conditionally so a host
    // without it still gets every other surface of this plugin.
    var stop = null;
    try {
      ctx.inject(["configForms"], function (scoped) {
        try {
          var resolved = scoped.configForms.get(NS);
          if (!resolved || typeof resolved.getSnapshot !== "function") return;
          form = resolved;
          var read = function () {
            try {
              var snap = form.getSnapshot();
              if (!snap || snap.status !== "ready") { sync(null); return; }
              sync(snap.value || null);
            } catch (e) { sync(null); }
          };
          read();
          if (typeof form.subscribe === "function") {
            try { stop = form.subscribe(read); } catch (e) { stop = null; }
          }
        } catch (e) { /* no form for this namespace */ }
      });
    } catch (e) { /* host without conditional injection */ }

    return function () {
      if (typeof stop === "function") { try { stop(); } catch (e) { /* ignore */ } }
      teardown();
    };
  }
  function apply(ctx) {
    var registered = [];
    /** Publish what actually registered, so a missing surface is diagnosable. */
    function mark() {
      try {
        document.documentElement.setAttribute("data-dsh-jev-card", "registered:" + (registered.join("+") || "none"));
      } catch (e) { /* ignore */ }
    }
    try {
      // Styles are cosmetic: a failure here must never cost any surface.
      try { ensureStyles(); } catch (e) { /* ignore */ }

      // The inline tool view must survive EVERY deployment: the
      // `tool.call.toolview` slot exists in both client generations. Register it
      // first, in its own quarantine — a failure in the legacy settings card
      // used to abort apply() before this ran, which silently removed the tool
      // view on hosts where the card could not register.
      try { registerToolViews(ctx); registered.push("toolview"); } catch (e) { /* ignore */ }
      mark();

      // The composer pill lives in the conversation composer slot. It is
      // registered in its own quarantine so a host without that slot costs
      // nothing else, and so a pill failure can never remove the tool view.
      try { registerUsagePill(ctx); registered.push("pill"); } catch (e) { /* pill is optional */ }
      mark();

      // The dashboard entry is config-driven, so it is registered inside its
      // own quarantine too: a host without configForms (or without the
      // sidebar slot) keeps the tool view and the pill.
      try {
        var disposeDash = watchDashboardEntry(ctx, registered, mark);
        if (typeof ctx.effect === "function") ctx.effect(function () { return disposeDash; }, "jev-verify: dashboard entry");
      } catch (e) { /* dashboard entry is optional */ }
      mark();

      // DSH >= 0.1.7 (including 0.3.x) renders a bundle's own config form in
      // `plugins.bundle.config` keyed by the package name ("dsh-jev-verify").
      try {
        var disposeBundleConfig = null;
        ctx.inject(["configForms"], function (scoped) {
          try {
            var forms = scoped && scoped.configForms;
            if (!forms || typeof forms.get !== "function") return;
            var form = forms.get(NS);
            if (!form || typeof form.getSnapshot !== "function" || typeof form.subscribe !== "function") return;
            disposeBundleConfig = ctx.slots.inject("plugins.bundle.config", function* () {
              yield ctx.slots.register(
                {
                  name: "plugins.bundle.config",
                  key: "dsh-jev-verify",
                  locale: NS,
                },
                function JevBundleConfigSlot(ownerProps) {
                  if (ownerProps && ownerProps.view === "summary") return null;
                  return h(JevCard, { scope: form, embedded: true });
                },
              );
            });
            registered.push("config");
            mark();
          } catch (e) { /* bundle config slot is optional */ }
        });
        if (typeof ctx.effect === "function") {
          ctx.effect(function () {
            return function () {
              if (typeof disposeBundleConfig === "function") {
                try { disposeBundleConfig(); } catch (e) { /* ignore */ }
              }
            };
          }, "jev-verify: bundle config");
        }
      } catch (e) { /* host without configForms */ }

      // The legacy card needs BOTH the slot and the `settingsScope` service.
      // dsh >= 0.1.7 ships neither (an entry-owned auto form replaces the card),
      // so request the service conditionally: a required-but-absent service
      // would leave this whole plugin unapplied, tool view included.
      try {
        ctx.inject(["settingsScope"], function (scoped) {
          try {
            var face = scoped.settingsScope;
            if (!face || typeof face.bind !== "function") return;
            registerCard(scoped, face.bind({ namespace: NS }));
            registered.push("card");
            mark();
          } catch (e) { /* card is optional */ }
        });
      } catch (e) { /* host without conditional injection */ }

      // Diagnostics: the describe mirror only exists on the generation that has
      // the service. On the newer generation the entry-owned form is used, and
      // there is nothing to mirror.
      try {
        var scopeFace = typeof ctx.get === "function" ? ctx.get("settingsScope") : undefined;
        if (!scopeFace || typeof scopeFace.describe !== "function") {
          document.documentElement.setAttribute("data-dsh-jev-ns", JSON.stringify({ mode: "entry-form", ns: NS }));
        } else {
          var mirror = scopeFace.describe();
          var snap = mirror && mirror.getSnapshot ? mirror.getSnapshot() : null;
          var view = snap && snap.view ? snap.view : null;
          var names = view && view.namespaces ? view.namespaces.map(function (v) { return v && v.ns ? v.ns : v; }) : [];
          document.documentElement.setAttribute("data-dsh-jev-ns", JSON.stringify({ mode: "scoped", status: snap && snap.status, names: names, hasJev: names.indexOf(NS) >= 0 }).slice(0, 300));
        }
      } catch (e) {
        try { document.documentElement.setAttribute("data-dsh-jev-ns", "err: " + String(e && e.message ? e.message : e).slice(0, 200)); } catch (e2) { /* ignore */ }
      }
    } catch (error) {
      try {
        try {
          document.documentElement.setAttribute("data-dsh-jev-card", "failed: " + String(error && error.message ? error.message : error));
          var banner = document.createElement("div");
          banner.setAttribute("data-dsh-jev-banner", "1");
          banner.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#f85149;color:#fff;font:13px/1.5 monospace;padding:8px 12px;white-space:pre-wrap";
          banner.textContent = "[dsh-jev-verify 客户端卡片注册失败] " + String(error && error.stack ? error.stack : error);
          (document.body || document.documentElement).appendChild(banner);
        } catch (e) { /* ignore */ }
        if (globalThis.console && console.error) console.error("[dsh-jev-verify] card registration failed (please report):", error);
        ctx.logger && ctx.logger.warn("[dsh-jev-verify] client card registration failed: " + String(error));
      } catch (e) {
        /* never break the GUI */
      }
    }
  }

  module.exports = {
    // Only `slots` is required. `settingsScope` is requested conditionally in
    // apply(): dsh >= 0.1.7 does not provide it, and requiring it there would
    // keep the entire client plugin (tool view included) from applying.
    inject: ["slots"],
    apply: apply,
    name: "jev-verify",
    // Internal, for the offline render tests only: decoding the wire answer
    // shapes is the part of this bundle most worth pinning down, and it needs
    // no DOM. Not part of the plugin's service surface.
    __internal: {
      buildOps: buildOps, pathSegments: pathSegments, legacyFlatPaths: legacyFlatPaths,
      readAnswer: readAnswer, contentText: contentText, parseJSON: parseJSON,
      keySourceOf: keySourceOf, rawLayersOf: rawLayersOf, layerGet: layerGet,
      pillFromRaw: pillFromRaw, pillLabel: pillLabel, pillTone: pillTone,
      PillBody: PillBody, UsagePill: UsagePill, PILL_ROUTES: PILL_ROUTES,
      PROVIDER_SPECS: PROVIDER_SPECS, PRESETS: PRESETS, UNSET_SENTINEL: UNSET_SENTINEL,
      parseEndpointPort: parseEndpointPort, applyEndpointPort: applyEndpointPort,
      isValidBaseURL: isValidBaseURL, isValidPort: isValidPort,
      previewEndpoint: previewEndpoint, isSecretSet: isSecretSet, JevCard: JevCard,
    },
  };
  return module.exports;
}});
