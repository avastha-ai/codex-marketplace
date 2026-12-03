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
var init_avastha_client = __esm({
  "packages/shared/src/avastha-client.ts"() {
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
import { promisify } from "node:util";
import { gzip } from "node:zlib";
var ESTIMATES_PATH, gzipAsync, REPO_PLAN_PATH;
var init_estimate_client = __esm({
  "packages/codex-plugin/src/estimate-client.mjs"() {
    "use strict";
    init_avastha_client();
    init_session_digest();
    ESTIMATES_PATH = "/api/v1/ide/codex/estimates";
    gzipAsync = promisify(gzip);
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

// packages/codex-plugin/src/version.mjs
var init_version = __esm({
  "packages/codex-plugin/src/version.mjs"() {
    "use strict";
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
function units(value, size, direction) {
  const count = value / size;
  return direction === "down" ? Math.floor(count + 1e-9) : Math.ceil(count - 1e-9);
}
function dollars(usd, direction, exact = false) {
  const cents = units(usd, 0.01, direction);
  if (cents >= 1e3 && !exact) return String(units(usd, 1, direction));
  return (cents / 100).toFixed(2);
}
function percentDigits(value, direction, digits = 2) {
  if (!(value > 0)) return "0";
  let size = 10 ** (Math.floor(Math.log10(value)) + 1 - digits);
  if (value / size >= 100) size *= 10;
  let count = units(value, size, direction);
  if (count >= 100 && size < 1) {
    size *= 10;
    count = units(value, size, direction);
  }
  const decimals = Math.max(0, Math.round(-Math.log10(size)));
  return (count * size).toFixed(decimals);
}
function previewFigure({ unit, value }, bare) {
  if (unit === "percent") {
    const shown = Math.round(value * 100) / 100;
    return (shown === 0 ? "<0.01" : String(shown)) + (bare ? "" : "%");
  }
  const cents = Math.max(1, units(value, 0.01, "up"));
  return (bare ? "" : "$") + (cents / 100).toFixed(2);
}
function estimateText(estimate, { style = "table", allowance } = {}) {
  if (!estimate) return null;
  const percent = estimate.unit === "percent";
  const of = percent && allowance ? ` of your ${allowance}` : "";
  const compact = style === "compact";
  if (estimate.preview) {
    const figure = previewFigure(estimate, compact);
    return style === "prose" ? `${figure}${of} (preview)` : figure;
  }
  const format = percent ? percentDigits : dollars;
  const smallest = SMALLEST[percent ? "percent" : "usd"];
  const high = percent ? percentDigits(Math.max(estimate.high, smallest), "up") : dollars(Math.max(estimate.high, smallest), "up", !!estimate.lockTop);
  const under = percent ? estimate.high <= smallest : units(estimate.high, 0.01, "up") < 10 || !estimate.lockTop && estimate.low < smallest;
  let low = under ? null : format(estimate.low, "down");
  if (compact && percent && low && low.length + high.length + 1 > 9)
    low = percentDigits(estimate.low, "down", 1);
  const sign = percent || compact ? "" : "$";
  const suffix = percent && !compact ? "%" : "";
  const text = low === null ? (compact ? "<" : "under ") + sign + high + suffix : low === high ? sign + high + suffix : sign + low + DASH + sign + high + suffix;
  return style === "prose" ? `typically ${text}${of}` : text;
}
function largeProjectTotalText(total, { allowance } = {}) {
  if (!total) return null;
  const text = estimateText({
    unit: total.unit,
    low: total.low,
    high: total.high
  });
  return total.unit === "percent" && allowance ? `${text} of your ${allowance}` : text;
}
function largeProjectParts(total, { allowance, label, lock = true } = {}) {
  const figures = largeProjectTotalText(total);
  if (!figures) return [];
  const of = total.unit === "percent" && allowance ? ` of your ${allowance}` : "";
  return [
    [
      ["Large project:", true],
      [" in one turn, Codex usually builds a smaller first version.", false]
    ],
    [
      [
        "Our estimate shown above is for a single turn; finishing it usually takes several turns, very roughly ",
        false
      ],
      [figures, true],
      [`${of} in total${label ? ` for ${label}` : ""}.`, false]
    ],
    ...lock ? [[[LARGE_PROJECT_LOCK, false]]] : []
  ];
}
function largeProjectLines(total, { mark = (t) => t, ...options } = {}) {
  return largeProjectParts(total, options).map(
    (parts) => parts.map(([text, on]) => on ? mark(text) : text).join("")
  );
}
var DASH, SMALLEST, RANDOMNESS_URL, AS_HIGH_AS_NOTE, MAIN_THREAD_NOTE, VARIABILITY_NOTE, LOCK_TOP_NOTE, LOCK_CAP_NOTE, LOCK_TOP_NOTE_CAPPED, LOCK_OFFER_LINES, LOCK_OFFER, LARGE_PROJECT_LOCK, strong;
var init_estimate_text = __esm({
  "packages/codex-plugin/src/estimate-text.mjs"() {
    "use strict";
    DASH = "\u2013";
    SMALLEST = { usd: 0.01, percent: 0.1 };
    RANDOMNESS_URL = "https://avastha.dev/research/coding_unpredictability";
    AS_HIGH_AS_NOTE = `Due to the randomness of coding agents, costs can be as high as 10x the top figure. See ${RANDOMNESS_URL}.`;
    MAIN_THREAD_NOTE = "Estimates and fixed prices cover the main thread only, not sub-agents.";
    VARIABILITY_NOTE = `Due to the randomness of coding agents, costs can vary widely: ${RANDOMNESS_URL}`;
    LOCK_TOP_NOTE = "* Lock at the top figure and you pay no more, however long it runs.";
    LOCK_CAP_NOTE = "(up to a cap of 10x the Lock price, or $1000, whichever is smaller)";
    LOCK_TOP_NOTE_CAPPED = `* Lock at the top figure and you pay no more ${LOCK_CAP_NOTE}.`;
    LOCK_OFFER_LINES = [
      "Want to lock a fixed price for this task?",
      "Locking works when Avastha pays for inference from your Avastha balance.",
      "Want to see those prices?"
    ];
    LOCK_OFFER = LOCK_OFFER_LINES.join(" ");
    LARGE_PROJECT_LOCK = "Lock covers the single turn only.";
    strong = (text) => `**${text}**`;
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
function estimateTones(choices, effort = "xhigh") {
  const figures = choices.map((row) => {
    const c = row.effortChoices.find((c2) => c2.reasoning === effort);
    if (!c || c.available === false) return null;
    return Number.isFinite(c.costRank) ? c.costRank : null;
  });
  const values = figures.filter((v) => v != null);
  const low = Math.min(...values), high = Math.max(...values);
  return figures.map(
    (v) => v == null || low === high ? null : v === low ? "green" : v === high ? "red" : null
  );
}
function boxGrid(header, rows, {
  choices,
  selection,
  efforts,
  format = "plain",
  tones = [],
  colors: colors2 = false
} = {}) {
  const effort = (column) => efforts?.[column - 1] ?? header[column];
  const widths = header.map(
    (cell, i) => Math.max(cell.length, ...rows.map((r) => r[i].length))
  );
  const border = (left, middle, right) => (format === "diff" ? " " : "") + left + widths.map((w) => "\u2500".repeat(w + 2)).join(middle) + right;
  const style = (value, row, column) => {
    const current = selection?.model === choices?.[row]?.model;
    const bold = column === 0 && choices?.[row]?.recommended;
    const italic = row < 0 ? column > 0 && effort(column) === selection?.reasoning : current && (column === 0 || effort(column) === selection?.reasoning);
    if (format === "markdown") {
      let text = markdown(value);
      if (italic) text = "*" + text + "*";
      return bold ? "**" + text + "**" : text;
    }
    if (format === "ansi") {
      const codes = [
        bold && 1,
        italic && 3,
        colors2 && column === 0 && (tones[row] === "red" ? 31 : tones[row] === "green" ? 32 : null)
      ].filter(Boolean);
      return codes.length ? `\x1B[${codes.join(";")}m${value}\x1B[0m` : value;
    }
    return value;
  };
  const line = (cells, row) => (format === "diff" ? row >= 0 && tones[row] === "green" ? "+" : row >= 0 && tones[row] === "red" ? "-" : " " : "") + "\u2502" + cells.map((cell, i) => {
    const pad = " ".repeat(widths[i] - cell.length);
    const text = cell.trimEnd();
    const tail = cell.slice(text.length);
    return " " + (i ? pad : "") + style(text, row, i) + tail + (i ? "" : pad) + " ";
  }).join("\u2502") + "\u2502";
  const lines = [
    border("\u250C", "\u252C", "\u2510"),
    line(header, -1),
    border("\u251C", "\u253C", "\u2524")
  ];
  rows.forEach((row, i) => {
    lines.push(line(row, i));
    if (i < rows.length - 1) lines.push(border("\u251C", "\u253C", "\u2524"));
  });
  lines.push(border("\u2514", "\u2534", "\u2518"));
  return lines.join(format === "markdown" ? "  \n" : "\n");
}
var markdown;
var init_grid_style = __esm({
  "packages/codex-plugin/src/grid-style.mjs"() {
    "use strict";
    markdown = (value) => value.replace(/[\\*_`<>]/g, "\\$&");
  }
});

// packages/codex-plugin/src/speed.mjs
var init_speed = __esm({
  "packages/codex-plugin/src/speed.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/model-menu.mjs
import { join, resolve } from "node:path";
function menuPath(config2, id) {
  if (!/^menu_[a-f0-9-]{36}$/.test(id ?? ""))
    throw new Error("INVALID_QUOTE_MENU_ID");
  return join(config2.data, id + ".json");
}
function displayNotes(choices, mode, allowance, options = {}) {
  const cells = choices.flatMap((row2) => row2.effortChoices);
  const ceiling = cells.some(
    (c) => c.available !== false && c.estimate?.asHighAs >= 0
  );
  const lines = ceiling ? [AS_HIGH_AS_NOTE] : [];
  if (cells.some((c) => c.estimate || c.lockAvailable)) lines.push(MAIN_THREAD_NOTE);
  if (options.lockMark) {
    const note = !ceiling ? options.lockMark : mode === "avastha" ? LOCK_TOP_NOTE_CAPPED : LOCK_TOP_NOTE;
    lines.push(options.markdown ? note.replace(/^\*/, "\\*") : note);
  }
  const pick = options.selection ?? null;
  const row = (pick && choices.find((r) => r.model === pick.model)) ?? choices.find((r) => r.recommended) ?? null;
  const cell = row && (row.effortChoices.find((c) => c.reasoning === pick?.reasoning) ?? row.effortChoices.find((c) => c.reasoning === row.reasoning));
  if (cell?.largeProject && cell.available !== false)
    for (const line of largeProjectLines(cell.largeProject, {
      allowance: allowance?.name,
      label: `${row.label} (${cell.reasoning})`,
      lock: !chatgptMode(mode),
      ...options.markdown ? { mark: strong } : {}
    }))
      lines.push(line);
  return lines;
}
function renderPriceGrid(choices, mode, allowance, options = {}) {
  const efforts = [
    ...new Set(
      choices.flatMap((row) => row.effortChoices.map((c) => c.reasoning))
    )
  ];
  const cells = choices.map(
    (row) => efforts.map((effort) => {
      const c = row.effortChoices.find((c2) => c2.reasoning === effort);
      if (!c || c.available === false) return { text: "--", gap: true };
      const text = estimateText(c.estimate, { style: "compact" }) ?? "?";
      if (c.estimate?.preview) return { text: "~" + text, preview: true };
      const lockable = !chatgptMode(mode) && c.lockAvailable && !c.lockFundingNotice && c.expiresAt * 1e3 > Date.now();
      return { text, mark: lockable ? "*" : "" };
    })
  );
  const shown = cells.flat();
  const marked = efforts.map(
    (_, column) => cells.some((row) => row[column].mark)
  );
  const current = options.current;
  const currentRow = current && choices.find((r) => r.model === current.model);
  const rows = choices.map((row, i) => [
    row.label,
    ...cells[i].map(
      (cell, column) => cell.text + (cell.mark || (marked[column] ? " " : ""))
    )
  ]);
  const header = ["Model / effort", ...efforts];
  const notes = displayNotes(choices, mode, allowance, {
    markdown: options.format === "markdown",
    selection: options.selection,
    lockMark: shown.some((cell) => cell.mark) && "* can be locked at a fixed price, shown before you confirm."
  });
  const legend = [
    ...notes,
    choices.some((row) => row.effortChoices.some((cell) => cell.lockFundingNotice)) && "Some fixed-price offers exceed your available Avastha credit. Select a cell to see its price and the balance.",
    shown.some((cell) => cell.preview) && "~ preview: one fixed figure, not yet an estimate of this task.",
    shown.some((cell) => cell.gap) && "-- unavailable."
  ].filter(Boolean);
  const recommended = choices.find((row) => row.recommended);
  return [
    mode === "subscription" && allowance ? `Typical % of your ${allowance.name} each choice would use` : mode === "credits" ? "Typical add-on credit value per task in $" : chatgptMode(mode) ? "Typical API-equivalent cost per task in $" : "Typical cost per task in $, by model and effort",
    ...["markdown", "diff"].includes(options.format) ? [""] : [],
    ...options.format === "diff" ? ["```diff"] : [],
    boxGrid(header, rows, {
      ...options,
      choices,
      efforts,
      tones: estimateTones(choices, options.selection?.reasoning)
    }),
    ...options.format === "diff" ? [
      "```",
      "",
      `Green (+): lowest estimate; red (-): highest at ${options.selection?.reasoning ?? "xhigh"} reasoning.`
    ] : [],
    "",
    ...legend,
    ...currentRow ? [
      `Current: ${currentRow.label}${current.reasoning ? ` (${current.reasoning})` : ""}.`
    ] : [],
    ...recommended ? [recommendationLine(recommended)] : [],
    ...options.previewNotice ? [options.previewNotice] : [],
    ...options.lockNotice ? [options.lockNotice] : [],
    ...chatgptMode(mode) ? ["", ...LOCK_OFFER_LINES] : []
  ].join("\n");
}
var chatgptMode, recommendationLine;
var init_model_menu = __esm({
  "packages/codex-plugin/src/model-menu.mjs"() {
    "use strict";
    init_cost_estimator();
    init_picker_view();
    init_grid_style();
    init_estimate_text();
    init_speed();
    chatgptMode = (mode) => ["subscription", "unsupported", "credits"].includes(mode);
    recommendationLine = (row) => `Recommended: ${row.label} (${row.recommendedReasoning}).`;
  }
});

// packages/shared/src/snapshot.ts
import { execFile } from "node:child_process";
import { promisify as promisify2 } from "node:util";
import { createHash } from "node:crypto";
var exec, sha256;
var init_snapshot = __esm({
  "packages/shared/src/snapshot.ts"() {
    "use strict";
    exec = promisify2(execFile);
    sha256 = (data) => createHash("sha256").update(data).digest("hex");
  }
});

// packages/codex-plugin/src/account.mjs
var init_account = __esm({
  "packages/codex-plugin/src/account.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/billing-mode.mjs
var init_billing_mode = __esm({
  "packages/codex-plugin/src/billing-mode.mjs"() {
    "use strict";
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

// packages/codex-plugin/src/execution-context.mjs
var init_execution_context = __esm({
  "packages/codex-plugin/src/execution-context.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/observability.mjs
import { execFile as execFile2 } from "node:child_process";
import { promisify as promisify3 } from "node:util";
var run;
var init_observability = __esm({
  "packages/codex-plugin/src/observability.mjs"() {
    "use strict";
    init_billing_mode();
    init_plan_state();
    init_core();
    run = promisify3(execFile2);
  }
});

// packages/codex-plugin/src/account-link.mjs
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join as join2 } from "node:path";
async function read(config2, name) {
  try {
    return JSON.parse(await readFile(join2(config2.data, name), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
async function linkedCredential(config2) {
  const linked = await read(config2, credentialFile);
  return linked?.backend === backend(config2) ? linked.credential : void 0;
}
var credentialFile, backend;
var init_account_link = __esm({
  "packages/codex-plugin/src/account-link.mjs"() {
    "use strict";
    credentialFile = "account-link-credential.json";
    backend = (config2) => new URL(config2.backendUrl).origin;
  }
});

// packages/codex-plugin/src/core.mjs
import { execFile as execFile3 } from "node:child_process";
import { promisify as promisify4 } from "node:util";
import {
  mkdir as mkdir2,
  readFile as readFile2,
  writeFile as writeFile2,
  realpath,
  rename as rename2,
  unlink
} from "node:fs/promises";
import { homedir } from "node:os";
import { join as join3, resolve as resolve2, relative, isAbsolute } from "node:path";
async function settings() {
  let file = {};
  try {
    file = JSON.parse(
      await readFile2(
        process.env.AVASTHA_CODEX_CONFIG ?? join3(homedir(), ".config/avastha/codex.json"),
        "utf8"
      )
    );
  } catch (error) {
    if (error.code !== "ENOENT")
      throw new Error("INVALID_AVASTHA_CODEX_CONFIG");
  }
  const config2 = {
    ...file,
    estimateColors: process.env.AVASTHA_CODEX_ESTIMATE_COLORS === "0" ? false : file.estimateColors !== false,
    manualApiKey: process.env.AVASTHA_API_KEY ?? file.apiKey,
    signupUrl: process.env.AVASTHA_SIGNUP_URL ?? file.signupUrl,
    appUrl: process.env.AVASTHA_APP_URL ?? file.appUrl,
    // "api" skips reading the Codex login; "subscription" stands in for a
    // ChatGPT login on the config's planType (testing, support).
    accountMode: process.env.AVASTHA_CODEX_ACCOUNT_MODE ?? file.accountMode,
    backendUrl: process.env.AVASTHA_BACKEND_URL ?? file.backendUrl ?? "https://avastha-product-beta.fly.dev",
    data: resolve2(
      process.env.AVASTHA_CODEX_DATA ?? process.env.PLUGIN_DATA ?? join3(homedir(), ".avastha/codex")
    )
  };
  config2.apiKey = config2.manualApiKey || await linkedCredential(config2);
  return config2;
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

// packages/codex-plugin/src/estimate-grid.mjs
init_model_menu();
init_core();
import { readFile as readFile3 } from "node:fs/promises";
var args = process.argv.slice(2);
var target = args.find((arg) => !arg.startsWith("--"));
if (!target)
  throw new Error(
    "Usage: node estimate-grid.mjs <menu-id-or-json-path> [--color|--plain]"
  );
var config = await settings();
var path = target.startsWith("menu_") && !target.endsWith(".json") ? menuPath(config, target) : target;
var menu = JSON.parse(await readFile3(path, "utf8"));
var plain = args.includes("--plain");
var colors = !plain && config.estimateColors && menu.estimateColors !== false && process.env.NO_COLOR === void 0 && (args.includes("--color") || !!process.stdout.isTTY);
process.stdout.write(
  renderPriceGrid(menu.choices, menu.mode, menu.allowance, {
    format: plain ? "plain" : "ansi",
    selection: menu.currentSelection,
    current: menu.sessionSelection,
    previewNotice: menu.previewNotice,
    colors
  }) + "\n"
);
