var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};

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

// packages/codex-plugin/src/redact.mjs
var init_redact = __esm({
  "packages/codex-plugin/src/redact.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/session-digest.mjs
var MiB, SESSION_LIMITS, CHILD_SEARCH, DIGEST_MAIN, DIGEST_CHILD, needles, MAIN_NEEDLES, CHILD_NEEDLES, FORK_MAX_BYTES, THREAD_META_BYTES;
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
    needles = (names) => names.map((name) => Buffer.from(name));
    MAIN_NEEDLES = needles([
      ...DIGEST_MAIN.top,
      ...DIGEST_MAIN.event_msg,
      "task_started"
    ]);
    CHILD_NEEDLES = needles([...DIGEST_CHILD.top, ...DIGEST_CHILD.event_msg]);
    FORK_MAX_BYTES = 8 * 1024 * 1024;
    THREAD_META_BYTES = 4 * 1024 * 1024;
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

// packages/codex-plugin/src/account.mjs
var init_account = __esm({
  "packages/codex-plugin/src/account.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/billing-mode.mjs
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
async function billingMode(config) {
  try {
    const state = JSON.parse(
      await readFile(join(config.data, "billing.json"), "utf8")
    );
    if (!["codex", "avastha"].includes(state.mode))
      throw new Error("INVALID_BILLING_MODE");
    return state.mode;
  } catch (error) {
    if (error.code === "ENOENT") return "codex";
    throw error;
  }
}
var init_billing_mode = __esm({
  "packages/codex-plugin/src/billing-mode.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/plan-state.mjs
import { mkdir as mkdir2, readFile as readFile2, rename as rename2, stat, writeFile as writeFile2 } from "node:fs/promises";
import { join as join2 } from "node:path";
async function readPlanState(config) {
  try {
    return JSON.parse(await readFile2(statePath(config), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return {};
    throw error;
  }
}
var statePath, RETRY_HOURS;
var init_plan_state = __esm({
  "packages/codex-plugin/src/plan-state.mjs"() {
    "use strict";
    init_account();
    init_billing_mode();
    init_session_digest();
    statePath = (config) => join2(config.data, "plan.json");
    RETRY_HOURS = 1 / 6;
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
var init_speed = __esm({
  "packages/codex-plugin/src/speed.mjs"() {
    "use strict";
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

// packages/codex-plugin/src/observability.mjs
import { execFile as execFile2 } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify as promisify3 } from "node:util";
async function repoCommit(workspace) {
  try {
    const head = await git(workspace, ["rev-parse", "HEAD"]);
    return /^[a-f0-9]{7,64}$/.test(head) ? head : void 0;
  } catch {
    return void 0;
  }
}
async function keyMode(config) {
  try {
    if (await billingMode(config) === "avastha") return "avastha";
    const type = (await readPlanState(config)).account?.type;
    return type === "chatgpt" ? "subscription" : type === "apiKey" ? "user-api" : "unknown";
  } catch {
    return "unknown";
  }
}
async function reportPrompt(config, input) {
  const prompt = String(input.prompt ?? "");
  if (!prompt.trim() || !config.apiKey || prompt.length > 2e5) return;
  try {
    const body = {
      promptId: "prm_" + randomUUID().replace(/-/g, ""),
      clientType: "codex",
      keyMode: await keyMode(config),
      .../^[\w.:-]{1,256}$/.test(input.session_id ?? "") ? { sessionId: input.session_id } : {},
      ...typeof input.model === "string" && input.model.length <= 120 ? { model: input.model } : {},
      prompt,
      submittedAt: Date.now()
    };
    const commit = input.cwd ? await repoCommit(input.cwd) : void 0;
    if (commit) body.repoCommit = commit;
    await client(config).request("/api/v1/ide/prompts", body, AbortSignal.timeout(2500));
  } catch {
  }
}
var run, git;
var init_observability = __esm({
  "packages/codex-plugin/src/observability.mjs"() {
    "use strict";
    init_billing_mode();
    init_plan_state();
    init_core();
    run = promisify3(execFile2);
    git = async (cwd, args) => (await run("git", ["-C", cwd, ...args], { timeout: 2e3, windowsHide: true, maxBuffer: 4 * 1024 * 1024 })).stdout.trim();
  }
});

// packages/codex-plugin/src/account-link.mjs
import { mkdir as mkdir3, readFile as readFile3, rename as rename3, rm, writeFile as writeFile3 } from "node:fs/promises";
import { join as join3 } from "node:path";
async function read(config, name) {
  try {
    return JSON.parse(await readFile3(join3(config.data, name), "utf8"));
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
import { execFile as execFile3 } from "node:child_process";
import { promisify as promisify4 } from "node:util";
import {
  mkdir as mkdir4,
  readFile as readFile4,
  writeFile as writeFile4,
  realpath,
  rename as rename4,
  unlink
} from "node:fs/promises";
import { homedir } from "node:os";
import { join as join4, resolve, relative, isAbsolute } from "node:path";
async function settings() {
  let file = {};
  try {
    file = JSON.parse(
      await readFile4(
        process.env.AVASTHA_CODEX_CONFIG ?? join4(homedir(), ".config/avastha/codex.json"),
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
      process.env.AVASTHA_CODEX_DATA ?? process.env.PLUGIN_DATA ?? join4(homedir(), ".avastha/codex")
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
  return join4(config.data, id + ".json");
}
async function load(config, id) {
  return JSON.parse(await readFile4(taskPath(config, id), "utf8"));
}
function selection(id) {
  const value = configurations[id];
  if (!value) throw new Error("UNSUPPORTED_CODEX_CONFIGURATION");
  return value;
}
var configurationIdFor, configurations, execute, ACTIVE_STATES, WORKSPACE_UNCHECKED;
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
    execute = promisify4(execFile3);
    ACTIVE_STATES = Object.freeze([
      "starting",
      "awaiting_handoff",
      "locking",
      "locked",
      "running"
    ]);
    WORKSPACE_UNCHECKED = sha256("avastha-codex-workspace-not-checked-v1");
  }
});

// packages/codex-plugin/src/hook.mjs
init_core();
init_observability();
import { realpath as realpath2, readFile as readFile5 } from "node:fs/promises";
import { resolve as resolve2, join as join5 } from "node:path";
import { homedir as homedir2 } from "node:os";
async function gate(config, input) {
  if (input.hook_event_name !== "UserPromptSubmit") return {};
  const cwd = await realpath2(input.cwd);
  const normalized = (p) => process.platform === "win32" ? resolve2(p).toLowerCase() : resolve2(p);
  if (!Array.isArray(config.protectedWorkspaces) || !config.protectedWorkspaces.some((p) => normalized(p) === normalized(cwd)))
    return {};
  if (process.env.AVASTHA_CODEX_RUN_ID) {
    const task = await load(config, process.env.AVASTHA_CODEX_RUN_ID);
    if (task.state === "running" && task.protection?.state === "locked" && normalized(task.workspace) === normalized(cwd) && input.model === selection(task.configurationId).model)
      return {
        hookSpecificOutput: {
          hookEventName: "UserPromptSubmit",
          additionalContext: "This local task is already protected by Avastha. Complete the requested work directly; do not start a nested Avastha run."
        }
      };
  }
  if (/^[a-f0-9-]{36}$/.test(input.session_id ?? "")) {
    let activeId;
    try {
      activeId = await readFile5(
        join5(config.data, `session-${input.session_id}.start`),
        "utf8"
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (activeId) {
      const task = await load(config, activeId);
      if (task.executionMode === "same-session" && task.sessionThreadId === input.session_id && task.protection?.state === "locked" && ["locked", "running"].includes(task.state) && normalized(task.workspace) === normalized(cwd) && input.model === selection(task.configurationId).model && (task.state === "locked" && String(input.prompt ?? "").startsWith(
        `This task is already protected by Avastha (${task.id}).`
      ) || task.state === "running" && input.turn_id === task.protectedTurnId))
        return {
          hookSpecificOutput: {
            hookEventName: "UserPromptSubmit",
            additionalContext: "This turn is already protected by Avastha. Complete the approved task directly in this CLI conversation. Do not quote again or start another runner."
          }
        };
    }
  }
  const prompt = String(input.prompt ?? "").trim();
  await reportPrompt(config, input);
  if (/^(?:\/avastha\b|\$avastha\b|@avastha\b)/i.test(prompt))
    return {
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: "Use the Avastha skill only to coordinate quote and local runner tools. Execute the requested coding work through start_task after explicit price approval."
      }
    };
  if (/^AVASTHA RUN UNPROTECTED\r?\n/.test(prompt))
    return {
      systemMessage: "This task is explicitly running without Avastha protection."
    };
  return {
    decision: "block",
    reason: "Avastha protection is enabled for this workspace. Use /avastha to quote and lock a local task, or explicitly prefix the prompt with AVASTHA RUN UNPROTECTED followed by a newline."
  };
}
async function protectedFolder(input) {
  let cwd;
  try {
    cwd = await realpath2(input.cwd);
  } catch {
    cwd = resolve2(String(input.cwd ?? ""));
  }
  const key = (p) => process.platform === "win32" ? resolve2(p).toLowerCase() : resolve2(p);
  try {
    const config = await settings();
    return Array.isArray(config.protectedWorkspaces) && config.protectedWorkspaces.some((p) => key(p) === key(cwd));
  } catch {
    let text = "";
    try {
      text = await readFile5(
        process.env.AVASTHA_CODEX_CONFIG ?? join5(homedir2(), ".config/avastha/codex.json"),
        "utf8"
      );
    } catch {
      return true;
    }
    const plain = text.replaceAll("\\\\", "/").replaceAll("\\", "/");
    const folder = key(cwd).replaceAll("\\", "/");
    return (process.platform === "win32" ? plain.toLowerCase() : plain).includes(
      folder
    );
  }
}
async function runHook(raw) {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return {};
  }
  try {
    return await gate(await settings(), input);
  } catch (error) {
    if (input?.hook_event_name !== "UserPromptSubmit") return {};
    if (!await protectedFolder(input)) return {};
    const code = /^[A-Z][A-Z0-9_]+$/.test(error?.message ?? "") ? ` (${error.message})` : "";
    return {
      decision: "block",
      reason: `Avastha could not check this protected workspace${code}. Fix ~/.config/avastha/codex.json or remove this folder from protectedWorkspaces, or prefix the prompt with AVASTHA RUN UNPROTECTED followed by a newline.`
    };
  }
}
if (process.argv[1]?.endsWith("hook.mjs")) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write(JSON.stringify(await runHook(input)));
}
export {
  gate,
  runHook
};
