var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};

// packages/codex-plugin/src/billing-mode.mjs
function inferenceArguments(baseUrl) {
  return [
    "-c",
    'model_provider="avastha_task"',
    "-c",
    'model_providers.avastha_task.name="Avastha task"',
    "-c",
    `model_providers.avastha_task.base_url=${JSON.stringify(baseUrl)}`,
    "-c",
    'model_providers.avastha_task.env_key="AVASTHA_TASK_INFERENCE_TOKEN"',
    "-c",
    'model_providers.avastha_task.wire_api="responses"',
    "-c",
    "model_providers.avastha_task.requires_openai_auth=false",
    "-c",
    "model_providers.avastha_task.supports_websockets=false",
    "-c",
    'web_search="disabled"'
  ];
}
var init_billing_mode = __esm({
  "packages/codex-plugin/src/billing-mode.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/account.mjs
var init_account = __esm({
  "packages/codex-plugin/src/account.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/redact.mjs
function redactSecrets(text) {
  if (typeof text !== "string" || text.length < 8) return text;
  let out = text;
  for (const pattern of SECRET_TOKENS) out = out.replace(pattern, mask);
  for (const pattern of SECRET_VALUES)
    out = out.replace(
      pattern,
      (match, value) => value && !harmless(value) ? match.replace(value, mask(value)) : match
    );
  return out;
}
var mask, SECRET_TOKENS, SECRET_VALUES, harmless;
var init_redact = __esm({
  "packages/codex-plugin/src/redact.mjs"() {
    "use strict";
    mask = (text) => "*".repeat(text.length);
    SECRET_TOKENS = [
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      /\bsk-(?:proj-|ant-|or-v1-|svcacct-)?[A-Za-z0-9_-]{20,}/g,
      /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
      /\bwhsec_[A-Za-z0-9]{16,}/g,
      /\bgh[pousr]_[A-Za-z0-9]{30,}/g,
      /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
      /\bglpat-[A-Za-z0-9_-]{20,}/g,
      /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
      /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
      /\bAIza[0-9A-Za-z_-]{35}\b/g,
      /\bava_(?:test|live)_[A-Za-z0-9_-]{16,}/g,
      /\bhf_[A-Za-z0-9]{30,}/g,
      /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
    ];
    SECRET_VALUES = [
      // user:password@ or token@ in a URL (git remotes, database URLs).
      /\b[a-z][a-z0-9+.-]*:\/\/([^\s/@:]+(?::[^\s/@]*)?)@/gi,
      // Authorization: Bearer <token>, Authorization: Basic <token>
      /\bauthorization["']?\s*[:=]\s*["']?(?:bearer|basic|token)\s+([A-Za-z0-9._~+/=-]{12,})/gi,
      /\bbearer\s+([A-Za-z0-9._~+/=-]{20,})/gi,
      // NAME=value, "name": "value", name: value where the name says it is secret.
      /\b[A-Za-z0-9_.-]*(?:secret|token|passw(?:or)?d|pwd|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|credential|auth[_-]?key)[A-Za-z0-9_.-]*["']?\s*[:=]\s*["']?([^\s"'`,;}{\])(]{8,})(?![\w(])/gi
    ];
    harmless = (value) => /^\d+$/.test(value) || /^(?:x+|\*+|\.{3}|<[^>]+>|\$\{?[A-Z_]+\}?)$/i.test(value) || /^(?:true|false|null|none|undefined)$/i.test(value) || /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(value);
  }
});

// packages/codex-plugin/src/session-digest.mjs
import { open, readFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
async function dayFolders(sessions) {
  const list = async (path, pattern) => {
    try {
      return (await readdir(path)).filter((n) => pattern.test(n)).sort();
    } catch {
      return [];
    }
  };
  const days = [];
  for (const year of await list(sessions, /^\d{4}$/))
    for (const month of await list(join(sessions, year), /^\d{2}$/))
      for (const day of await list(join(sessions, year, month), /^\d{2}$/))
        days.push(`${year}/${month}/${day}`);
  return days;
}
async function findRollout(sessions, threadId) {
  const suffix = `-${threadId}.jsonl`;
  const matches = async (keys) => {
    const found = [];
    for (const key of keys)
      for (const name of await folderNames(sessions, key))
        if (name.startsWith("rollout-") && name.endsWith(suffix))
          found.push({ key, path: join(sessions, ...key.split("/"), name) });
    if (!found.length) return null;
    const stats = await Promise.all(
      found.map((f) => stat(f.path).catch(() => null))
    );
    let best = null;
    found.forEach((f, n) => {
      if (stats[n]?.isFile() && (!best || stats[n].mtimeMs > best.mtimeMs))
        best = { ...f, mtimeMs: stats[n].mtimeMs };
    });
    return best;
  };
  const made = uuidTime(threadId);
  if (made !== null) {
    const keys = [-1, 0, 1].map((d) => dayKey(new Date(made + d * 864e5)));
    const found = await matches([...new Set(keys)]);
    if (found) return found;
  }
  const days = await dayFolders(sessions);
  return matches(days.reverse().slice(0, ROLLOUT_SEARCH_DAYS));
}
async function forkableRollout(threadId, { home = codexHome() } = {}) {
  if (typeof threadId !== "string" || !UUID.test(threadId)) return false;
  const rollout = await findRollout(join(home, "sessions"), threadId);
  if (!rollout) return false;
  const size = (await stat(rollout.path).catch(() => null))?.size;
  if (!size || size > FORK_MAX_BYTES) return false;
  const text = await readFile(rollout.path, "utf8").catch(() => null);
  return typeof text === "string" && !FORK_MEDIA.test(text);
}
var MiB, SESSION_LIMITS, CHILD_SEARCH, ROLLOUT_SEARCH_DAYS, DIGEST_MAIN, DIGEST_CHILD, codexHome, UUID, needles, MAIN_NEEDLES, CHILD_NEEDLES, uuidTime, dayKey, folderNames, FORK_MAX_BYTES, FORK_MEDIA, THREAD_META_BYTES;
var init_session_digest = __esm({
  "packages/codex-plugin/src/session-digest.mjs"() {
    "use strict";
    init_redact();
    MiB = 1024 * 1024;
    SESSION_LIMITS = Object.freeze({
      // The JSON request body before gzip, and the gzip body on the wire.
      bodyBytes: 64 * MiB,
      compressedBytes: 16 * MiB,
      // The same two for a request with what was read from the repository
      // (`repo`), which has room on top: the rest of it keeps the two above.
      repoBodyBytes: 100 * MiB,
      repoCompressedBytes: 25 * MiB,
      // One rollout line, and the lines of one rollout (main or child).
      lineBytes: 32 * MiB,
      lines: 2e5,
      // Lines of the main rollout and every child together.
      totalLines: 1e6,
      // Sub-agent rollouts; more are left out (fewer children, not a failure).
      children: 256
    });
    CHILD_SEARCH = Object.freeze({
      days: 92,
      files: 5e3,
      firstLineBytes: 1 * MiB,
      milliseconds: 5e3
    });
    ROLLOUT_SEARCH_DAYS = 400;
    DIGEST_MAIN = Object.freeze({
      top: /* @__PURE__ */ new Set([
        "session_meta",
        "turn_context",
        "compacted",
        "token_usage_record",
        "response_item"
      ]),
      event_msg: /* @__PURE__ */ new Set([
        "user_message",
        "token_count",
        "turn_aborted",
        "context_compacted",
        "token_usage_record"
      ]),
      response_item: /* @__PURE__ */ new Set()
    });
    DIGEST_CHILD = Object.freeze({
      top: /* @__PURE__ */ new Set([
        "session_meta",
        "turn_context",
        "compacted",
        "token_usage_record"
      ]),
      event_msg: /* @__PURE__ */ new Set(["token_count", "token_usage_record"]),
      response_item: /* @__PURE__ */ new Set()
    });
    codexHome = (environment = process.env) => environment.CODEX_HOME || join(homedir(), ".codex");
    UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    needles = (names) => names.map((name) => Buffer.from(name));
    MAIN_NEEDLES = needles([
      ...DIGEST_MAIN.top,
      ...DIGEST_MAIN.event_msg,
      "task_started"
    ]);
    CHILD_NEEDLES = needles([...DIGEST_CHILD.top, ...DIGEST_CHILD.event_msg]);
    uuidTime = (id) => id[14] === "7" ? parseInt(id.slice(0, 8) + id.slice(9, 13), 16) : null;
    dayKey = (date, utc) => [
      utc ? date.getUTCFullYear() : date.getFullYear(),
      String((utc ? date.getUTCMonth() : date.getMonth()) + 1).padStart(2, "0"),
      String(utc ? date.getUTCDate() : date.getDate()).padStart(2, "0")
    ].join("/");
    folderNames = async (sessions, key) => {
      try {
        return await readdir(join(sessions, ...key.split("/")));
      } catch {
        return [];
      }
    };
    FORK_MAX_BYTES = 8 * 1024 * 1024;
    FORK_MEDIA = /"type"\s*:\s*"input_(?:image|audio|file)"/;
    THREAD_META_BYTES = 4 * 1024 * 1024;
  }
});

// packages/codex-plugin/src/plan-state.mjs
var RETRY_HOURS;
var init_plan_state = __esm({
  "packages/codex-plugin/src/plan-state.mjs"() {
    "use strict";
    init_account();
    init_billing_mode();
    init_session_digest();
    RETRY_HOURS = 1 / 6;
  }
});

// packages/shared/src/avastha-client.ts
function backendUrl(value) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" || url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "127.0.0.1"))
    throw new Error("INVALID_BACKEND_URL");
  return url.origin;
}
var AvasthaClient;
var init_avastha_client = __esm({
  "packages/shared/src/avastha-client.ts"() {
    "use strict";
    AvasthaClient = class {
      constructor(url, token, fetcher = fetch) {
        this.token = token;
        this.fetcher = fetcher;
        this.url = backendUrl(url);
      }
      token;
      fetcher;
      url;
      financialEnvironment = "SIMULATED";
      async request(path, body, signal, authenticated = true, timeoutMs = 2e4) {
        if (!/^\/api\/v1\/[a-zA-Z0-9_/-]+$/.test(path))
          throw new Error("INVALID_API_PATH");
        const auth = authenticated ? { Authorization: "Bearer " + await this.token() } : {};
        let response;
        try {
          response = await this.fetcher(this.url + path, {
            method: body === void 0 ? "GET" : "POST",
            redirect: "manual",
            headers: { ...auth, "Content-Type": "application/json" },
            body: body === void 0 ? void 0 : JSON.stringify(body),
            signal: AbortSignal.any([
              signal ?? new AbortController().signal,
              AbortSignal.timeout(timeoutMs)
            ])
          });
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") throw error;
          throw new Error("AVASTHA_SERVICE_UNREACHABLE");
        }
        if (response.status >= 300 && response.status < 400 || response.type === "opaqueredirect")
          throw new Error("AVASTHA_API_REDIRECTED");
        const text = await response.text();
        if (text.length > 2 * 1024 * 1024)
          throw new Error("BACKEND_RESPONSE_TOO_LARGE");
        let value;
        try {
          value = JSON.parse(text);
        } catch {
          throw new Error("INVALID_BACKEND_RESPONSE");
        }
        if (!response.ok)
          throw new Error(
            /^[A-Z_]{3,80}$/.test(value.detail ?? "") ? value.detail : "BACKEND_REQUEST_FAILED"
          );
        return value;
      }
      async lock(input, quote, signal) {
        const result = await this.request(
          "/api/v1/ide/protections",
          input,
          signal
        );
        if (signal.aborted || result.state !== "locked" || result.environment !== this.financialEnvironment || !/^pro_[a-f0-9]{32}$/.test(result.id) || result.quoteId !== quote.id || result.conversationId !== input.conversationId || result.generationId !== input.generationId || result.lockedPriceCents !== quote.priceCents || input.codexSpeed !== void 0 && result.codexSpeed !== input.codexSpeed)
          throw new Error("LOCK_NOT_CONFIRMED");
        return result;
      }
    };
  }
});

// packages/shared/src/snapshot.ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
var exec, sha256;
var init_snapshot = __esm({
  "packages/shared/src/snapshot.ts"() {
    "use strict";
    exec = promisify(execFile);
    sha256 = (data) => createHash("sha256").update(data).digest("hex");
  }
});

// packages/codex-plugin/src/version.mjs
var init_version = __esm({
  "packages/codex-plugin/src/version.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/estimate-client.mjs
import { promisify as promisify2 } from "node:util";
import { gzip } from "node:zlib";
var ESTIMATES_PATH, gzipAsync, REPO_PLAN_PATH;
var init_estimate_client = __esm({
  "packages/codex-plugin/src/estimate-client.mjs"() {
    "use strict";
    init_avastha_client();
    init_session_digest();
    ESTIMATES_PATH = "/api/v1/ide/codex/estimates";
    gzipAsync = promisify2(gzip);
    REPO_PLAN_PATH = ESTIMATES_PATH + "/repo-plan";
  }
});

// packages/codex-plugin/src/repo-read.mjs
var PACKAGE_FILES, CAPS, UTF8, STRICT_UTF8;
var init_repo_read = __esm({
  "packages/codex-plugin/src/repo-read.mjs"() {
    "use strict";
    PACKAGE_FILES = Object.freeze([
      "build.gradle",
      "build.gradle.kts",
      "cargo.toml",
      "composer.json",
      "gemfile",
      "go.mod",
      "mix.exs",
      "package.json",
      "pom.xml",
      "pubspec.yaml",
      "pyproject.toml",
      "requirements.txt"
    ]);
    CAPS = Object.freeze({
      entries: 2e5,
      packageFiles: 50,
      packageFileBytes: 1e6,
      lineFiles: 50,
      lineFileBytes: 1e6,
      terms: 8,
      treeSeconds: 2,
      historySeconds: 1.5,
      packageFilesSeconds: 0.5,
      linesSeconds: 0.3,
      searchSeconds: 1
    });
    UTF8 = new TextDecoder("utf-8", { ignoreBOM: true });
    STRICT_UTF8 = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
  }
});

// packages/codex-plugin/src/repo-scan.mjs
var SCAN_TTL_MS;
var init_repo_scan = __esm({
  "packages/codex-plugin/src/repo-scan.mjs"() {
    "use strict";
    init_estimate_client();
    init_repo_read();
    init_version();
    SCAN_TTL_MS = 60 * 60 * 1e3;
  }
});

// packages/codex-plugin/src/quote-turns.mjs
var init_quote_turns = __esm({
  "packages/codex-plugin/src/quote-turns.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/cost-estimator.mjs
var ESTIMATE_MODELS, ESTIMATE_EFFORTS, ESTIMATE_CELLS;
var init_cost_estimator = __esm({
  "packages/codex-plugin/src/cost-estimator.mjs"() {
    "use strict";
    init_estimate_client();
    init_session_digest();
    init_repo_scan();
    init_quote_turns();
    init_version();
    ESTIMATE_MODELS = Object.freeze([
      "gpt-6.1-sol",
      "gpt-6-astra",
      "gpt-6-sol",
      "gpt-6-luna",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna"
    ]);
    ESTIMATE_EFFORTS = Object.freeze([
      "low",
      "medium",
      "high",
      "xhigh",
      "max"
    ]);
    ESTIMATE_CELLS = Object.freeze(
      ESTIMATE_MODELS.flatMap(
        (model) => ESTIMATE_EFFORTS.map((effort) => Object.freeze({ model, effort }))
      )
    );
  }
});

// packages/codex-plugin/src/estimate-text.mjs
var RANDOMNESS_URL, AS_HIGH_AS_NOTE, VARIABILITY_NOTE, LOCK_CAP_NOTE, LOCK_TOP_NOTE_CAPPED, LOCK_OFFER_LINES, LOCK_OFFER;
var init_estimate_text = __esm({
  "packages/codex-plugin/src/estimate-text.mjs"() {
    "use strict";
    RANDOMNESS_URL = "https://avastha.dev/research/coding_unpredictability";
    AS_HIGH_AS_NOTE = `Due to the randomness of coding agents, costs can be as high as 10x the top figure. See ${RANDOMNESS_URL}.`;
    VARIABILITY_NOTE = `Due to the randomness of coding agents, costs can vary widely: ${RANDOMNESS_URL}`;
    LOCK_CAP_NOTE = "(up to a cap of 10x the Lock price, or $1000, whichever is smaller)";
    LOCK_TOP_NOTE_CAPPED = `* Lock at the top figure and you pay no more ${LOCK_CAP_NOTE}.`;
    LOCK_OFFER_LINES = [
      "Want to lock a fixed price for this task?",
      "Locking works when Avastha pays for inference from your Avastha balance.",
      "Want to see those prices?"
    ];
    LOCK_OFFER = LOCK_OFFER_LINES.join(" ");
  }
});

// packages/codex-plugin/src/picker-view.mjs
var init_picker_view = __esm({
  "packages/codex-plugin/src/picker-view.mjs"() {
    "use strict";
    init_estimate_text();
  }
});

// packages/codex-plugin/src/grid-style.mjs
var init_grid_style = __esm({
  "packages/codex-plugin/src/grid-style.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/speed.mjs
function speedValue(value = "standard") {
  if (!SPEEDS.includes(value)) throw new Error("INVALID_CODEX_SPEED");
  return value;
}
function serviceTier(speed = "standard") {
  return speedValue(speed) === "standard" ? "default" : speed;
}
var SPEEDS;
var init_speed = __esm({
  "packages/codex-plugin/src/speed.mjs"() {
    "use strict";
    SPEEDS = ["standard", "fast", "ultrafast"];
  }
});

// packages/codex-plugin/src/model-menu.mjs
var init_model_menu = __esm({
  "packages/codex-plugin/src/model-menu.mjs"() {
    "use strict";
    init_cost_estimator();
    init_picker_view();
    init_grid_style();
    init_estimate_text();
    init_speed();
  }
});

// packages/codex-plugin/src/execution-context.mjs
var init_execution_context = __esm({
  "packages/codex-plugin/src/execution-context.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/account-link.mjs
import { mkdir, readFile as readFile2, rename, rm, writeFile } from "node:fs/promises";
import { join as join2 } from "node:path";
async function read(config, name) {
  try {
    return JSON.parse(await readFile2(join2(config.data, name), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
async function linkedCredential(config) {
  const linked = await read(config, credentialFile);
  return linked?.backend === backend(config) ? linked.credential : void 0;
}
var credentialFile, backend;
var init_account_link = __esm({
  "packages/codex-plugin/src/account-link.mjs"() {
    "use strict";
    credentialFile = "account-link-credential.json";
    backend = (config) => new URL(config.backendUrl).origin;
  }
});

// packages/codex-plugin/src/core.mjs
import { randomUUID } from "node:crypto";
import { execFile as execFile2 } from "node:child_process";
import { promisify as promisify3 } from "node:util";
import {
  mkdir as mkdir2,
  readFile as readFile3,
  writeFile as writeFile2,
  realpath,
  rename as rename2,
  unlink
} from "node:fs/promises";
import { homedir as homedir2 } from "node:os";
import { join as join3, resolve, relative, isAbsolute } from "node:path";
async function verifyRuntime(workspace, configurationId) {
  const binary = process.env.CODEX_BIN ?? "codex";
  const options = {
    cwd: workspace,
    windowsHide: true,
    timeout: 3e4,
    maxBuffer: 1024 * 1024
  };
  try {
    const login = await execute(binary, ["login", "status"], options);
    if (selection(configurationId).model === "gpt-5.5" && /ChatGPT/i.test(login.stdout + login.stderr))
      throw new Error("CODEX_MODEL_REQUIRES_API_KEY");
    await execute(
      binary,
      [
        "sandbox",
        "--include-managed-config",
        "--permission-profile",
        ":workspace",
        "-C",
        workspace,
        "--",
        process.execPath,
        "-e",
        'process.stdout.write("AVASTHA_SANDBOX_OK")'
      ],
      options
    );
  } catch (error) {
    if (error.message === "CODEX_MODEL_REQUIRES_API_KEY") throw error;
    throw new Error("CODEX_RUNTIME_PREFLIGHT_FAILED");
  }
}
async function settings() {
  let file = {};
  try {
    file = JSON.parse(
      await readFile3(
        process.env.AVASTHA_CODEX_CONFIG ?? join3(homedir2(), ".config/avastha/codex.json"),
        "utf8"
      )
    );
  } catch (error) {
    if (error.code !== "ENOENT")
      throw new Error("INVALID_AVASTHA_CODEX_CONFIG");
  }
  const config = {
    ...file,
    estimateColors: process.env.AVASTHA_CODEX_ESTIMATE_COLORS === "0" ? false : file.estimateColors !== false,
    manualApiKey: process.env.AVASTHA_API_KEY ?? file.apiKey,
    signupUrl: process.env.AVASTHA_SIGNUP_URL ?? file.signupUrl,
    appUrl: process.env.AVASTHA_APP_URL ?? file.appUrl,
    // "api" skips reading the Codex login; "subscription" stands in for a
    // ChatGPT login on the config's planType (testing, support).
    accountMode: process.env.AVASTHA_CODEX_ACCOUNT_MODE ?? file.accountMode,
    backendUrl: process.env.AVASTHA_BACKEND_URL ?? file.backendUrl ?? "https://avastha-product-beta.fly.dev",
    data: resolve(
      process.env.AVASTHA_CODEX_DATA ?? process.env.PLUGIN_DATA ?? join3(homedir2(), ".avastha/codex")
    )
  };
  config.apiKey = config.manualApiKey || await linkedCredential(config);
  return config;
}
function client(config) {
  const api = new AvasthaClient(config.backendUrl, async () => {
    if (!config.apiKey) throw new Error("AVASTHA_API_KEY_REQUIRED");
    return config.apiKey;
  });
  api.financialEnvironment = "AVASTHA_STAGING_ACCOUNT";
  return api;
}
function taskPath(config, id) {
  if (!/^cdx_[a-f0-9-]{36}$/.test(id)) throw new Error("INVALID_TASK_ID");
  return join3(config.data, id + ".json");
}
async function save(config, task, exclusive = false) {
  await mkdir2(config.data, { recursive: true, mode: 448 });
  const path = taskPath(config, task.id);
  if (exclusive) {
    await writeFile2(path, JSON.stringify(task), { mode: 384, flag: "wx" });
  } else {
    const temporary = path + "." + randomUUID() + ".tmp";
    await writeFile2(temporary, JSON.stringify(task), {
      mode: 384,
      flag: "wx"
    });
    await rename2(temporary, path);
  }
}
async function load(config, id) {
  return JSON.parse(await readFile3(taskPath(config, id), "utf8"));
}
function selection(id) {
  const value = configurations[id];
  if (!value) throw new Error("UNSUPPORTED_CODEX_CONFIGURATION");
  return value;
}
function definiteLockRejection(code) {
  return [
    "CODEX_EXECUTION_TERMS_MISMATCH",
    "UNSUPPORTED_CODEX_CONFIGURATION",
    "CODEX_PRICING_NOT_CONFIGURED",
    "UNSUPPORTED_CODEX_MODEL",
    "QUOTE_TERMS_CHANGED",
    "QUOTE_NOT_READY_OR_EXPIRED",
    "INSUFFICIENT_AVASTHA_CREDIT",
    "INSUFFICIENT_SIMULATED_CREDIT"
  ].includes(code);
}
function codexArguments(task) {
  const selected = selection(task.configurationId);
  return [
    "exec",
    // codex exec refuses a folder outside a git repository unless told not
    // to check (the interactive CLI and Desktop don't check), even a folder
    // marked trusted.
    "--skip-git-repo-check",
    "--json",
    "--color",
    "never",
    "--sandbox",
    "workspace-write",
    "--model",
    selected.model,
    "-C",
    task.workspace,
    ...typeof task.forkFrom === "string" && THREAD_ID.test(task.forkFrom) ? ["fork", task.forkFrom] : [],
    "-c",
    `model_reasoning_effort="${selected.effort}"`,
    "-c",
    `service_tier="${serviceTier(task.speed)}"`,
    ...task.speed === "fast" ? ["-c", "features.fast_mode=true"] : [],
    ...NO_SUBAGENT_ARGUMENTS,
    // The outer chat owns quoting and approval. The execution child must not
    // reload Avastha's pricing skill and recursively quote the same request.
    // CLI dotted-path keys are literal segments: do not add TOML key quotes.
    "-c",
    "plugins.avastha-codex@avastha-local.enabled=false",
    "-c",
    "plugins.avastha-codex@avastha.enabled=false",
    "-"
  ];
}
function subagentEvent(event) {
  return ["item.started", "item.updated", "item.completed"].includes(event?.type) && event.item?.type === "collab_tool_call";
}
function readUsage(event) {
  if (event?.type !== "turn.completed") return void 0;
  const usage = event.usage;
  for (const key of ["input_tokens", "cached_input_tokens", "output_tokens"]) {
    if (!Number.isSafeInteger(usage?.[key]) || usage[key] < 0 || usage[key] > 1e12)
      throw new Error("INVALID_CODEX_USAGE");
  }
  if (usage.cached_input_tokens > usage.input_tokens)
    throw new Error("INVALID_CODEX_USAGE");
  return {
    inputTokens: usage.input_tokens,
    cacheReadTokens: usage.cached_input_tokens,
    outputTokens: usage.output_tokens
  };
}
async function completion(config, task) {
  if (!task.protection || !task.completion)
    throw new Error("COMPLETION_NOT_AVAILABLE");
  if (client(config).url !== task.backendUrl)
    throw new Error("BACKEND_CHANGED");
  const result = await client(config).request(
    `/api/v1/ide/protections/${task.protection.id}/completion`,
    task.completion
  );
  task.state = "reported";
  task.backend = result;
  delete task.reportError;
  await save(config, task);
  return result;
}
var configurationIdFor, configurations, execute, ACTIVE_STATES, WORKSPACE_UNCHECKED, NO_SUBAGENT_ARGUMENTS, THREAD_ID;
var init_core = __esm({
  "packages/codex-plugin/src/core.mjs"() {
    "use strict";
    init_avastha_client();
    init_snapshot();
    init_version();
    init_cost_estimator();
    init_estimate_client();
    init_account();
    init_plan_state();
    init_model_menu();
    init_repo_scan();
    init_execution_context();
    init_speed();
    init_observability();
    init_session_digest();
    init_account_link();
    configurationIdFor = (model, effort) => effort === "xhigh" && model === "gpt-5.6-luna" ? "luna-xhigh" : effort === "xhigh" && model === "gpt-6-astra" ? "astra-xhigh" : `${model}-${effort}`;
    configurations = {
      "gpt55-medium": { model: "gpt-5.5", effort: "medium" },
      "gpt55-xhigh": { model: "gpt-5.5", effort: "xhigh" },
      ...Object.fromEntries(ESTIMATE_CELLS.map(({ model, effort }) => [configurationIdFor(model, effort), { model, effort }]))
    };
    execute = promisify3(execFile2);
    ACTIVE_STATES = Object.freeze([
      "starting",
      "awaiting_handoff",
      "locking",
      "locked",
      "running"
    ]);
    WORKSPACE_UNCHECKED = sha256("avastha-codex-workspace-not-checked-v1");
    NO_SUBAGENT_ARGUMENTS = [
      "-c",
      "agents.enabled=false",
      "-c",
      "features.multi_agent_v2=false",
      "-c",
      "features.multi_agent=false"
    ];
    THREAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  }
});

// packages/codex-plugin/src/observability.mjs
import { execFile as execFile3 } from "node:child_process";
import { promisify as promisify4 } from "node:util";
async function repoCommit(workspace) {
  try {
    const head = await git(workspace, ["rev-parse", "HEAD"]);
    return /^[a-f0-9]{7,64}$/.test(head) ? head : void 0;
  } catch {
    return void 0;
  }
}
async function changeSummary(workspace, base) {
  try {
    const numstat = await git(workspace, ["diff", "--numstat", base ?? "HEAD"]);
    const untracked = await git(workspace, ["ls-files", "--others", "--exclude-standard"]);
    let files = 0, added = 0, removed = 0;
    for (const line of numstat ? numstat.split("\n") : []) {
      const [a, r] = line.split("	");
      files += 1;
      added += Number(a) || 0;
      removed += Number(r) || 0;
    }
    files += untracked ? untracked.split("\n").length : 0;
    const head = await repoCommit(workspace);
    return { filesChanged: files, linesAdded: added, linesRemoved: removed, ...head ? { repoCommit: head } : {} };
  } catch {
    return void 0;
  }
}
var run, git;
var init_observability = __esm({
  "packages/codex-plugin/src/observability.mjs"() {
    "use strict";
    init_billing_mode();
    init_plan_state();
    init_core();
    run = promisify4(execFile3);
    git = async (cwd, args) => (await run("git", ["-C", cwd, ...args], { timeout: 2e3, windowsHide: true, maxBuffer: 4 * 1024 * 1024 })).stdout.trim();
  }
});

// packages/codex-plugin/src/worker.mjs
init_billing_mode();
init_observability();
init_core();
init_redact();
init_session_digest();
import { spawn } from "node:child_process";
import { readFile as readFile4, writeFile as writeFile3 } from "node:fs/promises";
import { join as join4, dirname, delimiter } from "node:path";
async function run2(config, task, launch = spawn, preflight = verifyRuntime, deps = {}) {
  let child;
  const ensureNotCancelled = async () => {
    try {
      await readFile4(join4(config.data, task.id + ".cancel"));
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    throw new Error("TASK_CANCELLED");
  };
  try {
    if (client(config).url !== task.backendUrl)
      throw new Error("BACKEND_CHANGED");
    await preflight(task.workspace, task.configurationId);
    if (task.quote.expiresAt * 1e3 <= Date.now())
      throw new Error("QUOTE_EXPIRED");
    const capabilities = await client(config).request(
      "/api/v1/ide/capabilities"
    );
    if (!capabilities.codex?.configurations?.includes(task.configurationId))
      throw new Error("CODEX_BACKEND_NOT_READY");
    const funded = task.billingMode === "avastha";
    if (funded && !capabilities.codex?.avasthaInference?.configurations?.includes(
      task.configurationId
    ))
      throw new Error("AVASTHA_INFERENCE_NOT_CONFIGURED");
    await ensureNotCancelled();
    task.generationId = task.id;
    task.conversationId = task.id;
    task.state = "locking";
    await save(config, task);
    const api = client(config);
    task.protection = await api.lock(
      {
        quoteId: task.quote.id,
        snapshotId: task.snapshotId,
        promptHash: task.quote.promptHash,
        conversationId: task.conversationId,
        generationId: task.generationId,
        cursorAccount: "codex-local",
        cursorAccountType: "individual",
        actualModel: selection(task.configurationId).model,
        modelParameters: task.parameters,
        localStartedAt: Date.now(),
        pricingConfiguration: task.configurationId,
        clientType: "codex",
        ...task.speed && task.speed !== "standard" ? { codexSpeed: task.speed } : {},
        ...funded ? { billingMode: "avastha" } : {}
      },
      { ...task.quote, priceCents: task.option.priceCents },
      AbortSignal.timeout(3e4)
    );
    task.state = "locked";
    if (funded && task.protection.billingMode !== "avastha")
      throw new Error("LOCK_BILLING_MODE_NOT_CONFIRMED");
    await save(config, task);
    await ensureNotCancelled();
    task.state = "running";
    await save(config, task);
    const environment = {
      ...process.env,
      AVASTHA_CODEX_RUN_ID: task.id,
      PLUGIN_DATA: config.data,
      AVASTHA_CODEX_DATA: config.data
    };
    delete environment.AVASTHA_API_KEY;
    delete environment.AVASTHA_INFERENCE_API_KEY;
    if (task.forkFrom && !await (deps.forkableRollout ?? forkableRollout)(task.forkFrom).catch(() => false)) {
      task.forkSkipped = true;
      delete task.forkFrom;
    }
    const args = codexArguments(task);
    if (funded) {
      const session = await api.request("/api/v1/ide/codex/inference-session", {
        protectionId: task.protection.id
      });
      const credentialExpiry = typeof session.token === "string" ? session.token.split(".")[1] : null;
      const taskLifetime = session.limits?.credentialLifetime === "task";
      const validLifetime = taskLifetime ? session.expiresAt === null && credentialExpiry === "0" : Number.isSafeInteger(session.expiresAt) && session.expiresAt * 1e3 > Date.now() && credentialExpiry === String(session.expiresAt);
      if (typeof session.token !== "string" || !/^avt_pro_[a-f0-9]{32}\.[0-9]+\.[a-f0-9]{64}$/.test(session.token) || !validLifetime || session.basePath !== "/api/v1/ide/codex/gateway/v1")
        throw new Error("INVALID_INFERENCE_SESSION");
      environment.AVASTHA_TASK_INFERENCE_TOKEN = session.token;
      delete environment.OPENAI_API_KEY;
      delete environment.OPENAI_BASE_URL;
      args.splice(
        args.length - 1,
        0,
        ...inferenceArguments(api.url + session.basePath)
      );
    }
    const pathKey = Object.keys(environment).find((key) => key.toLowerCase() === "path") ?? "PATH";
    environment[pathKey] = dirname(process.execPath) + delimiter + (environment[pathKey] ?? "");
    child = launch(process.env.CODEX_BIN ?? "codex", args, {
      cwd: task.workspace,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: environment
    });
    let buffer = "", stderr = "", failed = false, inferenceError, invalid = false, subagent = false, count = 0;
    let total;
    const handle = (line) => {
      if (!line.trim()) return;
      try {
        const event = JSON.parse(line);
        if (event.type === "turn.failed") {
          failed = true;
          if (funded) {
            const message = event.error?.message;
            if (typeof message === "string")
              inferenceError = message.match(
                /"detail"\s*:\s*"(CODEX_INFERENCE_[A-Z_]+|CODEX_EXECUTION_TERMS_MISMATCH|CODEX_EXECUTION_SPEED_MISMATCH|INVALID_CODEX_INFERENCE_TOKEN)"/
              )?.[1];
          }
        }
        if (subagentEvent(event) && !subagent) {
          subagent = true;
          child.kill();
        }
        const usage = readUsage(event);
        if (usage) {
          count++;
          total ??= { inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 };
          for (const key of Object.keys(total)) total[key] += usage[key];
        }
        if (event.type === "item.completed" && event.item?.type === "agent_message")
          task.lastMessage = String(event.item.text ?? "").slice(-32e3);
      } catch {
        invalid = true;
      }
    };
    child.stdout.on("data", (chunk) => {
      buffer += String(chunk);
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) handle(line);
      if (buffer.length > 2 * 1024 * 1024) {
        invalid = true;
        buffer = "";
        child.kill();
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + String(chunk)).slice(-8e3);
    });
    const cancellation = setInterval(async () => {
      try {
        await readFile4(join4(config.data, task.id + ".cancel"));
        child.kill();
      } catch {
      }
    }, 500);
    let code;
    try {
      code = await new Promise((resolve2, reject) => {
        child.once("error", reject);
        child.once("close", (value) => resolve2(value ?? 1));
        child.stdin.on("error", () => {
        });
        child.stdin.end(
          (task.forkFrom ? "The conversation above is the chat this task was quoted and locked in. " : "") + "This is the execution phase of an Avastha task. Its model, fixed price, and workflow were already approved and the task is already locked. Complete the requested work directly in this workspace. Pricing and Lock wording in the original request below refers to that completed setup; implement the requested deliverable. Do not obtain another quote, start a nested Avastha run, or ask for another Lock approval. Existing sandbox and permission rules still apply.\n\nOriginal request:\n" + task.prompt
        );
      });
    } finally {
      clearInterval(cancellation);
    }
    handle(buffer);
    task.exitCode = code;
    if (stderr && (code !== 0 || failed))
      task.runnerError = runnerErrorLine(stderr);
    if (subagent) task.error = "CODEX_SUBAGENT_USAGE_UNSUPPORTED";
    else if (code !== 0 || failed)
      task.error = inferenceError ?? "LOCAL_CODEX_RUN_FAILED";
    if (stderr)
      await writeFile3(join4(config.data, task.id + ".stderr"), stderr, {
        mode: 384
      });
    task.completion = {
      conversationId: task.conversationId,
      generationId: task.generationId,
      localStoppedAt: Date.now(),
      status: code === 0 && !failed && !invalid && !subagent && count > 0 ? "completed" : "error",
      clientType: "codex",
      ...!funded && count && !invalid && !subagent ? { telemetry: total } : {}
    };
    const changes = await changeSummary(task.workspace, task.startCommit);
    if (changes) task.completion.changes = changes;
    task.state = "completion_pending";
    await save(config, task);
    await completion(config, task);
  } catch (error) {
    child?.kill();
    task.error ??= /^[A-Z0-9_]{3,100}$/.test(error.message) ? error.message : "LOCAL_CODEX_RUN_FAILED";
    if (task.protection && !task.completion) {
      task.completion = {
        conversationId: task.conversationId,
        generationId: task.generationId,
        localStoppedAt: Date.now(),
        status: "error",
        clientType: "codex"
      };
    }
    task.state = task.protection ? "completion_pending" : task.state === "locking" ? definiteLockRejection(task.error) ? "lock_rejected" : "lock_unresolved" : "failed";
    await save(config, task);
    if (task.protection) {
      try {
        await completion(config, task);
      } catch {
        task.reportError = "COMPLETION_REPORT_FAILED";
        await save(config, task);
      }
    }
  }
}
if (process.argv[2] === "--worker") {
  const config = await settings();
  const task = await load(config, process.argv[3]);
  task.ownerPid = process.pid;
  await save(config, task);
  await run2(config, task);
}
function runnerErrorLine(stderr) {
  const lines = String(stderr).replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").split(/\r?\n/).map((line2) => line2.trim()).filter(
    (line2) => line2 && !/^WARNING\b/i.test(line2) && !/^Reading additional input/i.test(line2)
  );
  const line = lines.at(-1);
  if (!line) return void 0;
  return redactSecrets(line).replace(/[^\s@<>()"']+@[^\s@<>()"']+\.[A-Za-z]{2,}/g, "[email]").slice(0, 240);
}
export {
  run2 as run,
  runnerErrorLine
};
