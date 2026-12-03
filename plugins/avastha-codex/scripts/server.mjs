var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// packages/codex-plugin/src/version.mjs
var PLUGIN_VERSION;
var init_version = __esm({
  "packages/codex-plugin/src/version.mjs"() {
    "use strict";
    PLUGIN_VERSION = "0.8.30";
  }
});

// packages/codex-plugin/src/session-rpc.mjs
import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { EventEmitter } from "node:events";
var SessionRpc;
var init_session_rpc = __esm({
  "packages/codex-plugin/src/session-rpc.mjs"() {
    "use strict";
    init_version();
    SessionRpc = class extends EventEmitter {
      constructor(launch = spawn) {
        super();
        this.launch = launch;
        this.pending = /* @__PURE__ */ new Map();
        this.sequence = 0;
        this.buffer = Buffer.alloc(0);
        this.fragments = [];
        this.fragmentBytes = 0;
      }
      async connect() {
        this.child = this.launch(
          process.env.CODEX_BIN ?? "codex",
          ["app-server", "proxy"],
          {
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true
          }
        );
        this.child.stderr.on("data", () => {
        });
        this.child.stdin.on("error", () => this.fail());
        this.child.on("error", () => this.fail());
        this.child.on("exit", () => this.fail());
        const key = randomBytes(16).toString("base64");
        this.accept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
        const upgraded = new Promise((resolve5, reject) => {
          this.upgrade = { resolve: resolve5, reject };
          this.upgradeTimer = setTimeout(() => this.fail(), 1e4);
        });
        this.child.stdout.on("data", (b) => {
          try {
            this.receive(b);
          } catch {
            this.fail();
          }
        });
        this.child.stdin.write(
          `GET / HTTP/1.1\r
Host: localhost\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Version: 13\r
Sec-WebSocket-Key: ${key}\r
\r
`
        );
        await upgraded;
        await this.request("initialize", {
          clientInfo: {
            name: "avastha_codex",
            title: "Avastha",
            version: PLUGIN_VERSION
          },
          capabilities: { experimentalApi: true }
        });
        this.send({ method: "initialized" });
        return this;
      }
      receive(chunk) {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (this.buffer.length > 8 * 1024 * 1024)
          throw new Error("FRAME_TOO_LARGE");
        if (this.upgrade) {
          const end = this.buffer.indexOf("\r\n\r\n");
          if (end < 0) return;
          const headers = this.buffer.subarray(0, end).toString();
          const accept = headers.match(/^sec-websocket-accept:\s*(.+)$/im)?.[1].trim();
          if (!/^HTTP\/1\.1 101\b/.test(headers) || accept !== this.accept)
            throw new Error("UPGRADE_FAILED");
          this.buffer = this.buffer.subarray(end + 4);
          clearTimeout(this.upgradeTimer);
          this.upgrade.resolve();
          this.upgrade = void 0;
        }
        while (this.buffer.length >= 2) {
          const first = this.buffer[0], second = this.buffer[1];
          if (first & 112 || second & 128) throw new Error("INVALID_FRAME");
          let length = second & 127, offset = 2;
          if (length === 126) {
            if (this.buffer.length < 4) return;
            length = this.buffer.readUInt16BE(2);
            offset = 4;
          } else if (length === 127) {
            if (this.buffer.length < 10) return;
            const wide = this.buffer.readBigUInt64BE(2);
            if (wide > 8n * 1024n * 1024n) throw new Error("FRAME_TOO_LARGE");
            length = Number(wide);
            offset = 10;
          }
          if (this.buffer.length < offset + length) return;
          const body = this.buffer.subarray(offset, offset + length);
          this.buffer = this.buffer.subarray(offset + length);
          const opcode = first & 15;
          if (opcode >= 8 && (!(first & 128) || length > 125))
            throw new Error("INVALID_FRAME");
          if (opcode === 8) {
            this.fail();
            return;
          }
          if (opcode === 9) {
            this.frame(body, 10);
            continue;
          }
          if (opcode === 10) continue;
          if (![0, 1].includes(opcode) || opcode === 0 !== this.fragments.length > 0)
            throw new Error("INVALID_FRAME");
          this.fragments.push(body);
          this.fragmentBytes += body.length;
          if (this.fragmentBytes > 8 * 1024 * 1024)
            throw new Error("FRAME_TOO_LARGE");
          if (!(first & 128)) continue;
          const message = JSON.parse(Buffer.concat(this.fragments).toString());
          this.fragments = [];
          this.fragmentBytes = 0;
          if (message.id !== void 0 && this.pending.has(message.id)) {
            const call = this.pending.get(message.id);
            this.pending.delete(message.id);
            clearTimeout(call.timer);
            if (message.error)
              call.reject(
                Object.assign(new Error("CODEX_SESSION_REQUEST_REJECTED"), {
                  rpcError: message.error
                })
              );
            else call.resolve(message.result);
          } else if (message.id !== void 0 && message.method) {
            this.emit("serverRequest", message);
          } else if (message.method) this.emit("notification", message);
        }
      }
      frame(body, opcode = 1) {
        const length = body.length;
        const header = Buffer.alloc(length < 126 ? 2 : length < 65536 ? 4 : 10);
        header[0] = 128 | opcode;
        header[1] = 128 | (length < 126 ? length : length < 65536 ? 126 : 127);
        if (header.length === 4) header.writeUInt16BE(length, 2);
        if (header.length === 10) header.writeBigUInt64BE(BigInt(length), 2);
        const mask2 = randomBytes(4), masked = Buffer.from(body);
        for (let i = 0; i < masked.length; i++) masked[i] ^= mask2[i % 4];
        this.child.stdin.write(Buffer.concat([header, mask2, masked]));
      }
      send(message) {
        this.frame(Buffer.from(JSON.stringify(message)));
      }
      request(method, params) {
        if (this.closed)
          return Promise.reject(new Error("CODEX_SESSION_UNAVAILABLE"));
        const id2 = ++this.sequence;
        return new Promise((resolve5, reject) => {
          const timer = setTimeout(() => {
            this.pending.delete(id2);
            reject(new Error("CODEX_SESSION_REQUEST_TIMEOUT"));
          }, 1e4);
          this.pending.set(id2, { resolve: resolve5, reject, timer });
          try {
            this.send({ id: id2, method, params });
          } catch {
            clearTimeout(timer);
            this.pending.delete(id2);
            reject(new Error("CODEX_SESSION_UNAVAILABLE"));
          }
        });
      }
      fail() {
        if (this.closed) return;
        clearTimeout(this.upgradeTimer);
        this.upgrade?.reject(new Error("CODEX_SESSION_UNAVAILABLE"));
        this.upgrade = void 0;
        for (const call of this.pending.values()) {
          clearTimeout(call.timer);
          call.reject(new Error("CODEX_SESSION_UNAVAILABLE"));
        }
        this.pending.clear();
        this.child?.kill();
        if (!this.closed) {
          this.closed = true;
          this.emit("disconnected");
        }
      }
      close() {
        this.fail();
      }
    };
  }
});

// packages/codex-plugin/src/execution-context.mjs
function executionHost(host, environment = process.env) {
  if (host !== void 0 && !["desktop", "cli"].includes(host))
    throw new Error("INVALID_CODEX_HOST");
  return host ?? (/^codex desktop$/i.test(
    environment.CODEX_INTERNAL_ORIGINATOR_OVERRIDE ?? ""
  ) ? "desktop" : "cli");
}
var init_execution_context = __esm({
  "packages/codex-plugin/src/execution-context.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/billing-mode.mjs
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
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
async function setBillingMode(config, mode) {
  if (!["codex", "avastha"].includes(mode))
    throw new Error("INVALID_BILLING_MODE");
  await mkdir(config.data, { recursive: true, mode: 448 });
  const path = join(config.data, "billing.json");
  const temporary = path + "." + randomUUID() + ".tmp";
  await writeFile(temporary, JSON.stringify({ mode }), {
    flag: "wx",
    mode: 384
  });
  await rename(temporary, path);
  return {
    mode,
    changed: true,
    creditReserved: false,
    nextStep: "Billing preference saved for future quotes. Request a fresh quote before Lock. Running tasks keep their approved billing mode. This does not sign in or out of Codex."
  };
}
var init_billing_mode = __esm({
  "packages/codex-plugin/src/billing-mode.mjs"() {
    "use strict";
  }
});

// packages/codex-plugin/src/account.mjs
import { spawn as spawn2, execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
async function askCodex(method, { launch = spawn2, timeoutMs = 15e3 } = {}) {
  const child = launch(
    process.env.CODEX_BIN ?? "codex",
    ["app-server", "--stdio"],
    {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true
    }
  );
  const pending = /* @__PURE__ */ new Map();
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error("CODEX_ACCOUNT_UNAVAILABLE"));
    else waiter.resolve(message.result);
  });
  const failAll = () => {
    for (const waiter of pending.values())
      waiter.reject(new Error("CODEX_ACCOUNT_UNAVAILABLE"));
    pending.clear();
  };
  child.on("error", failAll);
  child.on("exit", failAll);
  child.stdin.on("error", failAll);
  let sequence = 0;
  const request = (method2, params) => new Promise((resolve5, reject) => {
    const id2 = ++sequence;
    pending.set(id2, { resolve: resolve5, reject });
    child.stdin.write(JSON.stringify({ id: id2, method: method2, params }) + "\n");
  });
  const timer = setTimeout(failAll, timeoutMs);
  try {
    await request("initialize", {
      clientInfo: { name: "avastha_codex_account", version: "1" },
      capabilities: { experimentalApi: true }
    });
    return await request(method, {});
  } finally {
    clearTimeout(timer);
    lines.close();
    child.kill();
  }
}
async function readCodexAccount(options) {
  const account = await askCodex("account/read", options);
  return {
    type: account?.account?.type ?? null,
    planType: account?.account?.planType ?? null
  };
}
function codexUsageSnapshot(result) {
  const buckets = result?.rateLimitsByLimitId;
  const limits = buckets?.codex ?? result?.rateLimits;
  const validBucket = !limits?.limitId || limits.limitId === "codex";
  const windows = validBucket ? [limits?.primary, limits?.secondary].filter((w) => w && Number.isFinite(w.usedPercent)).map((w) => ({
    minutes: w.windowDurationMins,
    usedPercent: w.usedPercent,
    resetsAt: w.resetsAt ?? null
  })) : [];
  return {
    windows,
    credits: validBucket ? limits?.credits ?? null : null,
    ordinaryUsageAllowed: validBucket ? result?.ordinaryUsageAllowed ?? null : null,
    spendBlocked: limits?.spendControlReached === true || limits?.individualLimit?.remainingPercent <= 0 && limits?.individualLimit?.remainingPercent != null || /^(workspace_)/.test(limits?.rateLimitReachedType ?? "")
  };
}
async function readCodexBillingUsage(options) {
  return codexUsageSnapshot(await askCodex("account/rateLimits/read", options));
}
function usesAddonCredits(snapshot, now = Date.now()) {
  if (!snapshot || Array.isArray(snapshot) || snapshot.spendBlocked)
    return false;
  const credits = snapshot.credits;
  if (credits?.hasCredits !== true && credits?.unlimited !== true) return false;
  if (!credits.unlimited && credits.balance != null && (!Number.isFinite(Number(credits.balance)) || Number(credits.balance) <= 0))
    return false;
  if (snapshot.ordinaryUsageAllowed != null)
    return snapshot.ordinaryUsageAllowed === false;
  return snapshot.windows?.some(
    (w) => w.usedPercent >= 100 && (w.resetsAt == null || w.resetsAt * 1e3 > now)
  ) ?? false;
}
async function readLoginMethod(run2 = promisify(execFile)) {
  try {
    const { stdout, stderr } = await run2(
      process.env.CODEX_BIN ?? "codex",
      ["login", "status"],
      { timeout: 15e3, windowsHide: true }
    );
    const text = stdout + stderr;
    if (/ChatGPT/i.test(text)) return { type: "chatgpt", planType: null };
    if (/API key/i.test(text)) return { type: "apiKey", planType: null };
  } catch {
  }
  return { type: null, planType: null };
}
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
function redactValue(value) {
  let changed = false;
  const walk = (node) => {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (typeof node[i] === "string") {
          const next = redactSecrets(node[i]);
          if (next !== node[i]) node[i] = next, changed = true;
        } else if (node[i] && typeof node[i] === "object") walk(node[i]);
      }
    } else if (node && typeof node === "object") {
      for (const key of Object.keys(node)) {
        if (typeof node[key] === "string") {
          const next = redactSecrets(node[key]);
          if (next !== node[key]) node[key] = next, changed = true;
        } else if (node[key] && typeof node[key] === "object") walk(node[key]);
      }
    }
  };
  walk(value);
  return changed;
}
function maskFields(root, fields) {
  let changed = false;
  const visit = (node, path, i) => {
    if (!node || typeof node !== "object") return;
    const keys = path[i] === "*" ? Array.isArray(node) ? node.keys() : [] : [path[i]];
    for (const key of keys) {
      const value = node[key];
      if (i < path.length - 1) visit(value, path, i + 1);
      else if (typeof value === "string" && /[^*]/.test(value)) {
        node[key] = mask(value);
        changed = true;
      }
    }
  };
  for (const path of fields) visit(root, path, 0);
  return changed;
}
function maskMetadata(record) {
  const fields = record && typeof record === "object" ? METADATA_FIELDS[record.type] : null;
  return fields ? maskFields(record.payload, fields) : false;
}
var mask, SECRET_TOKENS, SECRET_VALUES, harmless, METADATA_FIELDS;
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
    METADATA_FIELDS = {
      session_meta: [
        ["creator_user_id"],
        ["creator_account_id"],
        ["cwd"],
        ["runtime_workspace_roots", "*"],
        ["git", "repository_url"],
        ["git", "branch"],
        ["git", "commit_hash"]
      ],
      turn_context: [
        ["cwd"],
        ["workspace_roots", "*"],
        ["sandbox_policy", "writable_roots", "*"],
        ["file_system_sandbox_policy", "entries", "*", "path", "path"],
        ["permission_profile", "file_system", "entries", "*", "path", "path"]
      ]
    };
  }
});

// packages/codex-plugin/src/session-digest.mjs
var session_digest_exports = {};
__export(session_digest_exports, {
  CUT_FILL: () => CUT_FILL,
  CUT_HEAD: () => CUT_HEAD,
  CUT_TAIL: () => CUT_TAIL,
  DIGEST_CHILD: () => DIGEST_CHILD,
  DIGEST_MAIN: () => DIGEST_MAIN,
  FORK_MAX_BYTES: () => FORK_MAX_BYTES,
  OUTPUT_TYPES: () => OUTPUT_TYPES,
  SESSION_LIMITS: () => SESSION_LIMITS,
  codePointLength: () => codePointLength,
  codexHome: () => codexHome,
  cutOutput: () => cutOutput,
  digestChild: () => digestChild,
  digestMain: () => digestMain,
  digestRollout: () => digestRollout,
  findChildren: () => findChildren,
  findRollout: () => findRollout,
  forkableRollout: () => forkableRollout,
  instant: () => instant,
  quoteTail: () => quoteTail,
  sessionDigest: () => sessionDigest,
  sessionTooLarge: () => sessionTooLarge,
  threadCwd: () => threadCwd
});
import { createReadStream } from "node:fs";
import { open, readFile as readFile2, readdir, stat } from "node:fs/promises";
import { isUtf8 } from "node:buffer";
import { homedir } from "node:os";
import { join as join2 } from "node:path";
function loads(text) {
  try {
    const value = JSON.parse(
      text.charCodeAt(0) === 65279 ? text.slice(1) : text
    );
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}
function codePointLength(text) {
  let length = text.length;
  for (let i = 0; i + 1 < text.length; i++)
    if (isHigh(text.charCodeAt(i)) && isLow(text.charCodeAt(i + 1))) {
      length--;
      i++;
    }
  return length;
}
function cutOutput(text) {
  if (text.length <= CUT_HEAD + CUT_TAIL) return null;
  const length = codePointLength(text);
  if (length <= CUT_HEAD + CUT_TAIL) return null;
  let head = 0;
  for (let n = 0; n < CUT_HEAD; n++)
    head += isHigh(text.charCodeAt(head)) && isLow(text.charCodeAt(head + 1)) ? 2 : 1;
  let tail = text.length;
  for (let n = 0; n < CUT_TAIL; n++)
    tail -= isLow(text.charCodeAt(tail - 1)) && isHigh(text.charCodeAt(tail - 2)) ? 2 : 1;
  return text.slice(0, head) + CUT_FILL.repeat(length - CUT_HEAD - CUT_TAIL) + text.slice(tail);
}
function cutLine(record, text) {
  if (record.type !== "response_item") return text;
  const payload = record.payload;
  if (!isObject(payload)) return text;
  const type = payload.type;
  if (OUTPUT_TYPES.has(type) && typeof payload.output === "string") {
    const output = cutOutput(payload.output);
    if (output === null) return text;
    payload.output = output;
    return JSON.stringify(record);
  }
  if (type === "reasoning" && (truthy(payload.encrypted_content) || truthy(payload.summary))) {
    payload.encrypted_content = null;
    payload.summary = [];
    return JSON.stringify(record);
  }
  return text;
}
function wanted(keep, type, payloadType, turnStarts) {
  if (type === "event_msg")
    return payloadType === void 0 || keep.event_msg.has(payloadType) || turnStarts && payloadType === "task_started";
  return keep.top.has(type) || turnStarts && type === "turn_context";
}
async function eachLine(path, line, maxBytes) {
  const stream = createReadStream(path, { highWaterMark: 4 * MiB });
  let parts = [];
  let size = 0;
  let oversize = false;
  const pending = (piece) => {
    if (oversize) return;
    if (size + piece.length > maxBytes) {
      oversize = true;
      parts = [
        Buffer.concat([...parts, piece], Math.min(1024, size + piece.length))
      ];
    } else parts.push(Buffer.from(piece));
    size += piece.length;
  };
  const flush = () => {
    const whole = parts.length === 1 ? parts[0] : Buffer.concat(parts);
    const result = line(whole, oversize);
    parts = [];
    size = 0;
    oversize = false;
    return result;
  };
  try {
    for await (const chunk of stream) {
      let start = 0;
      for (; ; ) {
        const end = chunk.indexOf(10, start);
        if (end === -1) break;
        let result;
        if (size === 0 && !oversize) {
          const piece = chunk.subarray(start, end);
          result = piece.length > maxBytes ? line(piece.subarray(0, 1024), true) : line(piece, false);
        } else {
          pending(chunk.subarray(start, end));
          result = flush();
        }
        if (result === false) return;
        start = end + 1;
      }
      if (start < chunk.length) pending(chunk.subarray(start));
    }
    if (size > 0 || oversize) flush();
  } finally {
    stream.destroy();
  }
}
function instant(value) {
  if (typeof value !== "string") return null;
  const m = ISO_TIME.exec(value);
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  if (!Number.isFinite(ms)) return null;
  let ns = BigInt(ms) * 1000000n + BigInt((m[7] ?? "").padEnd(9, "0").slice(0, 9));
  if (m[9]) {
    const offset = (+m[10] * 60 + +(m[11] ?? 0)) * 6e10;
    ns += m[9] === "+" ? -BigInt(offset) : BigInt(offset);
  }
  return ns;
}
function atOrAfter(value, cut) {
  if (typeof value !== "string" || !value) return null;
  if (CANONICAL_TIME.test(value) && CANONICAL_TIME.test(cut.text))
    return value >= cut.text;
  const ns = instant(value);
  return ns === null ? null : ns >= cut.ns;
}
async function digestMain(path, limits = SESSION_LIMITS) {
  const kept = [];
  const oversized = [];
  let index = 0;
  let bytes = 0;
  let taskStarted = null;
  let turnContext = null;
  let eventPrompt = null;
  let itemPrompt = null;
  const eventStarts = [];
  const itemStarts = [];
  const startOf = (prompt2) => prompt2.taskStarted ?? prompt2.turnContext ?? prompt2;
  let lastOutput = -1;
  const inTurn = (at) => at && at.i > lastOutput ? at : null;
  await eachLine(
    path,
    (buffer, oversize) => {
      const i = index++;
      const m = prefix(buffer);
      if (m) {
        if (!wanted(DIGEST_MAIN, m[2], m[3], true)) return;
      } else if (!oversize && !mentions(buffer, MAIN_NEEDLES)) return;
      if (oversize) {
        oversized.push(i);
        return;
      }
      if (!isUtf8(buffer)) return;
      const text = buffer.toString("utf8");
      const record = loads(text);
      if (!record) return;
      const type = record.type;
      const payload = record.payload;
      const payloadType = isObject(payload) ? payload.type : void 0;
      const at = { i, time: record.timestamp };
      if (type === "event_msg" && payloadType === "task_started")
        taskStarted = at;
      else if (type === "turn_context") turnContext = at;
      const turnStart = () => ({
        taskStarted,
        turnContext: inTurn(turnContext)
      });
      if (type === "event_msg" && payloadType === "user_message") {
        eventPrompt = { ...at, ...turnStart() };
        eventStarts.push(startOf(eventPrompt));
      } else if (type === "response_item" && payloadType === "message" && (payload.role === "user" || payload.role === "developer")) {
        itemPrompt = { ...at, ...turnStart() };
        itemStarts.push(startOf(itemPrompt));
      } else if (type === "response_item") lastOutput = i;
      if (!keeps(DIGEST_MAIN, type, payloadType)) return;
      const trimmed = cutLine(record, text);
      const masked = maskMetadata(record);
      const line = redactValue(record) || masked ? JSON.stringify(record) : trimmed;
      kept.push({ i, line });
      bytes += line.length;
      if (bytes > 2 * limits.bodyBytes) throw sessionTooLarge();
    },
    limits.lineBytes
  );
  const style = eventPrompt ? "event_msg" : itemPrompt ? "response_item" : null;
  const prompt = eventPrompt ?? itemPrompt;
  const start = prompt ? prompt.taskStarted ?? prompt.turnContext ?? prompt : null;
  const cut = start ? start.i : index;
  if (oversized.some((i) => i < cut)) throw sessionTooLarge();
  let end = kept.length;
  while (end > 0 && kept[end - 1].i >= cut) end--;
  if (end > limits.lines) throw sessionTooLarge();
  const turns = [];
  for (const at of style === "event_msg" ? eventStarts : itemStarts) {
    if (at.i >= cut || turns.at(-1)?.i === at.i) continue;
    let line = 0;
    while (line < end && kept[line].i < at.i) line++;
    turns.push({ i: at.i, line, time: at.time });
  }
  return {
    lines: kept.slice(0, end).map((k) => k.line),
    turns: turns.map(({ line, time }) => ({ line, time })),
    cut: {
      line: start ? cut : null,
      style,
      time: start ? cutTime(start.time) ?? cutTime(prompt.time) : null
    }
  };
}
async function digestChild(path, cut, limits = SESSION_LIMITS) {
  const lines = [];
  let fits = true;
  await eachLine(
    path,
    (buffer, oversize) => {
      const m = prefix(buffer);
      if (oversize) {
        if (cut && m && atOrAfter(m[1], cut) === true) return false;
        if (!m || wanted(DIGEST_CHILD, m[2], m[3], false)) {
          fits = false;
          return false;
        }
        return;
      }
      let parsed = false;
      let text = null;
      let record = null;
      const parse = () => {
        if (!parsed) {
          parsed = true;
          if (isUtf8(buffer)) record = loads(text = buffer.toString("utf8"));
        }
        return record;
      };
      if (cut && (!m || atOrAfter(m[1], cut) !== false)) {
        if (parse() && atOrAfter(record.timestamp, cut) === true) return false;
      }
      if (m) {
        if (!wanted(DIGEST_CHILD, m[2], m[3], false)) return;
      } else if (!mentions(buffer, CHILD_NEEDLES)) return;
      if (!parse()) return;
      const payload = record.payload;
      if (!keeps(
        DIGEST_CHILD,
        record.type,
        isObject(payload) ? payload.type : void 0
      ))
        return;
      const masked = maskMetadata(record);
      lines.push(redactValue(record) || masked ? JSON.stringify(record) : text);
      if (lines.length > limits.lines) {
        fits = false;
        return false;
      }
    },
    limits.lineBytes
  );
  return fits ? lines : null;
}
function codexLink(meta) {
  const source = meta.source;
  const subagent = isObject(source) ? source.subagent : void 0;
  const spawn6 = isObject(subagent) ? subagent.thread_spawn || {} : {};
  return {
    id: meta.id,
    parent: meta.parent_thread_id || spawn6?.parent_thread_id
  };
}
async function firstLine(path, maxBytes) {
  const file = await open(path, "r");
  try {
    const parts = [];
    let total = 0;
    while (total < maxBytes) {
      const chunk = Buffer.alloc(Math.min(64 * 1024, maxBytes - total));
      const { bytesRead } = await file.read(chunk, 0, chunk.length, total);
      if (!bytesRead) break;
      const end = chunk.subarray(0, bytesRead).indexOf(10);
      if (end !== -1) {
        parts.push(chunk.subarray(0, end));
        return Buffer.concat(parts);
      }
      parts.push(chunk.subarray(0, bytesRead));
      total += bytesRead;
    }
    return null;
  } finally {
    await file.close();
  }
}
async function dayFolders(sessions2) {
  const list = async (path, pattern) => {
    try {
      return (await readdir(path)).filter((n) => pattern.test(n)).sort();
    } catch {
      return [];
    }
  };
  const days = [];
  for (const year of await list(sessions2, /^\d{4}$/))
    for (const month of await list(join2(sessions2, year), /^\d{2}$/))
      for (const day of await list(join2(sessions2, year, month), /^\d{2}$/))
        days.push(`${year}/${month}/${day}`);
  return days;
}
async function findRollout(sessions2, threadId) {
  const suffix = `-${threadId}.jsonl`;
  const matches = async (keys) => {
    const found = [];
    for (const key of keys)
      for (const name of await folderNames(sessions2, key))
        if (name.startsWith("rollout-") && name.endsWith(suffix))
          found.push({ key, path: join2(sessions2, ...key.split("/"), name) });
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
  const days = await dayFolders(sessions2);
  return matches(days.reverse().slice(0, ROLLOUT_SEARCH_DAYS));
}
async function findChildren(sessions2, main, cut, deadline) {
  const [year, month, day] = main.key.split("/").map(Number);
  const start = dayKey(
    new Date(Date.UTC(year, month - 1, day) - 864e5),
    true
  );
  const cutMs = cut ? Number(cut.ns / 1000000n) : null;
  const end = cutMs === null ? null : dayKey(new Date(cutMs + 864e5));
  const made = uuidTime(main.id);
  const days = (await dayFolders(sessions2)).filter((key) => key >= start && (end === null || key <= end)).slice(0, CHILD_SEARCH.days);
  const links = /* @__PURE__ */ new Map();
  let files = 0;
  search: for (const key of days)
    for (const name of (await folderNames(sessions2, key)).sort()) {
      const m = ROLLOUT_NAME.exec(name);
      if (!m || m[1] === main.id) continue;
      const time = uuidTime(m[1]);
      if (time !== null && made !== null && time < made - 6e4) continue;
      if (time !== null && cutMs !== null && time > cutMs + 1e3) continue;
      if (++files > CHILD_SEARCH.files || Date.now() > deadline) break search;
      const path = join2(sessions2, ...key.split("/"), name);
      let head;
      try {
        head = await firstLine(path, CHILD_SEARCH.firstLineBytes);
      } catch {
        continue;
      }
      if (!head || !head.includes("parent_thread_id") || !isUtf8(head))
        continue;
      const record = loads(head.toString("utf8"));
      if (record?.type !== "session_meta" || !isObject(record.payload))
        continue;
      const { id: id2, parent } = codexLink(record.payload);
      if (typeof id2 !== "string" || typeof parent !== "string" || !UUID.test(id2))
        continue;
      const size = (await stat(path).catch(() => null))?.size ?? 0;
      if (!links.has(id2) || links.get(id2).size < size)
        links.set(id2, { id: id2, parent, path, name, size });
    }
  const linked = /* @__PURE__ */ new Set([main.id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const link of links.values())
      if (!linked.has(link.id) && linked.has(link.parent)) {
        linked.add(link.id);
        grew = true;
      }
  }
  return [...links.values()].filter((link) => link.id !== main.id && linked.has(link.id)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
async function digestRollout(path, { sessions: sessions2, threadId, key, limits = SESSION_LIMITS, now = Date.now } = {}) {
  const deadline = now() + CHILD_SEARCH.milliseconds;
  const main = await digestMain(path, limits);
  const children = [];
  if (sessions2 && threadId && key && main.lines.length) {
    let total = main.lines.length;
    for (const child of await findChildren(
      sessions2,
      { id: threadId, key },
      main.cut.time,
      deadline
    )) {
      if (children.length >= limits.children || now() > deadline) break;
      let lines;
      try {
        lines = await digestChild(child.path, main.cut.time, limits);
      } catch {
        continue;
      }
      if (!lines?.length || total + lines.length > limits.totalLines) continue;
      total += lines.length;
      children.push({ name: "session:" + child.id, lines });
    }
  }
  return { lines: main.lines, children, cut: main.cut, turns: main.turns };
}
function quoteTail(turns, cut, times) {
  if (!turns?.length || !times?.length || !cut) return null;
  const quoted = times.map((ms) => BigInt(Math.round(ms)) * 1000000n);
  let first = null;
  for (let k = turns.length - 1; k >= 0; k--) {
    const start = instant(turns[k].time);
    const end = k + 1 < turns.length ? instant(turns[k + 1].time) : cut.ns;
    if (start === null || end === null) break;
    if (!quoted.some((t) => t >= start && t < end)) break;
    first = k;
  }
  if (first === null) return null;
  return first === 0 ? 0 : turns[first].line;
}
async function threadCwd(threadId, { home = codexHome() } = {}) {
  if (typeof threadId !== "string" || !UUID.test(threadId)) return null;
  const rollout = await findRollout(join2(home, "sessions"), threadId);
  if (!rollout) return null;
  const head = await firstLine(rollout.path, THREAD_META_BYTES);
  if (!head || !isUtf8(head)) return null;
  const record = loads(head.toString("utf8"));
  const cwd = record?.type === "session_meta" ? record.payload?.cwd : null;
  return typeof cwd === "string" && cwd ? cwd : null;
}
async function forkableRollout(threadId, { home = codexHome() } = {}) {
  if (typeof threadId !== "string" || !UUID.test(threadId)) return false;
  const rollout = await findRollout(join2(home, "sessions"), threadId);
  if (!rollout) return false;
  const size = (await stat(rollout.path).catch(() => null))?.size;
  if (!size || size > FORK_MAX_BYTES) return false;
  const text = await readFile2(rollout.path, "utf8").catch(() => null);
  return typeof text === "string" && !FORK_MEDIA.test(text);
}
async function sessionDigest(threadId, { home = codexHome(), quoteTimes: quoteTimes2 = [] } = {}) {
  if (typeof threadId !== "string" || !UUID.test(threadId)) return null;
  const sessions2 = join2(home, "sessions");
  const rollout = await findRollout(sessions2, threadId);
  if (!rollout) return null;
  const digest = await digestRollout(rollout.path, {
    sessions: sessions2,
    threadId,
    key: rollout.key
  });
  if (!digest.lines.length) return null;
  const tail = quoteTail(digest.turns, digest.cut.time, quoteTimes2);
  return {
    format: "codex-rollout-v1",
    lines: digest.lines,
    children: digest.children,
    ...tail !== null && tail < digest.lines.length ? { quoteTail: tail } : {}
  };
}
var MiB, SESSION_LIMITS, CHILD_SEARCH, ROLLOUT_SEARCH_DAYS, DIGEST_MAIN, DIGEST_CHILD, OUTPUT_TYPES, CUT_HEAD, CUT_TAIL, CUT_FILL, sessionTooLarge, codexHome, UUID, ROLLOUT_NAME, isObject, truthy, keeps, isHigh, isLow, CANONICAL, prefix, needles, MAIN_NEEDLES, CHILD_NEEDLES, mentions, CANONICAL_TIME, ISO_TIME, cutTime, uuidTime, dayKey, folderNames, FORK_MAX_BYTES, FORK_MEDIA, THREAD_META_BYTES;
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
    OUTPUT_TYPES = /* @__PURE__ */ new Set([
      "function_call_output",
      "custom_tool_call_output",
      "local_shell_call_output"
    ]);
    CUT_HEAD = 4e3;
    CUT_TAIL = 4e3;
    CUT_FILL = " ";
    sessionTooLarge = () => Object.assign(new Error("SESSION_TOO_LARGE"), { estimateFallback: true });
    codexHome = (environment = process.env) => environment.CODEX_HOME || join2(homedir(), ".codex");
    UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    ROLLOUT_NAME = /^rollout-.+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/;
    isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    truthy = (value) => Array.isArray(value) ? value.length > 0 : isObject(value) ? Object.keys(value).length > 0 : Boolean(value);
    keeps = (keep, type, payloadType) => keep.top.has(type) || (type === "event_msg" || type === "response_item") && keep[type].has(payloadType);
    isHigh = (unit) => unit >= 55296 && unit <= 56319;
    isLow = (unit) => unit >= 56320 && unit <= 57343;
    CANONICAL = /^\{"timestamp":"([^"\\]*)",(?:"ordinal":\d+,)?"type":"([a-z_]+)"(?:,"payload":\{"type":"([a-z_]+)")?/;
    prefix = (buffer) => CANONICAL.exec(buffer.toString("latin1", 0, Math.min(buffer.length, 256)));
    needles = (names) => names.map((name) => Buffer.from(name));
    MAIN_NEEDLES = needles([
      ...DIGEST_MAIN.top,
      ...DIGEST_MAIN.event_msg,
      "task_started"
    ]);
    CHILD_NEEDLES = needles([...DIGEST_CHILD.top, ...DIGEST_CHILD.event_msg]);
    mentions = (buffer, list) => list.some((n) => buffer.includes(n));
    CANONICAL_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
    ISO_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2}):(\d{2})(?:[.,](\d+))?(?:([Zz])|([+-])(\d{2}):?(\d{2})?)?$/;
    cutTime = (value) => {
      const ns = instant(value);
      return ns === null ? null : { text: value, ns };
    };
    uuidTime = (id2) => id2[14] === "7" ? parseInt(id2.slice(0, 8) + id2.slice(9, 13), 16) : null;
    dayKey = (date, utc) => [
      utc ? date.getUTCFullYear() : date.getFullYear(),
      String((utc ? date.getUTCMonth() : date.getMonth()) + 1).padStart(2, "0"),
      String(utc ? date.getUTCDate() : date.getDate()).padStart(2, "0")
    ].join("/");
    folderNames = async (sessions2, key) => {
      try {
        return await readdir(join2(sessions2, ...key.split("/")));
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
import { randomUUID as randomUUID2 } from "node:crypto";
import { mkdir as mkdir2, readFile as readFile3, rename as rename2, stat as stat2, writeFile as writeFile2 } from "node:fs/promises";
import { join as join3 } from "node:path";
async function readPlanState(config) {
  try {
    return JSON.parse(await readFile3(statePath(config), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return {};
    throw error;
  }
}
async function writePlanState(config, state) {
  await mkdir2(config.data, { recursive: true, mode: 448 });
  const temporary = statePath(config) + "." + randomUUID2() + ".tmp";
  await writeFile2(temporary, JSON.stringify(state, null, 2), {
    mode: 384,
    flag: "wx"
  });
  await rename2(temporary, statePath(config));
}
async function loginFingerprint(deps = {}) {
  try {
    const info = await stat2(join3(deps.codexHome ?? codexHome(), "auth.json"));
    return `${info.size}:${Math.round(info.mtimeMs)}`;
  } catch {
    return null;
  }
}
function due(account, login) {
  if ((account?.login ?? null) !== login) return true;
  const complete = account?.type === "apiKey" || account?.type === "chatgpt" && Boolean(account.planType);
  const age = Date.now() - Date.parse(account?.checkedAt);
  return !(age <= (complete ? REFRESH_HOURS : RETRY_HOURS) * 36e5);
}
async function refreshAccount(config, deps = {}) {
  let account;
  try {
    account = await (deps.readAccount ?? readCodexAccount)();
  } catch {
    account = await (deps.readLoginMethod ?? readLoginMethod)();
  }
  const state = {
    account: {
      type: account.type,
      planType: account.planType ?? null,
      checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
      login: await loginFingerprint(deps)
    }
  };
  await writePlanState(config, state);
  return state;
}
async function refreshInBackground(config, deps = {}) {
  if (config.accountMode) return;
  try {
    if (due((await readPlanState(config)).account, await loginFingerprint(deps)))
      await refreshAccount(config, deps);
  } catch {
  }
}
async function rememberedPlanView(config, planType) {
  if (!planType) return null;
  try {
    const views = JSON.parse(await readFile3(viewsPath(config), "utf8"));
    return views?.[planType] ?? null;
  } catch {
    return null;
  }
}
async function rememberPlanView(config, planType, view) {
  if (!planType || !view) return;
  let views = {};
  try {
    views = JSON.parse(await readFile3(viewsPath(config), "utf8")) ?? {};
  } catch {
  }
  views[planType] = { plan: view.plan, window: view.window };
  await mkdir2(config.data, { recursive: true, mode: 448 });
  const temporary = viewsPath(config) + "." + randomUUID2() + ".tmp";
  await writeFile2(temporary, JSON.stringify(views, null, 2), {
    mode: 384,
    flag: "wx"
  });
  await rename2(temporary, viewsPath(config));
}
function chatgptAccount(planType, view) {
  const supported = view ? !!(view.plan && view.window) : true;
  return {
    mode: supported ? "subscription" : "unsupported",
    lockAvailable: false,
    planType,
    planId: supported && view?.plan ? view.plan.id : null,
    planLabel: view?.plan?.label ?? null,
    planModels: supported && view?.plan?.models ? view.plan.models : null,
    window: supported && view?.window ? view.window : null
  };
}
function shownAccount({ planModels, window, ...account }) {
  return account;
}
async function accountSummary(config, deps = {}) {
  if (await billingMode(config) === "avastha")
    return {
      mode: "avastha",
      lockAvailable: true,
      billingSource: "Avastha balance"
    };
  if (config.accountMode === "api") return { mode: "api", lockAvailable: false };
  let account;
  if (config.accountMode === "subscription")
    account = { type: "chatgpt", planType: config.planType ?? "pro" };
  else {
    ({ account } = await readPlanState(config));
    if (deps.fresh || due(account, await loginFingerprint(deps)))
      ({ account } = await refreshAccount(config, deps));
  }
  if (account.type === "apiKey") return { mode: "api", lockAvailable: false };
  if (account.type !== "chatgpt")
    return { mode: "unknown", lockAvailable: false };
  return chatgptAccount(
    account.planType,
    await rememberedPlanView(config, account.planType)
  );
}
var statePath, REFRESH_HOURS, RETRY_HOURS, viewsPath;
var init_plan_state = __esm({
  "packages/codex-plugin/src/plan-state.mjs"() {
    "use strict";
    init_account();
    init_billing_mode();
    init_session_digest();
    statePath = (config) => join3(config.data, "plan.json");
    REFRESH_HOURS = 12;
    RETRY_HOURS = 1 / 6;
    viewsPath = (config) => join3(config.data, "plan-views.json");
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
import { execFile as execFile2 } from "node:child_process";
import { promisify as promisify2 } from "node:util";
import { createHash as createHash2 } from "node:crypto";
var exec, sha256;
var init_snapshot = __esm({
  "packages/shared/src/snapshot.ts"() {
    "use strict";
    exec = promisify2(execFile2);
    sha256 = (data) => createHash2("sha256").update(data).digest("hex");
  }
});

// packages/codex-plugin/src/estimate-client.mjs
import { randomUUID as randomUUID3 } from "node:crypto";
import { mkdir as mkdir3, readFile as readFile4, rename as rename3, writeFile as writeFile3 } from "node:fs/promises";
import { join as join4 } from "node:path";
import { promisify as promisify3 } from "node:util";
import { gzip } from "node:zlib";
async function installId(config) {
  const path = join4(config.data, "install-id");
  const read2 = async () => {
    try {
      const value = (await readFile4(path, "utf8")).trim();
      return UUID_V4.test(value) ? value : null;
    } catch (error) {
      if (error.code === "ENOENT") return void 0;
      throw error;
    }
  };
  const existing = await read2();
  if (existing) return existing;
  await mkdir3(config.data, { recursive: true, mode: 448 });
  const id2 = randomUUID3();
  if (existing === void 0) {
    try {
      await writeFile3(path, id2 + "\n", { mode: 384, flag: "wx" });
      return id2;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const created = await read2();
      if (created) return created;
    }
  }
  const temporary = path + "." + randomUUID3() + ".tmp";
  await writeFile3(temporary, id2 + "\n", { mode: 384, flag: "wx" });
  await rename3(temporary, path);
  return id2;
}
function cellAllowance(value) {
  if (!value || typeof value !== "object") return void 0;
  const percent = figures(value.percent);
  const apiEquivalentUsd = figures(value.apiEquivalentUsd);
  return percent && apiEquivalentUsd ? { percent, apiEquivalentUsd } : void 0;
}
function planView(value) {
  if (!value || typeof value !== "object") return null;
  const plan = value.plan;
  const window = value.window;
  const planOk = plan === null || plan === void 0 || typeof plan === "object" && shortText(plan.id, 64) && shortText(plan.label, 200) && (plan.models === null || plan.models === void 0 || Array.isArray(plan.models) && plan.models.length <= 50 && plan.models.every((m) => shortText(m, 64)));
  const windowOk = window === null || window === void 0 || typeof window === "object" && WINDOW_KEYS.includes(window.key) && shortText(window.name, 100) && shortText(window.short, 50);
  if (!planOk || !windowOk) return null;
  return {
    planType: typeof value.planType === "string" ? value.planType : null,
    // The speed the shares are at: the request's.
    speed: ["standard", "fast", "ultrafast"].includes(value.speed) ? value.speed : null,
    plan: plan ? { id: plan.id, label: plan.label, models: plan.models ?? null } : null,
    window: window ? { key: window.key, name: window.name, short: window.short } : null,
    ...shortText(value.unavailableReason, 64) ? { unavailableReason: value.unavailableReason } : {}
  };
}
function validEstimate(value, cells) {
  if (!value || typeof value !== "object" || !Array.isArray(value.cells) || value.estimateId !== void 0 && !/^[A-Za-z0-9_:-]{1,120}$/.test(String(value.estimateId)))
    return null;
  const byCell = /* @__PURE__ */ new Map();
  for (const cell of value.cells) {
    if (!cell || typeof cell.model !== "string" || typeof cell.effort !== "string" || !DISPLAY_FIELDS.every((key) => optionalCost(cell[key])) || !displayOrdered(cell) || cell.flags !== void 0 && (!Array.isArray(cell.flags) || cell.flags.length > 20 || cell.flags.some(
      (flag) => typeof flag !== "string" || !/^[a-z0-9-]{1,64}$/.test(flag)
    )) || // A preview cell is its one figure; any other has its range.
    !validCost(isPreview(cell) ? cell.previewUsd : cell.typicalHighUsd))
      return null;
    byCell.set(cell.model + ":" + cell.effort, cell);
  }
  const result = [];
  for (const { model, effort } of cells) {
    const cell = byCell.get(model + ":" + effort);
    if (!cell) return null;
    result.push({
      model,
      effort,
      ...isPreview(cell) ? { previewUsd: cell.previewUsd } : {},
      ...Object.fromEntries(
        DISPLAY_FIELDS.filter(
          (key) => cell[key] !== void 0 && cell[key] !== null
        ).map((key) => [key, cell[key]])
      ),
      flags: cell.flags ?? [],
      ...cellAllowance(cell.allowance) ? { allowance: cellAllowance(cell.allowance) } : {}
    });
  }
  const view = planView(value.allowance);
  const pick = value.recommendation;
  const recommendation = pick && typeof pick === "object" && result.some((c) => c.model === pick.model && c.effort === pick.effort) ? { model: pick.model, effort: pick.effort } : null;
  return {
    ...value.estimateId !== void 0 ? { estimateId: String(value.estimateId) } : {},
    ...view ? { allowance: view } : {},
    ...recommendation ? { recommendation } : {},
    cells: result
  };
}
async function compressedBody(body, limits = SESSION_LIMITS) {
  const json = Buffer.from(JSON.stringify(body));
  if (body.repo === void 0) {
    if (json.length > limits.bodyBytes) throw sessionTooLarge();
    const compressed2 = await gzipAsync(json);
    if (compressed2.length > limits.compressedBytes) throw sessionTooLarge();
    return compressed2;
  }
  const rest = () => Buffer.from(JSON.stringify({ ...body, repo: void 0 }));
  if (json.length > limits.repoBodyBytes || json.length > limits.bodyBytes && rest().length > limits.bodyBytes)
    throw sessionTooLarge();
  const compressed = await gzipAsync(json);
  if (compressed.length > limits.repoCompressedBytes || compressed.length > limits.compressedBytes && (await gzipAsync(rest())).length > limits.compressedBytes)
    throw sessionTooLarge();
  return compressed;
}
async function requestCodexEstimates(config, body, deps = {}) {
  let origin;
  try {
    origin = backendUrl(config.backendUrl);
  } catch {
    throw unavailable("ESTIMATOR_NOT_CONFIGURED");
  }
  let install;
  try {
    install = await installId(config);
  } catch {
    throw unavailable("ESTIMATOR_INSTALL_ID_UNAVAILABLE");
  }
  let compressed;
  try {
    compressed = await compressedBody(body, deps.sessionLimits);
  } catch (error) {
    throw error.estimateFallback ? error : sessionTooLarge();
  }
  const headers = {
    "Content-Type": "application/json",
    "Content-Encoding": "gzip",
    "X-Avastha-Install": install
  };
  if (config.apiKey) headers.Authorization = "Bearer " + config.apiKey;
  let response;
  try {
    response = await (deps.fetch ?? fetch)(origin + ESTIMATES_PATH, {
      method: "POST",
      redirect: "manual",
      headers,
      body: compressed,
      // A large session takes longer to upload: 2 s more per MiB sent.
      signal: AbortSignal.timeout(
        (deps.estimateTimeoutMs ?? 2e4) + 2e3 * Math.floor(compressed.length / (1024 * 1024))
      )
    });
  } catch {
    throw unavailable("ESTIMATOR_UNREACHABLE");
  }
  if (response.status >= 300 && response.status < 400 || response.type === "opaqueredirect")
    throw unavailable("ESTIMATOR_REDIRECTED");
  let value;
  try {
    const text = await response.text();
    if (text.length > 2 * 1024 * 1024) throw new Error();
    value = JSON.parse(text);
  } catch {
    value = void 0;
  }
  const code = value?.code ?? value?.detail;
  if (response.status === 401 && config.apiKey)
    throw new Error("AVASTHA_API_KEY_INVALID");
  if (response.status === 403 && code === "ACCOUNT_REQUIRED")
    throw new Error("AVASTHA_ACCOUNT_REQUIRED");
  if (response.status === 429)
    throw new Error("AVASTHA_ESTIMATES_RATE_LIMITED");
  if (response.status === 503) throw unavailable("ESTIMATOR_UNAVAILABLE");
  if (response.status === 413) throw sessionTooLarge();
  if (!response.ok)
    throw unavailable(
      response.status === 422 ? "ESTIMATE_REQUEST_REJECTED" : "ESTIMATE_FAILED"
    );
  const estimate = validEstimate(value, body.cells);
  if (!estimate) throw unavailable("INVALID_ESTIMATE_RESPONSE");
  return estimate;
}
async function requestRepoPlan(config, body, deps = {}) {
  const origin = backendUrl(config.backendUrl);
  const headers = {
    "Content-Type": "application/json",
    "Content-Encoding": "gzip",
    "X-Avastha-Install": await installId(config)
  };
  if (config.apiKey) headers.Authorization = "Bearer " + config.apiKey;
  const limits = deps.sessionLimits ?? SESSION_LIMITS;
  const compressed = await compressedBody(body, {
    ...limits,
    bodyBytes: limits.repoBodyBytes,
    compressedBytes: limits.repoCompressedBytes
  });
  const response = await (deps.fetch ?? fetch)(origin + REPO_PLAN_PATH, {
    method: "POST",
    redirect: "manual",
    headers,
    body: compressed,
    signal: AbortSignal.any([
      ...deps.signal ? [deps.signal] : [],
      AbortSignal.timeout(
        (deps.estimateTimeoutMs ?? 2e4) + 2e3 * Math.floor(compressed.length / (1024 * 1024))
      )
    ])
  });
  if (!response.ok) throw new Error("REPO_PLAN_FAILED");
  const text = await response.text();
  if (text.length > 2 * 1024 * 1024) throw new Error("REPO_PLAN_FAILED");
  const value = JSON.parse(text);
  if (value?.version !== 2 || !pathList(value.packageFiles, 50) || !pathList(value.lineFiles, 50) || !pathList(value.terms, 8))
    throw new Error("REPO_PLAN_FAILED");
  return {
    packageFiles: value.packageFiles,
    lineFiles: value.lineFiles,
    terms: value.terms
  };
}
async function requestLockQuote(config, estimateId, body, deps = {}) {
  if (!config.apiKey) throw new Error("AVASTHA_API_KEY_REQUIRED");
  if (!/^est_[0-9a-f]{32}$/.test(estimateId ?? ""))
    throw new Error("LOCK_ESTIMATE_UNAVAILABLE");
  let origin;
  try {
    origin = backendUrl(config.backendUrl);
  } catch {
    throw new Error("INVALID_BACKEND_URL");
  }
  let response;
  try {
    response = await (deps.fetch ?? fetch)(origin + lockQuotePath(estimateId), {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + config.apiKey
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(deps.lockQuoteTimeoutMs ?? 2e4)
    });
  } catch {
    throw new Error("AVASTHA_SERVICE_UNREACHABLE");
  }
  if (response.status >= 300 && response.status < 400 || response.type === "opaqueredirect")
    throw new Error("AVASTHA_API_REDIRECTED");
  let value;
  try {
    const text = await response.text();
    if (text.length > 2 * 1024 * 1024) throw new Error();
    value = JSON.parse(text);
  } catch {
    throw new Error("INVALID_BACKEND_RESPONSE");
  }
  if (!response.ok) {
    const code = value?.code ?? value?.detail;
    throw new Error(
      /^[A-Z0-9_]{3,100}$/.test(code ?? "") ? code : "LOCK_QUOTE_FAILED"
    );
  }
  return value;
}
var ESTIMATES_PATH, UUID_V4, unavailable, validCost, DISPLAY_FIELDS, optionalCost, displayOrdered, ALLOWANCE_FIGURES, figures, WINDOW_KEYS, shortText, isPreview, gzipAsync, REPO_PLAN_PATH, pathList, lockQuotePath;
var init_estimate_client = __esm({
  "packages/codex-plugin/src/estimate-client.mjs"() {
    "use strict";
    init_avastha_client();
    init_session_digest();
    ESTIMATES_PATH = "/api/v1/ide/codex/estimates";
    UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    unavailable = (code) => Object.assign(new Error(code), { estimateFallback: true });
    validCost = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e5;
    DISPLAY_FIELDS = [
      "typicalLowUsd",
      "typicalHighUsd",
      "asHighAsUsd",
      "largeProjectTotalLowUsd",
      "largeProjectTotalHighUsd"
    ];
    optionalCost = (value) => value === void 0 || value === null || validCost(value);
    displayOrdered = (cell) => {
      const range = [cell.typicalLowUsd, cell.typicalHighUsd, cell.asHighAsUsd];
      const present = range.filter((v) => v !== void 0 && v !== null);
      if (present.length && present.length !== 3) return false;
      if (present.length && !(range[0] <= range[1] && range[1] <= range[2]))
        return false;
      const total = [cell.largeProjectTotalLowUsd, cell.largeProjectTotalHighUsd];
      const totals = total.filter((v) => v !== void 0 && v !== null);
      return !totals.length || totals.length === 2 && total[0] <= total[1];
    };
    ALLOWANCE_FIGURES = [
      "preview",
      "typicalLow",
      "typicalHigh",
      "asHighAs",
      "largeProjectTotalLow",
      "largeProjectTotalHigh"
    ];
    figures = (value) => value && typeof value === "object" && ALLOWANCE_FIGURES.every(
      (key) => value[key] === void 0 || value[key] === null || typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 0 && value[key] <= 1e7
    ) ? Object.fromEntries(
      ALLOWANCE_FIGURES.map((key) => [key, value[key] ?? null])
    ) : null;
    WINDOW_KEYS = ["fiveHour", "week", "thirtyDays"];
    shortText = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max;
    isPreview = (cell) => Array.isArray(cell.flags) && cell.flags.includes("preview");
    gzipAsync = promisify3(gzip);
    REPO_PLAN_PATH = ESTIMATES_PATH + "/repo-plan";
    pathList = (value, max) => Array.isArray(value) && value.length <= max && value.every((path) => typeof path === "string" && path.length > 0);
    lockQuotePath = (estimateId) => `${ESTIMATES_PATH}/${estimateId}/quotes`;
  }
});

// packages/codex-plugin/src/repo-read.mjs
import { spawn as spawn3 } from "node:child_process";
import { availableParallelism } from "node:os";
function decimal(text) {
  const value = text.trim();
  if (!/^[+-]?\d+$/.test(value)) throw new Error("NOT_A_NUMBER");
  return Number(value);
}
function packed(pairs) {
  return {
    paths: pairs.map(([path]) => path).join("\0"),
    numbers: pairs.map(([, number]) => number).join(" ")
  };
}
function runGit(cwd, args, { seconds, input, signal, onData, keep = true, maxBytes = Infinity } = {}) {
  return new Promise((resolve5, reject) => {
    if (signal?.aborted) return reject(new GitTimeout("ABORTED"));
    let child;
    try {
      child = spawn3("git", ["-C", cwd, ...args], {
        env: { ...process.env, ...GIT_ENV },
        stdio: [input === void 0 ? "ignore" : "pipe", "pipe", "pipe"],
        windowsHide: true
      });
    } catch (error) {
      return reject(error);
    }
    const out = [];
    let outBytes = 0;
    const err = [];
    let settled = false;
    let stopped = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      fn(value);
    };
    const kill = () => {
      try {
        child.kill("SIGKILL");
      } catch {
      }
    };
    const timer = seconds === void 0 ? void 0 : setTimeout(() => {
      kill();
      settle(reject, new GitTimeout("TIMEOUT"));
    }, seconds * 1e3);
    const onAbort = () => {
      kill();
      settle(reject, new GitTimeout("ABORTED"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (chunk) => {
      if (stopped) return;
      if (keep && outBytes < maxBytes) {
        out.push(chunk);
        outBytes += chunk.length;
      }
      if (onData?.(chunk)) {
        stopped = true;
        kill();
        settle(resolve5, { code: null, stdout: Buffer.alloc(0), stderr: "" });
      }
    });
    child.stderr.on("data", (chunk) => err.push(chunk));
    child.on("error", (error) => {
      kill();
      settle(reject, error);
    });
    child.on(
      "close",
      (code) => settle(resolve5, {
        code,
        stdout: Buffer.concat(out),
        stderr: decode(Buffer.concat(err))
      })
    );
    if (input !== void 0) {
      child.stdin.on("error", () => {
      });
      child.stdin.end(input);
    }
  });
}
async function git(cwd, args, options) {
  const result = await runGit(cwd, args, options);
  if (result.code !== 0) throw new GitError(result.stderr.slice(-300));
  return result.stdout;
}
async function locate(projectPath) {
  let root;
  try {
    root = outputLine(
      await git(projectPath, ["rev-parse", "--show-toplevel"], { seconds: 2 })
    );
  } catch (error) {
    return {
      status: error instanceof GitError && error.message.toLowerCase().includes("not a git repository") ? "not_git" : "error"
    };
  }
  try {
    const head = outputLine(
      await git(root, ["rev-parse", "--verify", "HEAD^{commit}"], {
        seconds: 2
      })
    );
    return { status: "ok", root, head, partialClone: await isPartial(root) };
  } catch (error) {
    return { status: error instanceof GitError ? "empty" : "error" };
  }
}
async function isPartial(root) {
  try {
    const { code, stdout } = await runGit(
      root,
      [
        "config",
        "--get-regexp",
        String.raw`^(extensions\.partialclone|remote\..*\.promisor)$`
      ],
      { seconds: 2 }
    );
    if (code !== 0) return false;
    return decode(stdout).split("\n").some((line) => {
      const [key, value = ""] = line.split(" ");
      return key === "extensions.partialclone" ? value !== "" : /^(true|yes|on|1)$/i.test(value);
    });
  } catch {
    return false;
  }
}
async function readTree(root, rev, caps = CAPS) {
  let status = "ok";
  const entries = [];
  let rest = Buffer.alloc(0);
  let malformed = false;
  const take = (record) => {
    if (!record.length) return false;
    const tab = record.indexOf(9);
    const fields = tab === -1 ? [] : byteFields(record.subarray(0, tab));
    if (fields.length < 2 || fields[1] === "blob" && fields.length < 4) {
      malformed = true;
      return true;
    }
    if (fields[1] !== "blob") return false;
    entries.push([
      decode(record.subarray(tab + 1)),
      /^\d+$/.test(fields[3]) ? Number(fields[3]) : 0
    ]);
    return entries.length > caps.entries;
  };
  try {
    const result = await runGit(
      root,
      ["ls-tree", "-r", "-l", "-z", "--full-tree", rev],
      {
        seconds: caps.treeSeconds,
        keep: false,
        onData: (chunk) => {
          let data = rest.length ? Buffer.concat([rest, chunk]) : chunk;
          let start = 0;
          for (let end; (end = data.indexOf(0, start)) !== -1; start = end + 1)
            if (take(data.subarray(start, end))) return true;
          rest = Buffer.from(data.subarray(start));
          return false;
        }
      }
    );
    if (malformed) status = "error";
    else if (result.code === null) status = "partial";
    else if (result.code !== 0) status = "error";
    else if (take(rest)) status = malformed ? "error" : "partial";
  } catch (error) {
    status = error instanceof GitTimeout ? "partial" : "error";
  }
  return { status, entries: status === "ok" ? entries : [] };
}
async function readHistory(root, rev, now, caps = CAPS) {
  const seconds = caps.historySeconds;
  try {
    const shallow = await git(root, ["rev-parse", "--is-shallow-repository"], {
      seconds: 1
    });
    if (byteFields(shallow).join(" ") === "true") return { status: "partial" };
    const commitCount = decimal(
      decode(await git(root, ["rev-list", "--count", rev], { seconds }))
    );
    const roots = STRICT_UTF8.decode(
      await git(root, ["rev-list", "--max-parents=0", "--format=%ct", rev], {
        seconds
      })
    ).split("\n").map((line) => line.trim()).filter((line) => /^\d+$/.test(line)).map(Number);
    if (!roots.length) throw new Error("NO_ROOT_COMMIT");
    const rootTime = Math.min(...roots);
    const raw = decode(
      await git(
        root,
        [
          "-c",
          "log.showSignature=false",
          "log",
          "--no-color",
          `--since=${Math.trunc(now - 90 * DAY) - 1}`,
          "--format=%ct%x1f%ae%x1f%B%x1e",
          rev
        ],
        { seconds }
      )
    );
    const commits = [];
    for (const piece of raw.split("")) {
      const record = piece.replace(/^\n+|\n+$/g, "");
      if (!record) continue;
      const first = record.indexOf("");
      const second = first === -1 ? -1 : record.indexOf("", first + 1);
      const time = first === -1 ? record : record.slice(0, first);
      const email = first === -1 ? "" : record.slice(first + 1, second === -1 ? void 0 : second);
      const message = second === -1 ? "" : record.slice(second + 1);
      commits.push([decimal(time), email, message]);
    }
    return { status: "ok", commits, rootTime, commitCount };
  } catch (error) {
    return { status: error instanceof GitTimeout ? "partial" : "error" };
  }
}
async function scanCheckout(root, rev, { now = Date.now() / 1e3, caps = CAPS, partialClone = false } = {}) {
  const [tree, history] = await Promise.all([
    partialClone ? { status: "error", entries: [] } : readTree(root, rev, caps),
    readHistory(root, rev, now, caps)
  ]);
  return { tree, history, now };
}
async function readPackageFiles(root, rev, paths, entries, caps = CAPS) {
  const tracked = new Set(entries.map(([path]) => path));
  if (!Array.isArray(paths) || paths.length > caps.packageFiles || paths.some(
    (path) => typeof path !== "string" || !tracked.has(path) || !PACKAGE_FILES.includes(baseName(path))
  ))
    return { status: "error", files: [] };
  const files = [];
  const started = Date.now();
  for (const path of paths) {
    if ((Date.now() - started) / 1e3 > caps.packageFilesSeconds)
      return { status: "partial", files: [] };
    try {
      const bytes = (await git(root, ["show", `${rev}:${path}`], {
        seconds: 1,
        maxBytes: caps.packageFileBytes
      })).subarray(0, caps.packageFileBytes);
      files.push([path, decode(bytes)]);
    } catch {
      return { status: "error", files: [] };
    }
  }
  return { status: "ok", files };
}
async function lineCount(root, rev, paths, caps, signal) {
  let stdout;
  try {
    ({ stdout } = await runGit(root, ["cat-file", "--batch"], {
      input: paths.map((path) => `${rev}:${path}
`).join(""),
      seconds: caps.linesSeconds,
      signal
    }));
  } catch (error) {
    if (!(error instanceof GitTimeout) || signal?.aborted) throw error;
    return null;
  }
  let lines = 0;
  for (let i = 0; i < stdout.length; ) {
    const end = stdout.indexOf(10, i);
    if (end === -1) throw new Error("CAT_FILE_TRUNCATED");
    const head = byteFields(stdout.subarray(i, end));
    i = end + 1;
    if (head.length >= 2 && head[head.length - 1] === "missing") continue;
    const size = decimal(head[2] ?? "");
    for (let at = i; (at = stdout.indexOf(10, at)) !== -1 && at < i + size; at++)
      lines++;
    i += size + 1;
  }
  return lines;
}
async function countLines(root, rev, paths, entries, { caps = CAPS, signal } = {}) {
  const sizes = new Map(entries);
  if (!Array.isArray(paths) || paths.length > caps.lineFiles || paths.some(
    (path) => typeof path !== "string" || !sizes.has(path) || sizes.get(path) > caps.lineFileBytes
  ))
    return void 0;
  return paths.length ? lineCount(root, rev, paths, caps, signal) : 0;
}
function termsFromPrompt(terms, prompt, caps = CAPS) {
  if (!Array.isArray(terms) || terms.length > caps.terms) return false;
  const low = prompt.toLowerCase();
  return terms.every(
    (term) => typeof term === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(term) && low.includes(term.toLowerCase())
  );
}
async function searchMatches(root, rev, terms, prompt, { caps = CAPS, signal } = {}) {
  if (!termsFromPrompt(terms, prompt, caps)) return void 0;
  if (!terms.length) return [];
  let text;
  try {
    const result = await runGit(
      root,
      [
        "-c",
        `grep.threads=${Math.max(1, Math.min(8, availableParallelism()))}`,
        "-c",
        "core.quotePath=true",
        "grep",
        "--no-color",
        "-c",
        "-I",
        "-w",
        "-F",
        "-i",
        ...terms.flatMap((term) => ["-e", term]),
        rev,
        "--"
      ],
      { seconds: caps.searchSeconds, signal }
    );
    if (result.code !== 0 && result.code !== 1) return null;
    text = decode(result.stdout);
  } catch (error) {
    if (!(error instanceof GitTimeout) || signal?.aborted) throw error;
    return null;
  }
  const rows = [];
  for (const line of text.split(
    /\r\n|[\n\r\x0b\x0c\x1c\x1d\x1e\x85\u2028\u2029]/
  )) {
    if (!line.startsWith(rev + ":")) continue;
    const rest = line.slice(rev.length + 1);
    const colon = rest.lastIndexOf(":");
    if (colon === -1) throw new Error("GREP_OUTPUT_UNREADABLE");
    rows.push([rest.slice(0, colon), decimal(rest.slice(colon + 1))]);
  }
  return rows;
}
var PACKAGE_FILES, CAPS, DAY, byteFields, UTF8, decode, STRICT_UTF8, GitError, GitTimeout, GIT_ENV, outputLine, asciiLower, baseName;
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
    DAY = 86400;
    byteFields = (buffer) => buffer.toString("latin1").split(/[ \t\n\r\x0b\x0c]+/).filter(Boolean);
    UTF8 = new TextDecoder("utf-8", { ignoreBOM: true });
    decode = (bytes) => UTF8.decode(bytes);
    STRICT_UTF8 = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
    GitError = class extends Error {
    };
    GitTimeout = class extends Error {
    };
    GIT_ENV = {
      GIT_TERMINAL_PROMPT: "0",
      GIT_OPTIONAL_LOCKS: "0",
      LC_ALL: "C",
      GIT_NO_LAZY_FETCH: "1"
    };
    outputLine = (bytes) => decode(bytes).replace(/\r?\n$/, "");
    asciiLower = (text) => text.replace(/[A-Z]+/g, (m) => m.toLowerCase());
    baseName = (path) => asciiLower(path.slice(path.lastIndexOf("/") + 1));
  }
});

// packages/codex-plugin/src/repo-scan.mjs
import { createHash as createHash3 } from "node:crypto";
async function scanFor(projectPath, now) {
  const found = await locate(projectPath);
  if (found.status !== "ok") return { found };
  const key = found.root + "\0" + found.head;
  let kept = scans.get(key);
  if (!kept || now() - kept.started > SCAN_TTL_MS)
    kept = remember(
      scans,
      key,
      {
        started: now(),
        scan: scanCheckout(found.root, found.head, {
          now: now() / 1e3,
          partialClone: found.partialClone
        }).catch(() => null)
      },
      KEEP_SCANS
    );
  return { found, scan: kept.scan };
}
function startRepoScan(projectPath, { now = Date.now } = {}) {
  if (typeof projectPath !== "string" || !projectPath) return;
  scanFor(projectPath, now).catch(() => {
  });
}
async function answer(config, found, tree, list, prompt, firstTurn, deps) {
  let plan;
  try {
    plan = await (deps.requestRepoPlan ?? requestRepoPlan)(
      config,
      {
        pluginVersion: PLUGIN_VERSION,
        prompt,
        firstTurn,
        paths: list.paths,
        sizes: list.numbers
      },
      deps
    );
  } catch {
    return null;
  }
  const { root, head } = found;
  const [packageFiles, lineCount2, matches] = await Promise.all([
    plan.packageFiles.length ? readPackageFiles(root, head, plan.packageFiles, tree.entries) : void 0,
    plan.lineFiles.length ? countLines(root, head, plan.lineFiles, tree.entries).catch(
      () => void 0
    ) : void 0,
    plan.terms.length ? searchMatches(root, head, plan.terms, prompt).catch(() => void 0) : void 0
  ]);
  const rows = matches ? packed(matches) : null;
  return {
    ...packageFiles ? { packageFiles } : {},
    ...lineCount2 !== void 0 ? { lineCount: lineCount2 } : {},
    // null: the search timed out or failed.
    ...matches !== void 0 ? { matches: rows ? { paths: rows.paths, counts: rows.numbers } : null } : {}
  };
}
async function repoInputs(config, workspace, prompt, firstTurn, { waitMs = SCAN_WAIT_MS, now = Date.now, ...deps } = {}) {
  let timer;
  const deadline = new Promise((resolve5) => {
    timer = setTimeout(() => resolve5(TIMEOUT), waitMs);
  });
  try {
    const located = await within(
      scanFor(workspace, now).catch(() => ({ found: { status: "error" } })),
      deadline
    );
    if (located === TIMEOUT) return {};
    const { found, scan } = located;
    if (!scan) return { repo: { version: 2, status: found.status } };
    const scanned = await within(scan, deadline);
    if (!scanned || scanned === TIMEOUT) return {};
    const { tree, history } = scanned;
    const list = tree.status === "ok" ? packed(tree.entries) : null;
    const repo = {
      version: 2,
      status: "ok",
      tree: list ? { status: "ok", paths: list.paths, sizes: list.numbers } : { status: tree.status },
      history: history.status === "ok" ? {
        status: "ok",
        now: scanned.now,
        commitCount: history.commitCount,
        rootTime: history.rootTime,
        commits: history.commits
      } : { status: history.status }
    };
    if (!list) return { repo };
    const first = await firstTurn;
    const key = [found.root, found.head, sha2562(prompt), first !== false].join(
      "\0"
    );
    let asked = answers.get(key);
    if (!asked) {
      asked = answer(config, found, tree, list, prompt, first, deps).catch(
        () => null
      );
      remember(answers, key, asked, KEEP_ANSWERS);
      asked.then((value) => {
        if (value === null && answers.get(key) === asked) answers.delete(key);
      });
    }
    return { repo: { ...repo, ...await asked ?? {} } };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}
var SCAN_WAIT_MS, SCAN_TTL_MS, KEEP_SCANS, KEEP_ANSWERS, scans, answers, TIMEOUT, remember, within, sha2562;
var init_repo_scan = __esm({
  "packages/codex-plugin/src/repo-scan.mjs"() {
    "use strict";
    init_estimate_client();
    init_repo_read();
    init_version();
    SCAN_WAIT_MS = 1e3;
    SCAN_TTL_MS = 60 * 60 * 1e3;
    KEEP_SCANS = 4;
    KEEP_ANSWERS = 32;
    scans = /* @__PURE__ */ new Map();
    answers = /* @__PURE__ */ new Map();
    TIMEOUT = /* @__PURE__ */ Symbol("timeout");
    remember = (map, key, value, keep) => {
      map.delete(key);
      map.set(key, value);
      while (map.size > keep) map.delete(map.keys().next().value);
      return value;
    };
    within = (promise, deadline) => Promise.race([promise, deadline]);
    sha2562 = (text) => createHash3("sha256").update(text).digest("hex");
  }
});

// packages/codex-plugin/src/quote-turns.mjs
import { mkdir as mkdir4, readFile as readFile5, rename as rename4, writeFile as writeFile4 } from "node:fs/promises";
import { join as join5 } from "node:path";
async function load(config) {
  try {
    const value = JSON.parse(await readFile5(join5(config.data, FILE), "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
async function quoteTimes(config, threadId) {
  const times = (await load(config))[threadId];
  return Array.isArray(times) ? times.filter(Number.isFinite) : [];
}
async function recordQuote(config, threadId, now = Date.now()) {
  const oldest = now - KEEP_DAYS * 864e5;
  const next = {};
  for (const [id2, times] of Object.entries(await load(config))) {
    const kept = Array.isArray(times) ? times.filter((t) => Number.isFinite(t) && t >= oldest) : [];
    if (kept.length) next[id2] = kept.slice(-KEEP_PER_THREAD);
  }
  next[threadId] = [...next[threadId] ?? [], now].slice(-KEEP_PER_THREAD);
  await mkdir4(config.data, { recursive: true, mode: 448 });
  const path = join5(config.data, FILE);
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile4(temporary, JSON.stringify(next), { mode: 384 });
  await rename4(temporary, path);
}
var FILE, KEEP_PER_THREAD, KEEP_DAYS;
var init_quote_turns = __esm({
  "packages/codex-plugin/src/quote-turns.mjs"() {
    "use strict";
    FILE = "quote-times.json";
    KEEP_PER_THREAD = 100;
    KEEP_DAYS = 30;
  }
});

// packages/codex-plugin/src/cost-estimator.mjs
import { randomUUID as randomUUID4 } from "node:crypto";
function digestHasPrompt(session) {
  const lines = Array.isArray(session?.lines) ? session.lines : [];
  let messages = 0;
  for (const line of lines) {
    if (typeof line !== "string") continue;
    if (!line.includes("user_message") && !line.includes('"user"')) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      continue;
    }
    const payload = value?.payload;
    if (value?.type === "event_msg" && payload?.type === "user_message")
      return true;
    if (value?.type === "response_item" && payload?.type === "message" && payload?.role === "user")
      messages += 1;
  }
  return messages > 0;
}
async function estimateSessionContext({ threadId, host, executionMode, quoteTimes: times = [] }, deps = {}) {
  let session = null;
  const runner = host === "desktop" || executionMode !== "same-session";
  let firstTurn = runner ? true : null;
  const home = deps.codexHome ? { home: deps.codexHome } : {};
  const continues = threadId && (!runner || await (deps.forkableRollout ?? forkableRollout)(threadId, home).catch(
    () => false
  ));
  if (continues) {
    try {
      session = await (deps.sessionDigest ?? sessionDigest)(threadId, {
        ...home,
        quoteTimes: times
      });
      firstTurn = session ? !digestHasPrompt(session) : runner ? true : null;
    } catch (error) {
      if (error.message === "SESSION_TOO_LARGE" && !runner) throw error;
      session = null;
    }
  }
  return { session, history: [], firstTurn };
}
async function estimateRequestBody({
  prompt,
  host,
  executionMode,
  currentModel,
  currentEffort,
  speed = "standard",
  cells,
  threadId,
  quoteTimes: times,
  planType,
  workspace
}, deps = {}, config = {}) {
  const context = estimateSessionContext(
    { threadId, host, executionMode, quoteTimes: times },
    deps
  );
  const [session, repository] = await Promise.all([
    context,
    typeof workspace === "string" && workspace ? (deps.repoInputs ?? repoInputs)(
      config,
      workspace,
      prompt,
      context.then(
        (c) => c.firstTurn,
        () => false
      ),
      deps
    ) : {}
  ]);
  return {
    requestId: "est_" + randomUUID4().replaceAll("-", ""),
    pluginVersion: PLUGIN_VERSION,
    host,
    executionMode,
    prompt,
    // Only a model and effort the grid knows; anything else is sent as unknown.
    current: {
      model: ESTIMATE_MODELS.includes(currentModel) ? currentModel : null,
      effort: ESTIMATE_EFFORTS.includes(currentEffort) ? currentEffort : null
    },
    speed,
    cells: cells.map(({ model, effort }) => ({ model, effort })),
    // A ChatGPT login's plan type, as Codex reports it: the backend converts
    // each figure to the plan's allowance. API-key logins send none.
    ...typeof planType === "string" && PLAN_TYPE.test(planType) ? { plan: { type: planType } } : {},
    // What was read from the checkout (repo-scan.mjs), when ready in time.
    ...repository,
    ...session
  };
}
async function estimateCost(config, request, deps = {}) {
  let times = [];
  if (request.threadId) {
    times = await quoteTimes(config, request.threadId).catch(() => []);
    await recordQuote(config, request.threadId, (deps.now ?? Date.now)()).catch(
      () => {
      }
    );
  }
  try {
    const body = await estimateRequestBody(
      { ...request, quoteTimes: times },
      deps,
      config
    );
    const estimate = await requestCodexEstimates(config, body, deps);
    const forkFrom = body.executionMode === "separate-runner" && body.session ? request.threadId : void 0;
    return {
      source: "backend",
      preview: false,
      ...estimate,
      ...forkFrom ? { forkFrom } : {}
    };
  } catch (error) {
    if (!error.estimateFallback) throw error;
    return {
      source: "unavailable",
      preview: false,
      cells: [],
      fallbackReason: error.message
    };
  }
}
var ESTIMATE_MODELS, ESTIMATE_EFFORTS, ESTIMATE_CELLS, gridCells, PLAN_TYPE;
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
    gridCells = (models = ESTIMATE_MODELS) => ESTIMATE_CELLS.filter((cell) => models.includes(cell.model));
    PLAN_TYPE = /^[a-z0-9_]{1,64}$/;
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
    const figure2 = previewFigure(estimate, compact);
    return style === "prose" ? `${figure2}${of} (preview)` : figure2;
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
function asHighAsText(estimate) {
  if (!estimate || estimate.preview || !(estimate.asHighAs >= 0)) return null;
  const percent = estimate.unit === "percent";
  const smallest = SMALLEST[percent ? "percent" : "usd"];
  const value = estimate.high < smallest ? Math.max(estimate.asHighAs, 10 * smallest) : estimate.asHighAs;
  const figure2 = percent ? percentDigits(value, "up") + "%" : "$" + dollars(value, "up", !!estimate.lockTop && value < 10);
  return `could be as much as ${figure2}`;
}
function rangeText(estimate, { allowance } = {}) {
  const typical = estimateText(estimate, { style: "prose", allowance });
  if (typical === null) return null;
  const high = asHighAsText(estimate);
  return high ? `${typical}, but ${high}` : typical;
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
  const figures2 = largeProjectTotalText(total);
  if (!figures2) return [];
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
      [figures2, true],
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
var DASH, SMALLEST, RANDOMNESS_URL, AS_HIGH_AS_NOTE, MAIN_THREAD_NOTE, VARIABILITY_NOTE, LOCK_TOP_NOTE, LOCK_CAP_NOTE, LOCK_TOP_NOTE_CAPPED, lockCapCents, LOCK_OFFER_LINES, LOCK_OFFER, LARGE_PROJECT_LOCK, strong;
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
    lockCapCents = (priceCents) => Math.min(priceCents * 10, 1e5);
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
function pickerView(menu) {
  const id2 = "avastha-" + menu.quoteMenuId;
  const supported = menu.mode === "subscription" && menu.allowance;
  const unmarked = supported || menu.mode === "unsupported";
  const view = {
    ...menu,
    choices: menu.choices.map((row) => ({
      ...row,
      effortChoices: row.effortChoices.map((c) => ({
        ...c,
        shown: c.available === false ? "Unavailable" : (estimateText(c.estimate) ?? "Unknown") + (unmarked && c.estimate?.preview ? " (preview)" : ""),
        summary: estimateText(c.estimate, {
          style: "prose",
          allowance: menu.allowance?.name
        }) ?? "Unknown"
      }))
    }))
  };
  const data = JSON.stringify(view).replace(/</g, "\\u003c");
  const left = supported && menu.allowance.remainingPercent != null ? `<p class="allowance-left"><strong>${menu.allowance.remainingPercent}%</strong> of your ${menu.allowance.name} left</p>` : "";
  return `<div id="${id2}">
  <div class="viz-row"><strong>Avastha \xB7 Choose how to run this task</strong><span class="viz-badge">${menu.mode === "subscription" && menu.allowance ? capitalized(menu.allowance.name) + " estimate" : menu.mode === "credits" ? "Add-on credit estimate (USD)" : menu.mode === "unsupported" ? "API-equivalent estimate" : "Fixed execution prices"}</span></div>
  ${left}<p class="text-muted">Compare models and reasoning.</p>
  <div class="table-responsive"><table class="table"><thead><tr><th>Model</th><th>Reasoning</th>${supported ? `<th>Typical share of ${menu.allowance.short}</th>` : "<th>Typical cost</th><th>Status</th>"}</tr></thead><tbody data-rows></tbody></table></div>
  <hr><div class="viz-row"><div class="card" aria-live="polite" data-summary>Choose a model to compare.</div><button type="button" class="btn btn-primary" data-review disabled>Review selection</button></div>
  ${menu.mode === "credits" ? `<p class="text-muted">${String(menu.billingNotice).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p>` : ""}
  ${menu.previewNotice ? `<p class="text-muted" data-preview>${String(menu.previewNotice).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p>` : ""}
  ${menu.lockNotice ? `<p class="text-muted" data-lock-notice>${String(menu.lockNotice).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p>` : ""}
  <p class="text-muted" data-note>Estimates cannot be locked in.${["subscription", "unsupported", "credits"].includes(menu.mode) ? " " + LOCK_OFFER : ""}</p>
  <div role="status" aria-live="polite" data-result></div>
  </div>
  <script>(()=>{
  const root=document.getElementById(${JSON.stringify(id2)}), menu=${data};
  let selection=null;
  const supported=menu.mode==='subscription'&&!!menu.allowance;
  const lockPrice=c=>'$'+(c.lockPriceCents/100).toFixed(2);
  const status=c=>menu.mode==='unsupported'?'Allowance share not available for this plan yet':c.lockAvailable?(c.expiresAt*1000<=Date.now()?'Lock quote expired':c.lockFundingNotice??('Ready to Lock at '+lockPrice(c))):c.estimate?.preview?'Preview':'Estimate only';
  const rows=root.querySelector('[data-rows]');
  menu.choices.forEach((row,index)=>{
    const tr=document.createElement('tr');
    const model=document.createElement('td'), effort=document.createElement('td'), price=document.createElement('td'), state=document.createElement('td');
    const label=document.createElement('label'), radio=document.createElement('input');
    radio.type='radio';radio.name=${JSON.stringify(id2)};radio.className='form-check-input';
    label.append(radio,document.createTextNode(' '+row.label+' '));
    if(row.recommended){const badge=document.createElement('span');badge.className='viz-badge';badge.textContent='Recommended \xB7 '+row.recommendedReasoning;label.append(badge);}
    model.append(label);
    const select=document.createElement('select');select.className='form-select';select.setAttribute('aria-label',row.label+' reasoning');
    row.effortChoices.forEach(c=>{const o=document.createElement('option');o.value=c.reasoning;o.textContent=c.reasoning;o.selected=c.reasoning===(row.recommendedReasoning||row.reasoning);select.append(o);});
    const current=()=>row.effortChoices.find(c=>c.reasoning===select.value);
    const update=()=>{price.textContent=current().shown;state.textContent=status(current());if(radio.checked){selection=current();root.querySelector('[data-summary]').textContent=row.label+' \xB7 '+selection.reasoning+' \xB7 '+selection.summary;root.querySelector('[data-review]').disabled=false;root.querySelector('[data-result]').textContent='';}};
    radio.addEventListener('change',update);select.addEventListener('change',update);effort.append(select);tr.append(model,effort,price);if(!supported)tr.append(state);rows.append(tr);update();
  });
  root.querySelector('[data-review]').addEventListener('click',()=>{
    const result=root.querySelector('[data-result]');
    result.textContent=menu.demo?'Preview only. Ask Avastha for a task quote to use live prices.':selection.lockFundingNotice??(selection.lockAvailable
      ?'Reply: Select '+selection.model+' '+selection.reasoning+' from '+menu.quoteMenuId+'. Avastha will ask you to confirm the '+lockPrice(selection)+' Lock price in chat; reply explicitly after those terms are shown.'
      :['subscription','unsupported','credits'].includes(menu.mode)?'This is an estimate, not a price Lock. Reply with the selected model and reasoning to continue without protection.'
      :'This model and effort have an estimate only, so they cannot be locked in yet.');
  });
  })();</script>`;
}
var capitalized;
var init_picker_view = __esm({
  "packages/codex-plugin/src/picker-view.mjs"() {
    "use strict";
    init_estimate_text();
    capitalized = (text) => text[0].toUpperCase() + text.slice(1);
  }
});

// packages/codex-plugin/src/grid-style.mjs
function estimateTones(choices, effort = "xhigh") {
  const figures2 = choices.map((row) => {
    const c = row.effortChoices.find((c2) => c2.reasoning === effort);
    if (!c || c.available === false) return null;
    return Number.isFinite(c.costRank) ? c.costRank : null;
  });
  const values = figures2.filter((v) => v != null);
  const low = Math.min(...values), high = Math.max(...values);
  return figures2.map(
    (v) => v == null || low === high ? null : v === low ? "green" : v === high ? "red" : null
  );
}
function boxGrid(header, rows, {
  choices,
  selection: selection2,
  efforts,
  format = "plain",
  tones = [],
  colors = false
} = {}) {
  const effort = (column) => efforts?.[column - 1] ?? header[column];
  const widths = header.map(
    (cell, i) => Math.max(cell.length, ...rows.map((r) => r[i].length))
  );
  const border = (left, middle, right) => (format === "diff" ? " " : "") + left + widths.map((w) => "\u2500".repeat(w + 2)).join(middle) + right;
  const style = (value, row, column) => {
    const current = selection2?.model === choices?.[row]?.model;
    const bold = column === 0 && choices?.[row]?.recommended;
    const italic = row < 0 ? column > 0 && effort(column) === selection2?.reasoning : current && (column === 0 || effort(column) === selection2?.reasoning);
    if (format === "markdown") {
      let text = markdown(value);
      if (italic) text = "*" + text + "*";
      return bold ? "**" + text + "**" : text;
    }
    if (format === "ansi") {
      const codes = [
        bold && 1,
        italic && 3,
        colors && column === 0 && (tones[row] === "red" ? 31 : tones[row] === "green" ? 32 : null)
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
function speedValue(value = "standard") {
  if (!SPEEDS.includes(value)) throw new Error("INVALID_CODEX_SPEED");
  return value;
}
function serviceTier(speed = "standard") {
  return speedValue(speed) === "standard" ? "default" : speed;
}
function speedUnavailable(model, speed, { mode, planId } = {}) {
  speedValue(speed);
  if (speed === "standard") return null;
  if (["subscription", "credits"].includes(mode) && planId === "free")
    return "Free supports Standard speed only.";
  if (speed === "ultrafast") {
    if (!["gpt-6-astra", "gpt-6.1-sol"].includes(model))
      return "Ultrafast supports GPT-6 Astra and GPT-6.1 Sol only.";
    if (["subscription", "unsupported", "credits"].includes(mode) && planId !== "pro-500")
      return "Ultrafast needs Pro $500 or eligible Enterprise/Edu access.";
    if (mode === "avastha")
      return "Avastha billing does not support Ultrafast.";
  }
  return null;
}
function speedFromConfig(text) {
  let table = "";
  const top = {};
  const profiles = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/^\s+|\s+$/g, "");
    if (!line || line.startsWith("#")) continue;
    const header = line.match(/^\[\s*([^\]]+?)\s*\]$/);
    if (header) {
      table = header[1].replace(/["']/g, "");
      continue;
    }
    const pair = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')\s*(?:#.*)?$/);
    if (!pair) continue;
    const value = pair[2] ?? pair[3];
    if (!table) top[pair[1]] = value;
    else if (table.startsWith("profiles.") && pair[1] === "service_tier")
      profiles[table.slice("profiles.".length)] = value;
  }
  const tier = (top.profile && profiles[top.profile]) ?? top.service_tier ?? null;
  return { speed: TIER_SPEEDS[tier] ?? "standard", tier };
}
async function codexSpeed({ home, read: read2 } = {}) {
  const { readFile: readFile13 } = await import("node:fs/promises");
  const { join: join13 } = await import("node:path");
  const { codexHome: codexHome2 } = await Promise.resolve().then(() => (init_session_digest(), session_digest_exports));
  try {
    return speedFromConfig(await (read2 ?? readFile13)(join13(home ?? codexHome2(), "config.toml"), "utf8"));
  } catch {
    return { speed: "standard", tier: null };
  }
}
var SPEEDS, API_SPEED_MULTIPLIERS, TIER_SPEEDS;
var init_speed = __esm({
  "packages/codex-plugin/src/speed.mjs"() {
    "use strict";
    SPEEDS = ["standard", "fast", "ultrafast"];
    API_SPEED_MULTIPLIERS = { standard: 1, fast: 2, ultrafast: 6 };
    TIER_SPEEDS = { priority: "fast", fast: "fast", ultrafast: "ultrafast" };
  }
});

// packages/codex-plugin/src/text-approval.mjs
import { createHash as createHash4 } from "node:crypto";
import { mkdir as mkdir5, readFile as readFile6, writeFile as writeFile5, unlink, realpath } from "node:fs/promises";
import { join as join6 } from "node:path";
function isLockApproval(text) {
  return /^(?:(?:yes|ok|okay)[,\s]+)?(?:please\s+)?(?:go ahead(?:\s+and)?[,\s]+)?lock(?:\s+(?:it|this|the quote|the task))?(?:\s+and\s+(?:run|start))?[.!]*$/i.test(
    text.trim()
  );
}
async function readThread(threadId) {
  const rpc = new SessionRpc();
  try {
    await rpc.connect();
    return (await rpc.request("thread/read", { threadId, includeTurns: true })).thread;
  } finally {
    rpc.close();
  }
}
function latestUser(thread) {
  const turn = thread.turns?.at(-1);
  const messages = turn?.items?.filter((item2) => item2.type === "userMessage");
  const item = messages?.at(-1);
  if (!turn?.id || !item?.id || !Array.isArray(item.content) || item.content.some((c) => c.type !== "text"))
    return null;
  return {
    turnId: turn.id,
    messageId: item.id,
    text: item.content.map((c) => c.text ?? "").join("\n")
  };
}
async function textApproval(config, menu, task, args, presentation, deps = {}) {
  const unavailable3 = {
    state: "approval_unavailable",
    selectionApproved: false,
    nextStep: "No credit was reserved. Avastha could not verify the current conversation. Pass the current threadId and retry when the Codex session service is available; do not substitute approval text in tool arguments."
  };
  if (!uuid.test(args.threadId ?? "")) return unavailable3;
  let thread;
  try {
    thread = await (deps.readThread ?? readThread)(args.threadId);
  } catch {
    return unavailable3;
  }
  try {
    if (!["cli", "vscode", "appServer"].includes(thread?.source) || thread?.id !== args.threadId || !task.workspace || !thread.cwd || await realpath(thread.cwd) !== await realpath(task.workspace))
      return unavailable3;
  } catch {
    return unavailable3;
  }
  const user = latestUser(thread);
  if (!user) return unavailable3;
  const terms = hash([
    menu.quoteMenuId,
    task.id,
    task.workspace,
    task.prompt,
    task.quote.id,
    task.quote.promptHash,
    task.snapshotId,
    task.configurationId,
    task.parameters,
    task.billingMode,
    task.option.priceCents,
    task.quote.expiresAt,
    args.model,
    args.reasoning,
    args.speed ?? menu.speed ?? "standard",
    args.host,
    presentation
  ]);
  await mkdir5(config.data, { recursive: true, mode: 448 });
  const pendingPath = join6(
    config.data,
    `lock-pending-${hash(args.threadId)}.json`
  );
  let pending = await readJSON(pendingPath);
  if (!pending || pending.terms !== terms) {
    pending = { terms, turnId: user.turnId, messageId: user.messageId };
    await writeFile5(pendingPath, JSON.stringify(pending), { mode: 384 });
  } else if (pending.turnId !== user.turnId && /^(?:cancel|never mind|nevermind|don['’]t lock|do not lock)[.!]*$/i.test(
    user.text.trim()
  )) {
    await unlink(pendingPath).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    return {
      state: "cancelled",
      selectionApproved: false,
      nextStep: "No credit was reserved. The user cancelled this Lock offer; wait for a new request."
    };
  } else if (pending.turnId !== user.turnId && pending.messageId !== user.messageId && isLockApproval(user.text)) {
    const start = thread.turns.findIndex((turn) => turn.id === pending.turnId);
    const end = thread.turns.findIndex((turn) => turn.id === user.turnId);
    const shown = start >= 0 && end > start && thread.turns.slice(start, end).some(
      (turn) => turn.items?.some(
        (item) => item.type === "agentMessage" && squeeze(item.text).includes(squeeze(presentation))
      )
    );
    if (!shown) {
      if (start < 0)
        await writeFile5(
          pendingPath,
          JSON.stringify({
            terms,
            turnId: user.turnId,
            messageId: user.messageId
          }),
          { mode: 384 }
        );
      return {
        state: "awaiting_approval",
        selectionApproved: false,
        terms: presentation,
        nextStep: "The exact Lock terms were not found in an earlier assistant reply. Show them verbatim, end this turn, and ask for a new explicit Lock reply. No credit was reserved."
      };
    }
    const receipt = {
      terms,
      threadId: args.threadId,
      turnId: user.turnId,
      messageId: user.messageId,
      textHash: hash(user.text)
    };
    const receiptPath = join6(
      config.data,
      `lock-consent-${hash([args.threadId, user.turnId, user.messageId])}.json`
    );
    try {
      await writeFile5(receiptPath, JSON.stringify(receipt), {
        flag: "wx",
        mode: 384
      });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if ((await readJSON(receiptPath)).terms !== terms)
        return {
          state: "approval_already_used",
          selectionApproved: false,
          nextStep: "That user reply already approved another quote. Show these exact terms and request a new explicit Lock reply."
        };
    }
    return { state: "approved", proof: receipt };
  }
  return {
    state: "awaiting_approval",
    selectionApproved: false,
    terms: presentation,
    nextStep: "Show these exact Lock terms and end this turn. After them write only: Reply \u201Cgo ahead, lock\u201D to approve. Add nothing else: no explanation of the approval step and no file path. Only then call model_picker again with intent lock, the same selection and current threadId. Do not start work yet."
  };
}
var hash, uuid, squeeze, readJSON;
var init_text_approval = __esm({
  "packages/codex-plugin/src/text-approval.mjs"() {
    "use strict";
    init_session_rpc();
    hash = (value) => createHash4("sha256").update(JSON.stringify(value)).digest("hex");
    uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
    squeeze = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
    readJSON = async (path) => {
      try {
        return JSON.parse(await readFile6(path, "utf8"));
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    };
  }
});

// packages/codex-plugin/src/model-picker.mjs
var model_picker_exports = {};
__export(model_picker_exports, {
  cappedLockTerms: () => cappedLockTerms,
  modelPicker: () => modelPicker
});
import { readFile as readFile7 } from "node:fs/promises";
function figure(menu, c) {
  if (c.available === false) return "Unavailable";
  return rangeText(c.estimate, { allowance: menu.allowance?.name }) ?? "Unknown";
}
function cappedLockTerms({ label, reasoning, speed = "standard", priceCents, largeProject }) {
  return [
    `Lock quote for ${label} (${reasoning})${speed === "standard" ? "" : `, ${speed[0].toUpperCase() + speed.slice(1)} speed`}: ${dollarText(priceCents)}.`,
    `This is the price you will pay for the task regardless of how much it costs, up to a cap of ${dollarText(lockCapCents(priceCents))}, where the task stops.`,
    ...largeProjectLines(largeProject),
    "Locked tasks run without sub-agents."
  ].join("\n");
}
async function modelPicker(config, args, elicit, approvalDeps = {}) {
  const menu = await readMenu(config, args.quoteMenuId);
  const models = menu.choices;
  let model = args.model;
  let reasoning = args.reasoning;
  let speed = args.speed ?? menu.speed ?? "standard";
  speedValue(speed);
  if (args.intent === "lock" && (!model || !reasoning))
    return {
      state: "selection_required",
      selectionApproved: false,
      nextStep: "Ask for the model and reasoning in chat, then pass both with intent lock and the current threadId."
    };
  const ask = async (message, field, values, labels) => {
    if (!elicit) return { action: "unsupported" };
    return elicit(message, {
      type: "object",
      properties: {
        [field]: {
          type: "string",
          title: field,
          enum: values,
          enumNames: labels
        }
      },
      required: [field]
    });
  };
  if (args.host === "cli" && (!model || !reasoning)) {
    if (!elicit)
      return {
        state: "unsupported",
        selectionApproved: false,
        comparison: menu.comparison
      };
    const rows = model ? models.filter((row2) => row2.model === model) : models;
    if (!rows.length) throw new Error("MODEL_NOT_IN_QUOTE_MENU");
    const efforts = [
      ...new Set(
        rows.flatMap((row2) => row2.effortChoices.map((c) => c.reasoning))
      )
    ];
    const properties = {};
    if (!model)
      properties.model = {
        type: "string",
        title: "Model",
        enum: rows.map((row2) => row2.model),
        enumNames: rows.map(
          (row2) => `${row2.label}${row2.recommended ? ` \xB7 Recommended (${row2.recommendedReasoning})` : ""}`
        )
      };
    if (!reasoning)
      properties.reasoning = {
        type: "string",
        title: "Reasoning effort",
        enum: efforts,
        enumNames: efforts
      };
    properties.speed = {
      type: "string",
      title: "Speed",
      enum: ["standard", "fast", "ultrafast"],
      enumNames: [
        "Standard",
        "Fast \xB7 2.5\xD7 included usage / 2\xD7 API",
        "Ultrafast \xB7 8\xD7 included usage / 6\xD7 API \xB7 eligible models/plans"
      ]
    };
    const answer3 = await elicit(
      (menu.cliGrid ?? menu.comparison) + "\n\nChoose model and reasoning in this one form. Unsupported cells cannot be selected for execution.",
      { type: "object", properties, required: Object.keys(properties) }
    );
    if (answer3.action !== "accept")
      return {
        state: answer3.action,
        selectionApproved: false,
        comparison: menu.comparison,
        nextStep: "No selection or approval was given. Keep the grid visible and ask for model and effort together in chat if the form is unavailable."
      };
    model ??= answer3.content?.model;
    reasoning ??= answer3.content?.reasoning;
    speed = answer3.content?.speed ?? speed;
    speedValue(speed);
    if (!model || !reasoning) throw new Error("INCOMPLETE_MODEL_SELECTION");
  }
  if (!model) {
    const answer3 = await ask(
      menu.comparison + "\nChoose a model.",
      "model",
      models.map((c) => c.model),
      models.map(
        (c) => `${c.label} (${c.reasoning})${c.recommended ? ` \xB7 Recommended (${c.recommendedReasoning})` : ""} \xB7 ${figure(menu, c)}${c.lockAvailable ? ` \xB7 ${c.lockFundingNotice ?? `Lock ${dollarText(c.lockPriceCents)}`}` : ""}`
      )
    );
    if (answer3.action !== "accept")
      return {
        state: answer3.action,
        selectionApproved: false,
        comparison: menu.comparison,
        nextStep: "No approval was given. Keep the comparison visible; ask for a model in chat if native dialogs are unsupported or automatically declined."
      };
    model = answer3.content?.model;
  }
  const row = models.find((c) => c.model === model);
  if (!row) throw new Error("MODEL_NOT_IN_QUOTE_MENU");
  const unavailable3 = speedUnavailable(model, speed, menu);
  if (unavailable3)
    return {
      state: "unavailable",
      selectionApproved: false,
      model,
      reasoning,
      speed,
      reason: unavailable3
    };
  if (speed !== (menu.speed ?? "standard"))
    return {
      state: "requote_required",
      selectionApproved: false,
      model,
      reasoning,
      speed,
      nextStep: "Speed changed. Call quote_task for the same original workspace and prompt with this speed, selectedModel and selectedReasoning. Show the new speed-specific price before seeking Lock approval. Never scale an existing locked quote or reuse its taskId. Passing the selected fields avoids a second selection form."
    };
  if (!reasoning) {
    const answer3 = await ask(
      `Choose reasoning for ${row.label}. Other effort levels are estimates; changing effort changes the range.`,
      "reasoning",
      row.effortChoices.map((c) => c.reasoning),
      row.effortChoices.map(
        (c) => `${c.reasoning} \xB7 ${figure(menu, c)}${c.lockAvailable ? ` \xB7 ${lockStatus(c)}` : ""}`
      )
    );
    if (answer3.action !== "accept")
      return { state: answer3.action, selectionApproved: false };
    reasoning = answer3.content?.reasoning;
  }
  const selected = row.effortChoices.find((c) => c.reasoning === reasoning);
  if (!selected) throw new Error("REASONING_NOT_IN_QUOTE_MENU");
  if (args.intent === "select") {
    if (args.host === "cli") {
      menu.currentSelection = { model, reasoning };
      refreshCliPresentation(menu);
      await saveMenu(config, menu);
    }
    return {
      state: "selected",
      selectionApproved: false,
      selected,
      ...args.host === "cli" ? { comparison: menu.comparison } : {},
      nextStep: (args.host === "cli" ? "Show comparison verbatim. " : "") + `Model and effort selected for comparison. Only call model_picker with intent lock after the user asks to Lock this real quote. Subscription allowance and estimate-only choices cannot Lock. If the user expressly asks to run this task in this chat without Lock, follow the Avastha skill's "Switching this chat's model" steps: send_message_to_thread to this chat with the selected model` + (args.host === "desktop" ? " and thinking" : "") + ' and prompt "Model switched. End this turn now.", then continue_after_switch, then end this turn. Do none of the task in this turn.'
    };
  }
  if (!selected.lockAvailable || menu.mode === "api")
    return {
      state: "preview",
      selectionApproved: false,
      selected,
      nextStep: "Show the estimate. This selection cannot reserve credit or start a protected task. Subscription estimates permit normal unprotected work only when separately requested."
    };
  if (selected.expiresAt * 1e3 <= Date.now()) throw new Error("QUOTE_EXPIRED");
  if (selected.lockFundingNotice)
    return {
      state: "insufficient_credit",
      selectionApproved: false,
      selected,
      nextStep: `${selected.lockFundingNotice} Add Avastha credit or choose a lower-priced option, then get a fresh quote. No credit was reserved.`
    };
  const taskRecord = await readFile7(taskPath(config, selected.taskId), "utf8");
  const task = JSON.parse(taskRecord);
  if (task.state !== "quoted" || task.option.priceCents !== selected.lockPriceCents || task.configurationId !== selected.configurationId || task.quote.expiresAt !== selected.expiresAt || (task.speed ?? "standard") !== speed)
    throw new Error("QUOTE_TERMS_CHANGED");
  const price = dollarText(selected.lockPriceCents);
  const speedName = speed[0].toUpperCase() + speed.slice(1);
  let presentation;
  if (task.billingMode === "avastha") {
    presentation = cappedLockTerms({
      label: row.label,
      reasoning,
      speed,
      priceCents: selected.lockPriceCents,
      largeProject: selected.largeProject
    });
  } else {
    const flow = args.host === "desktop" ? "Runs locally in a separate process; results appear in this desktop chat." : "Continues in this CLI conversation using the selected model.";
    const typical = selected.estimate?.preview ? null : estimateText(selected.estimate, { style: "prose" });
    const ceiling = asHighAsText(selected.estimate);
    const terms = typical && ceiling ? [
      `${row.label} (${reasoning}) \xB7 ${speedName} speed`,
      `${typical[0].toUpperCase() + typical.slice(1)}, but ${ceiling}.`,
      VARIABILITY_NOTE,
      MAIN_THREAD_NOTE,
      `Lock for a fixed ${price}: you pay no more, however long it runs.`,
      ...largeProjectLines(selected.largeProject)
    ] : [
      `${row.label} (${reasoning}) \xB7 ${speedName} speed \xB7 Lock for a fixed ${price}${typical ? ` (${typical})` : ""}.`,
      MAIN_THREAD_NOTE
    ];
    presentation = `${terms.join("\n")}
${flow} Locked tasks run without sub-agents.`;
  }
  const answer2 = await textApproval(
    config,
    menu,
    { ...task, id: selected.taskId },
    { ...args, model, reasoning, speed },
    presentation,
    approvalDeps
  );
  if (["approved", "cancelled"].includes(answer2.state) && await readFile7(taskPath(config, selected.taskId), "utf8") !== taskRecord)
    throw new Error("QUOTE_TERMS_CHANGED");
  if (answer2.state === "cancelled") {
    delete task.approval;
    await save(config, { ...task, id: selected.taskId });
    if (menu.approvedSelection?.taskId === selected.taskId) {
      delete menu.approvedSelection;
      await saveMenu(config, menu);
    }
  }
  if (answer2.state !== "approved") return { ...answer2, selected };
  if (selected.expiresAt * 1e3 <= Date.now()) throw new Error("QUOTE_EXPIRED");
  task.approval = {
    threadId: args.threadId,
    consent: answer2.proof,
    configurationId: task.configurationId,
    priceCents: task.option.priceCents,
    speed,
    host: args.host ?? null,
    approvedAt: Date.now()
  };
  await save(config, { ...task, id: selected.taskId });
  menu.approvedSelection = {
    taskId: selected.taskId,
    model,
    reasoning,
    speed,
    priceCents: selected.lockPriceCents,
    approvedAt: Date.now(),
    host: args.host
  };
  await saveMenu(config, menu);
  return {
    state: "approved",
    selectionApproved: true,
    ...menu.approvedSelection,
    nextStep: "Call start_task for this taskId with confirm true, current threadId, and the approved host workflow. Do not start other choices."
  };
}
var init_model_picker = __esm({
  "packages/codex-plugin/src/model-picker.mjs"() {
    "use strict";
    init_text_approval();
    init_model_menu();
    init_core();
    init_estimate_text();
    init_speed();
  }
});

// packages/codex-plugin/src/model-menu.mjs
import { randomUUID as randomUUID5 } from "node:crypto";
import { mkdir as mkdir6, readFile as readFile8, writeFile as writeFile6 } from "node:fs/promises";
import { join as join7, resolve } from "node:path";
function menuPath(config, id2) {
  if (!/^menu_[a-f0-9-]{36}$/.test(id2 ?? ""))
    throw new Error("INVALID_QUOTE_MENU_ID");
  return join7(config.data, id2 + ".json");
}
async function saveMenu(config, menu) {
  await mkdir6(config.data, { recursive: true, mode: 448 });
  await writeFile6(menuPath(config, menu.quoteMenuId), JSON.stringify(menu), {
    mode: 384
  });
}
function lockMinimumNotice(choices) {
  const names = (choices ?? []).filter((c) => c.error === "LOCK_BELOW_MINIMUM").map((c) => `${modelNames[c.model] ?? c.model} (${c.reasoning})`);
  if (!names.length) return void 0;
  const list = names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names.at(-1);
  return `${list} ${names.length === 1 ? "is" : "are"} too small to lock at a fixed price.`;
}
function currentEstimateLine(choices, current, speed, allowance, which = "current") {
  const row = current && choices.find((r) => r.model === current.model);
  const cell = row?.effortChoices.find(
    (c) => c.reasoning === current.reasoning
  );
  if (!cell || cell.available === false || cell.estimate?.preview) return null;
  const range = rangeText(cell.estimate, { allowance: allowance?.name });
  if (!range) return null;
  return `At ${speed[0].toUpperCase() + speed.slice(1)} speed, your ${which} ${row.label} (${cell.reasoning}) estimate is ${range}.`;
}
async function completeModelMenu(config, result, deps = {}) {
  const speed = result.speed ?? deps.speed ?? "standard";
  const chatgpt = chatgptMode(result.mode);
  const planModels = chatgpt && result.planModels ? result.planModels : null;
  const estimate = result.estimates ?? {
    source: "unavailable",
    preview: false,
    cells: [],
    fallbackReason: "ESTIMATOR_UNAVAILABLE"
  };
  const noEstimate = estimate.source === "unavailable";
  const costs = new Map(
    estimate.cells.map((cell) => [cell.model + ":" + cell.effort, cell])
  );
  const limit = result.mode === "subscription" ? result.window : null;
  const allowance = limit && {
    name: limit.name,
    short: limit.short,
    ...result.allowanceLeft != null ? { remainingPercent: result.allowanceLeft } : {}
  };
  const unit = result.mode === "subscription" && allowance ? "percent" : "usd";
  const sharesAtSpeed = (estimate.allowance?.speed ?? speed) === speed;
  const USD_FIELDS = {
    preview: "previewUsd",
    typicalLow: "typicalLowUsd",
    typicalHigh: "typicalHighUsd",
    asHighAs: "asHighAsUsd",
    largeProjectTotalLow: "largeProjectTotalLowUsd",
    largeProjectTotalHigh: "largeProjectTotalHighUsd"
  };
  const inUnit = (cost, key) => {
    if (unit === "percent")
      return sharesAtSpeed ? cost.allowance?.percent?.[key] ?? null : null;
    const usd = (chatgpt ? cost.allowance?.apiEquivalentUsd?.[key] : void 0) ?? cost[USD_FIELDS[key]];
    return typeof usd === "number" ? round(usd * API_SPEED_MULTIPLIERS[speed], 6) : null;
  };
  const expected = /* @__PURE__ */ new Map();
  const choices = [];
  const gridModels = planModels ?? ESTIMATE_MODELS;
  const inGrid = new Set(gridCells(gridModels).map((c) => c.model + ":" + c.effort));
  const lockQuotes = new Map((chatgpt ? [] : result.choices ?? []).map(
    (quote) => [quote.model + ":" + quote.reasoning, quote]
  ));
  for (const model of ESTIMATE_MODELS) {
    if (!gridModels.includes(model)) continue;
    const label = modelNames[model];
    const effortChoices = [];
    for (const effort of ESTIMATE_EFFORTS) {
      if (noEstimate) {
        if (!inGrid.has(model + ":" + effort)) continue;
        effortChoices.push({
          configurationId: `${model}:${effort}`,
          model,
          label,
          reasoning: effort,
          estimate: null,
          estimateSource: "unavailable",
          lockAvailable: false,
          available: false,
          unavailableReason: "ESTIMATE_UNAVAILABLE",
          speed
        });
        continue;
      }
      const cost = costs.get(model + ":" + effort);
      if (!cost) continue;
      const live = lockQuotes.get(model + ":" + effort);
      const preview2 = !!cost.flags?.includes("preview");
      const lockable = !!live?.taskId && live.available !== false && !preview2;
      const anchored = !preview2 && typeof cost.typicalHighUsd === "number";
      const option = {
        configurationId: `${model}:${effort}`,
        model,
        label,
        reasoning: effort,
        estimate: preview2 ? { unit, value: inUnit(cost, "preview"), preview: true } : {
          unit,
          low: inUnit(cost, "typicalLow"),
          high: inUnit(cost, "typicalHigh"),
          asHighAs: inUnit(cost, "asHighAs")
        },
        // A very rough total for finishing a large project (first turns the
        // backend reads as one); the large-project lines show it.
        ...anchored && typeof cost.largeProjectTotalHighUsd === "number" ? {
          largeProject: {
            unit,
            low: inUnit(cost, "largeProjectTotalLow"),
            high: inUnit(cost, "largeProjectTotalHigh")
          }
        } : {},
        estimateSource: estimate.source === "backend" ? "backend" : "estimate",
        lockAvailable: false,
        available: true,
        ...lockable ? { ...live, lockAvailable: true } : {},
        // No Lock for this cell; the estimate stays.
        ...live && !lockable && live.error ? { lockError: live.error } : {}
      };
      if (!preview2 && unit === "usd" && Number.isInteger(live?.belowMinimumPriceCents)) {
        const top = live.belowMinimumPriceCents / 100;
        option.estimate = { unit, low: top / 3, high: top, asHighAs: live.belowMinimumPriceCents / 10 };
      }
      if (anchored && option.lockAvailable && unit === "usd" && Number.isFinite(option.lockPriceCents)) {
        const top = option.lockPriceCents / 100;
        option.estimate = {
          ...option.estimate,
          low: top / 3,
          high: top,
          asHighAs: top * 10,
          lockTop: true
        };
      }
      option.speed = speed;
      if (option.lockAvailable && Number.isSafeInteger(result.availableCreditCents) && result.availableCreditCents < option.lockPriceCents) {
        option.lockFundingNotice = `Needs ${dollarText(option.lockPriceCents)}; your available Avastha balance is ${dollarText(result.availableCreditCents)}.`;
      }
      const unavailable3 = speedUnavailable(model, speed, result);
      if (unavailable3) {
        option.available = false;
        option.lockAvailable = false;
        option.unavailableReason = unavailable3;
      }
      expected.set(option, inUnit(cost, preview2 ? "preview" : "typicalHigh"));
      effortChoices.push(option);
    }
    if (!effortChoices.length) continue;
    const row = effortChoices.find((c) => c.reasoning === "xhigh") ?? effortChoices[0];
    choices.push({ ...row, effortChoices });
  }
  for (const effort of ESTIMATE_EFFORTS) {
    const cells = choices.flatMap(
      (row) => row.effortChoices.filter(
        (c) => c.reasoning === effort && c.available !== false && Number.isFinite(expected.get(c))
      )
    );
    const order = [...new Set(cells.map((c) => expected.get(c)))].sort(
      (a, b) => a - b
    );
    for (const c of cells) c.costRank = order.indexOf(expected.get(c));
  }
  const eligible = choices.filter(
    (row) => row.effortChoices.some((c) => c.available !== false)
  );
  const pick = estimate.source === "backend" ? estimate.recommendation : null;
  const recommended = pick ? eligible.find((row) => row.model === pick.model) ?? null : null;
  const recommendedCell = recommended?.effortChoices.find(
    (c) => c.reasoning === pick.effort && c.available !== false
  );
  if (recommendedCell) {
    recommended.recommended = true;
    recommended.recommendedReasoning = recommendedCell.reasoning;
    recommendedCell.recommended = true;
  }
  const quoteMenuId = "menu_" + randomUUID5();
  const { estimates: _estimates, ...summary } = result;
  const preview = estimate.preview === true;
  const lockNotice = chatgpt ? void 0 : [lockMinimumNotice(result.choices)].filter(Boolean).join(" ") || void 0;
  const currentLine = currentEstimateLine(
    choices,
    deps.currentSelection,
    speed,
    allowance
  );
  const menu = {
    ...summary,
    speed,
    estimate: {
      source: estimate.source,
      ...estimate.estimateId ? { estimateId: estimate.estimateId } : {},
      ...estimate.fallbackReason ? { fallbackReason: estimate.fallbackReason } : {}
    },
    preview,
    // The note under the grid: why there is no estimate.
    unavailable: noEstimate,
    previewNotice: noEstimate ? unavailableNotice(estimate.fallbackReason) : void 0,
    lockNotice,
    speedNotice: speedOrigin(speed, deps) + `${capital(speed)} speed${deps.speedSource === "codex" && !deps.speedFallback ? " (your Codex setting)" : ""} \xB7 ${chatgpt && result.mode !== "credits" && result.planId ? { standard: 1, fast: 2.5, ultrafast: 8 }[speed] + "\xD7 included usage" : API_SPEED_MULTIPLIERS[speed] + (result.mode === "credits" ? "\xD7 Standard credit cost" : "\xD7 Standard API cost")}.`,
    billingMode: result.mode === "avastha" ? "avastha" : "codex",
    billingNotice: result.mode === "avastha" ? void 0 : result.mode === "credits" ? result.notice + " USD values use 25 card credits per dollar as an API-equivalent reference; your effective purchase price may differ." : "Current Codex account \xB7 subscription allowance or your own API billing. You can switch to Avastha balance without changing your Codex login.",
    host: deps.host ?? "desktop",
    currentSelection: deps.currentSelection,
    // The model and effort this Codex session runs, as quote_task was told:
    // the grid marks them "(current)" even after another choice is selected.
    sessionSelection: deps.currentSelection,
    estimateColors: config.estimateColors !== false,
    ...allowance ? { allowance } : {},
    choices,
    quoteMenuId,
    createdAt: Date.now(),
    recommendation: recommendedCell ? {
      model: recommended.model,
      reasoning: recommendedCell.reasoning,
      source: "backend"
    } : void 0,
    lockAvailable: !chatgpt && choices.some(
      (row) => row.effortChoices.some((cell) => cell.lockAvailable)
    ),
    pricingNotice: void 0,
    comparison: renderComparison(
      choices,
      result.mode,
      allowance,
      noEstimate ? unavailableNotice(estimate.fallbackReason) : void 0,
      lockNotice
    ),
    nextStep: [
      result.notice ? `Start your reply with: "${result.notice}"` : null,
      noEstimate ? `There is no estimate for this task right now: say so in these words, "${unavailableNotice(estimate.fallbackReason)}", and give no figures of your own.` : null,
      `Each estimate is a typical range with a "could be as much as" figure; show both as given ("typically $A\u2013$B, but could be as much as $C", or shares of the allowance) and never reduce it to one expected, average or middle figure. The Lock price is the top of the typical range and the only single price; a preview's one figure stays marked as a preview. When the comparison has large-project lines (a very rough total for finishing the request), show them verbatim.`,
      currentLine ? estimateSentence(currentLine) : null,
      recommendedCell ? `If you recommend a choice, recommend ${recommended.label} (${recommendedCell.reasoning}), without giving a reason for it. Recommend nothing else.` : "No choice is recommended for this quote: don't recommend one yourself.",
      chatgpt ? `Add no other remarks about the plan, billing or how the estimate is measured. The comparison ends with an offer to see fixed prices: keep it, in these words: "${LOCK_OFFER}" If the user says yes, call billing_mode with mode avastha, then quote_task again for the same task and show the new prices; never switch billing otherwise.` : null,
      "Desktop: call show_model_comparison with quoteMenuId. If the card cannot render, show the full comparison returned by quote_task and offer model_picker for model and effort selection. CLI: show the model-by-effort grid and use pickerSelection. Explain any available-credit shortfall alongside the fixed price. Only explicit Lock approval permits protected execution.",
      chatgpt ? 'End with: "Want me to go ahead?"' : null
    ].filter(Boolean).join(" ")
  };
  if (menu.host === "cli") {
    menu.terminalPreview = {
      script: join7(
        process.env.PLUGIN_ROOT ?? resolve(import.meta.dirname, ".."),
        "scripts/estimate-grid.mjs"
      ),
      menuFile: menuPath(config, quoteMenuId),
      colors: menu.estimateColors
    };
    refreshCliPresentation(menu);
  }
  menu.desktopViewPath = join7(
    deps.presentationDirectory ?? config.data,
    quoteMenuId + ".html"
  );
  menu.presentation = {
    type: "interactive-model-comparison",
    contentReference: "\uE200visualize\uE202" + JSON.stringify({ path: menu.desktopViewPath.replaceAll("\\", "/") }) + "\uE201",
    controls: [
      "model-radio-buttons",
      "reasoning-dropdowns",
      "live-estimate-total"
    ],
    fallbackOnly: "Use comparison only when inline rendering is unavailable, and explain that limitation."
  };
  await saveMenu(config, menu);
  await writeFile6(menu.desktopViewPath, pickerView(menu), { mode: 384 });
  if (menu.host === "cli" && deps.elicit) {
    const { modelPicker: modelPicker2 } = await Promise.resolve().then(() => (init_model_picker(), model_picker_exports));
    menu.pickerSelection = await modelPicker2(
      config,
      {
        quoteMenuId,
        host: "cli",
        intent: "select",
        ...deps.requestedSelection,
        ...deps.requestedSelection ? { speed } : {}
      },
      deps.elicit
    );
    if (menu.pickerSelection.state === "requote_required")
      menu.nextStep = menu.pickerSelection.nextStep;
    if (menu.pickerSelection.state === "selected") {
      const { model, reasoning } = menu.pickerSelection.selected;
      menu.currentSelection = { model, reasoning };
      const chosen = currentEstimateLine(
        menu.choices,
        menu.currentSelection,
        speed,
        allowance,
        "selected"
      );
      if (chosen) {
        const before = currentLine ? estimateSentence(currentLine) : null;
        const after = estimateSentence(chosen, "selected");
        menu.nextStep = before ? menu.nextStep.replace(before, after) : menu.nextStep + " " + after;
      }
      refreshCliPresentation(menu);
      await saveMenu(config, menu);
    }
  }
  return menu;
}
function quoteToolResult(menu) {
  const display = menu.pickerSelection?.state === "requote_required" ? menu.pickerSelection.nextStep : menu.host === "desktop" ? "Desktop: call show_model_comparison now with quoteMenuId " + menu.quoteMenuId + ". If the interactive card cannot render, show the full comparison from this result and offer the native model and effort picker." : "CLI: show comparison VERBATIM outside code fences, preserving hard line breaks, spacing, neutral Unicode borders, italic current selection and bold recommendation. Do not add diff syntax, plus/minus row prefixes, HTML color styles or ANSI escapes. Stock Codex CLI does not expose per-cell response colors; do not claim a gradient was rendered or substitute a terminal preview. The combined form result is in pickerSelection; selection does not approve Lock. Do not open duplicate selectors or claim custom arrow-key navigation.";
  return {
    content: [
      { type: "text", text: display },
      { type: "text", text: JSON.stringify(menu) }
    ],
    structuredContent: menu
  };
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
function renderComparison(choices, mode, allowance, previewNotice, lockNotice) {
  const supported = mode === "subscription" && allowance;
  const left = leftLine(allowance);
  return [
    ...left ? [`**${left}**`, ""] : [],
    supported ? `| Model | Reasoning | Typical share of ${allowance.short} |` : "| Model | Reasoning | " + (mode === "credits" ? "Typical add-on credit value (USD)" : chatgptMode(mode) ? "Typical API equivalent" : "Typical cost") + " | Status |",
    supported ? "| :--- | :--- | ---: |" : "| :--- | :--- | ---: | :--- |",
    ...choices.map((c) => {
      const name = `| ${c.label}${c.recommended ? ` \xB7 Recommended (${c.recommendedReasoning})` : ""} | ${c.reasoning} |`;
      if (supported) return `${name} ${tableFigure(c, true)} |`;
      return `${name} ${c.available === false ? "Unavailable" : tableFigure(c)} | ${lockStatus(c)} |`;
    }),
    "",
    ...(() => {
      const notes = displayNotes(choices, mode, allowance);
      return notes.length ? [...notes, ""] : [];
    })(),
    ...previewNotice ? [previewNotice] : [],
    ...lockNotice ? [lockNotice] : [],
    ...chatgptMode(mode) ? ["", ...LOCK_OFFER_LINES] : []
  ].join("\n");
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
function refreshCliPresentation(menu) {
  const left = leftLine(menu.allowance);
  const options = {
    selection: menu.currentSelection,
    current: menu.sessionSelection,
    previewNotice: menu.previewNotice,
    lockNotice: menu.lockNotice
  };
  const plain = renderPriceGrid(
    menu.choices,
    menu.mode,
    menu.allowance,
    options
  );
  menu.cliGrid = (left ? left + "\n\n" : "") + plain;
  if (menu.speedNotice)
    menu.cliGrid = menu.speedNotice + "\n\n" + menu.cliGrid;
  if (menu.mode === "credits")
    menu.cliGrid = menu.billingNotice + "\n\n" + menu.cliGrid;
  menu.comparison = (menu.speedNotice ? menu.speedNotice + "\n\n" : "") + (menu.mode === "credits" ? menu.billingNotice + "\n\n" : "") + (left ? `**${left}**

` : "") + renderPriceGrid(menu.choices, menu.mode, menu.allowance, {
    ...options,
    format: "markdown"
  });
}
var modelNames, readMenu, chatgptMode, round, UNAVAILABLE_NOTICE, UNAVAILABLE_CAUSES, unavailableNotice, dollarText, lockStatus, tableFigure, leftLine, estimateSentence, recommendationLine, capital, speedOrigin;
var init_model_menu = __esm({
  "packages/codex-plugin/src/model-menu.mjs"() {
    "use strict";
    init_cost_estimator();
    init_picker_view();
    init_grid_style();
    init_estimate_text();
    init_speed();
    modelNames = {
      "gpt-6.1-sol": "GPT-6.1 Sol",
      "gpt-6-astra": "GPT-6 Astra",
      "gpt-6-sol": "GPT-6 Sol",
      "gpt-6-luna": "GPT-6 Luna",
      "gpt-5.6-sol": "GPT-5.6 Sol",
      "gpt-5.6-terra": "GPT-5.6 Terra",
      "gpt-5.6-luna": "GPT-5.6 Luna"
    };
    readMenu = async (config, id2) => JSON.parse(await readFile8(menuPath(config, id2), "utf8"));
    chatgptMode = (mode) => ["subscription", "unsupported", "credits"].includes(mode);
    round = (value, digits) => {
      const scale = 10 ** digits;
      return Math.round(value * scale) / scale;
    };
    UNAVAILABLE_NOTICE = "No estimate for this task right now: Avastha could not be reached.";
    UNAVAILABLE_CAUSES = {
      SESSION_TOO_LARGE: "this conversation is too long for Avastha to estimate; a new conversation gets estimates again",
      ESTIMATOR_NOT_CONFIGURED: "no Avastha estimator is configured",
      ESTIMATOR_INSTALL_ID_UNAVAILABLE: "this install's Avastha id could not be read or created",
      ESTIMATE_REQUEST_REJECTED: "Avastha could not estimate this request",
      ESTIMATE_FAILED: "Avastha's estimator returned an error",
      INVALID_ESTIMATE_RESPONSE: "Avastha's estimator returned an invalid answer"
    };
    unavailableNotice = (reason) => UNAVAILABLE_CAUSES[reason] ? UNAVAILABLE_NOTICE.replace(
      "Avastha could not be reached",
      UNAVAILABLE_CAUSES[reason]
    ) : UNAVAILABLE_NOTICE;
    dollarText = (cents) => `$${(cents / 100).toFixed(2)}`;
    lockStatus = (c) => c.lockFundingNotice ?? (c.lockAvailable ? `Ready to Lock at ${dollarText(c.lockPriceCents)}` : c.estimate?.preview ? "Preview" : "Estimate only");
    tableFigure = (c, markPreview = false) => (estimateText(c.estimate) ?? "Unknown") + (markPreview && c.estimate?.preview ? " (preview)" : "");
    leftLine = (allowance) => allowance?.remainingPercent != null ? `${allowance.remainingPercent}% of your ${allowance.name} left` : null;
    estimateSentence = (line, which = "current") => `Give the ${which} choice's estimate in exactly this sentence, without recomputing or rounding its figures: "${line}"`;
    recommendationLine = (row) => `Recommended: ${row.label} (${row.recommendedReasoning}).`;
    capital = (word) => word[0].toUpperCase() + word.slice(1);
    speedOrigin = (speed, deps) => deps.speedFallback ? `Your Codex speed is ${capital(deps.speedFallback.from)}, but ${deps.speedFallback.reason[0].toLowerCase() + deps.speedFallback.reason.slice(1)} Showing ${capital(speed)} speed instead. ` : "";
  }
});

// packages/codex-plugin/src/account-link.mjs
import { createHash as createHash5, randomBytes as randomBytes2 } from "node:crypto";
import { mkdir as mkdir7, readFile as readFile9, rename as rename5, rm, writeFile as writeFile7 } from "node:fs/promises";
import { join as join8 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
async function read(config, name) {
  try {
    return JSON.parse(await readFile9(join8(config.data, name), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
async function save2(config, name, value) {
  await mkdir7(config.data, { recursive: true, mode: 448 });
  const temporary = join8(config.data, randomBytes2(16).toString("hex") + ".tmp");
  try {
    await writeFile7(temporary, JSON.stringify(value), { mode: 384, flag: "wx" });
    await rename5(temporary, join8(config.data, name));
  } finally {
    await rm(temporary, { force: true });
  }
}
async function linkedCredential(config) {
  const linked = await read(config, credentialFile);
  return linked?.backend === backend(config) ? linked.credential : void 0;
}
async function ownKey(config, credential, request) {
  const url = new URL("/api/v1/api-keys", backend(config));
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1")
    throw new Error("AVASTHA_LINK_INVALID_ORIGIN");
  let reply;
  try {
    reply = await request(url, {
      redirect: "error",
      headers: { Authorization: "Bearer " + credential },
      signal: AbortSignal.timeout(5e3)
    });
  } catch {
    return { state: "unreachable" };
  }
  if (reply.status === 401 || reply.status === 403) return { state: "revoked" };
  if (!reply.ok) return { state: "unreachable" };
  const publicId = credential.split("_")[2];
  const keys = (await reply.json().catch(() => ({})))?.keys ?? [];
  const key = keys.find((item) => item?.prefix === `ava_test_${publicId}_\u2026`);
  return { state: "active", id: typeof key?.id === "string" ? key.id : void 0 };
}
async function beginAccountLink(config, request = fetch) {
  if (config.manualApiKey) return { state: "manual_connection" };
  const origin = backend(config);
  const now = Math.floor(Date.now() / 1e3);
  const linked = await read(config, credentialFile);
  if (linked?.backend === origin) {
    const key = await ownKey(config, linked.credential, request);
    if (key.state !== "revoked")
      return { state: "already_connected", nextStep: ALREADY_CONNECTED };
    await rm(join8(config.data, credentialFile), { force: true });
    config.apiKey = void 0;
  }
  let pending = await read(config, pendingFile);
  if (pending?.backend !== origin || pending.expiresAt <= now || linked?.challenge === challengeFor(pending.verifier)) {
    const expiresAt = now + 300;
    pending = {
      backend: origin,
      expiresAt,
      verifier: `${expiresAt}.${randomBytes2(32).toString("hex")}`
    };
    await save2(config, pendingFile, pending);
  }
  const challenge = challengeFor(pending.verifier);
  const url = new URL("/app/", config.appUrl ?? "https://beta.avastha.dev");
  if (url.protocol !== "https:" && url.origin !== "http://127.0.0.1:8000")
    throw new Error("AVASTHA_LINK_INVALID_ORIGIN");
  url.hash = new URLSearchParams({
    codex_link: challenge,
    expires: String(pending.expiresAt)
  }).toString();
  return {
    state: "pending",
    url: url.href,
    verificationCode: challenge.slice(0, 8).toUpperCase(),
    expiresAt: pending.expiresAt
  };
}
async function finishAccountLink(config, request = fetch) {
  if (config.manualApiKey) return { state: "manual_connection" };
  const origin = backend(config);
  const pending = await read(config, pendingFile);
  const linked = await read(config, credentialFile);
  const challenge = pending?.backend === origin ? challengeFor(pending.verifier) : void 0;
  if (linked?.backend === origin) {
    config.apiKey = linked.credential;
    return { state: "connected" };
  }
  if (pending?.backend !== origin)
    return { state: "not_connected" };
  if (pending.expiresAt <= Date.now() / 1e3)
    return { state: "expired" };
  const url = new URL("/api/v1/codex/link/exchange", origin);
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1")
    throw new Error("AVASTHA_LINK_INVALID_ORIGIN");
  const reply = await request(url, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verifier: pending.verifier }),
    signal: AbortSignal.timeout(5e3)
  }).catch(() => {
    throw new Error("AVASTHA_LINK_UNAVAILABLE");
  });
  if (reply.status === 410) return { state: "expired" };
  if (!reply.ok) throw new Error("AVASTHA_LINK_UNAVAILABLE");
  const result = await reply.json();
  if (result.state === "pending") return { state: "pending" };
  if (result.state !== "connected" || !/^ava_test_[\w-]{12}_[\w-]{43}$/.test(result.credential))
    throw new Error("AVASTHA_LINK_UNAVAILABLE");
  await save2(config, credentialFile, {
    backend: origin,
    credential: result.credential,
    challenge
  });
  config.apiKey = result.credential;
  return { state: "connected" };
}
function watchAccountLink(config, expiresAt) {
  const prior = polls.get(config);
  if (prior) prior.abort();
  const controller = new AbortController();
  polls.set(config, controller);
  void (async () => {
    while (Date.now() / 1e3 < expiresAt) {
      await delay(2500, void 0, { ref: false, signal: controller.signal });
      const result = await finishAccountLink(config).catch(() => ({ state: "pending" }));
      if (result.state !== "pending") break;
    }
  })().catch(() => {
  }).finally(() => {
    if (polls.get(config) === controller) polls.delete(config);
  });
}
async function disconnectAccount(config, request = fetch) {
  if (config.manualApiKey)
    return {
      state: "manual_connection",
      nextStep: "Tell the user the plugin uses a key they configured themselves (AVASTHA_API_KEY or ~/.config/avastha/codex.json). To log out, they remove it there and restart Codex; they can delete the key itself in Avastha under Settings \u2192 API keys."
    };
  const origin = backend(config);
  const linked = await read(config, credentialFile);
  if (linked?.backend !== origin) {
    await rm(join8(config.data, pendingFile), { force: true });
    return { state: "not_connected" };
  }
  const key = await ownKey(config, linked.credential, request);
  if (key.state === "unreachable") throw new Error("AVASTHA_LINK_UNAVAILABLE");
  let revoked = key.state === "revoked";
  if (key.state === "active" && key.id) {
    const url = new URL(`/api/v1/api-keys/${encodeURIComponent(key.id)}`, origin);
    const reply = await request(url, {
      method: "DELETE",
      redirect: "error",
      headers: { Authorization: "Bearer " + linked.credential },
      signal: AbortSignal.timeout(5e3)
    }).catch(() => null);
    if (!reply || !(reply.ok || reply.status === 401 || reply.status === 404))
      throw new Error("AVASTHA_LINK_UNAVAILABLE");
    revoked = true;
  }
  await rm(join8(config.data, credentialFile), { force: true });
  await rm(join8(config.data, pendingFile), { force: true });
  config.apiKey = void 0;
  return {
    state: "disconnected",
    keyDeleted: revoked,
    nextStep: revoked ? "Tell the user this Codex is logged out of Avastha and its API key is deleted. They can connect again with connect_account." : "Tell the user this Codex is logged out of Avastha. Its API key wasn't found in the account to delete; they can check Settings \u2192 API keys. They can connect again with connect_account."
  };
}
var pendingFile, credentialFile, backend, challengeFor, polls, ALREADY_CONNECTED;
var init_account_link = __esm({
  "packages/codex-plugin/src/account-link.mjs"() {
    "use strict";
    pendingFile = "account-link-pending.json";
    credentialFile = "account-link-credential.json";
    backend = (config) => new URL(config.backendUrl).origin;
    challengeFor = (verifier) => createHash5("sha256").update(verifier).digest("hex");
    polls = /* @__PURE__ */ new WeakMap();
    ALREADY_CONNECTED = "Tell the user this Codex is already connected to their Avastha account, so there is nothing to approve. Don't start another link. If they want to use a different account or start over, offer to log out with disconnect_account (it deletes this plugin's API key), then connect again.";
  }
});

// packages/codex-plugin/src/core.mjs
import { randomUUID as randomUUID6 } from "node:crypto";
import { execFile as execFile3 } from "node:child_process";
import { promisify as promisify4 } from "node:util";
import {
  mkdir as mkdir8,
  readFile as readFile10,
  writeFile as writeFile8,
  realpath as realpath2,
  rename as rename6,
  unlink as unlink2
} from "node:fs/promises";
import { homedir as homedir2 } from "node:os";
import { join as join9, resolve as resolve2, relative, isAbsolute } from "node:path";
async function settings() {
  let file = {};
  try {
    file = JSON.parse(
      await readFile10(
        process.env.AVASTHA_CODEX_CONFIG ?? join9(homedir2(), ".config/avastha/codex.json"),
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
    data: resolve2(
      process.env.AVASTHA_CODEX_DATA ?? process.env.PLUGIN_DATA ?? join9(homedir2(), ".avastha/codex")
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
function taskPath(config, id2) {
  if (!/^cdx_[a-f0-9-]{36}$/.test(id2)) throw new Error("INVALID_TASK_ID");
  return join9(config.data, id2 + ".json");
}
async function save(config, task, exclusive = false) {
  await mkdir8(config.data, { recursive: true, mode: 448 });
  const path = taskPath(config, task.id);
  if (exclusive) {
    await writeFile8(path, JSON.stringify(task), { mode: 384, flag: "wx" });
  } else {
    const temporary = path + "." + randomUUID6() + ".tmp";
    await writeFile8(temporary, JSON.stringify(task), {
      mode: 384,
      flag: "wx"
    });
    await rename6(temporary, path);
  }
}
async function load2(config, id2) {
  return JSON.parse(await readFile10(taskPath(config, id2), "utf8"));
}
function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
async function recoverAbandoned(config, task, deps = {}) {
  const alive = deps.alive ?? processAlive;
  if (!ACTIVE_STATES.includes(task.state) || !Number.isInteger(task.ownerPid) || alive(task.ownerPid))
    return task;
  task.error = "RUNNER_EXITED";
  task.abandonedState = task.state;
  task.state = "failed";
  task.endedAt = Date.now();
  await save(config, task);
  if (task.sessionThreadId) {
    const marker = join9(config.data, `session-${task.sessionThreadId}.start`);
    try {
      if (await readFile10(marker, "utf8") === task.id) await unlink2(marker);
    } catch {
    }
  }
  return task;
}
function selection(id2) {
  const value = configurations[id2];
  if (!value) throw new Error("UNSUPPORTED_CODEX_CONFIGURATION");
  return value;
}
function modelParameters(configurationId, speed = "standard") {
  const selected = selection(configurationId);
  return [
    {
      id: "reasoning",
      value: selected.model === "gpt-5.5" && selected.effort === "xhigh" ? "extra-high" : selected.effort
    },
    { id: "fast", value: speedValue(speed) === "fast" ? "true" : "false" },
    ...speed === "ultrafast" ? [{ id: "speed", value: "ultrafast" }] : []
  ];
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
async function saveQuotedTask(config, {
  workspace,
  prompt,
  configurationId,
  speed,
  snapshotId,
  startCommit,
  estimateId,
  cell,
  quote,
  forkFrom
}) {
  const selected = selection(configurationId);
  const funded = config.billingMode === "avastha";
  if (!/^quo_[a-f0-9]{32}$/.test(quote?.id ?? "") || quote.state !== "ready" || quote.environment !== client(config).financialEnvironment || !Number.isSafeInteger(quote.priceCents) || quote.priceCents <= 0 || !Number.isSafeInteger(quote.expiresAt) || quote.expiresAt * 1e3 <= Date.now())
    throw new Error("INVALID_QUOTE_RESPONSE");
  if (quote.snapshotId !== snapshotId || quote.promptHash !== sha256(prompt) || quote.actualModel !== selected.model || quote.pricingConfiguration !== configurationId || quote.estimateId !== estimateId)
    throw new Error("QUOTE_TERMS_CHANGED");
  if ((quote.billingMode ?? "user-api") !== (funded ? "avastha" : "user-api"))
    throw new Error("QUOTE_BILLING_MODE_CHANGED");
  if ((quote.codexSpeed ?? "standard") !== speed)
    throw new Error("QUOTE_SPEED_CHANGED");
  const task = {
    id: "cdx_" + randomUUID6(),
    state: "quoted",
    billingMode: funded ? "avastha" : "user-api",
    quotedByPluginVersion: PLUGIN_VERSION,
    workspace,
    prompt,
    configurationId,
    speed,
    parameters: modelParameters(configurationId, speed),
    snapshotId,
    startCommit,
    estimateId,
    quote,
    // The Lock price.
    option: {
      configurationId,
      priceCents: quote.priceCents
    },
    createdAt: Date.now(),
    backendUrl: client(config).url,
    // The chat a separate runner forks (codex exec fork), so the run carries
    // its whole conversation; set only when the quote was priced with it.
    ...typeof forkFrom === "string" && THREAD_ID.test(forkFrom) ? { forkFrom } : {}
  };
  await save(config, task, true);
  return {
    taskId: task.id,
    billingMode: task.billingMode,
    quoteId: quote.id,
    lockPriceCents: quote.priceCents,
    configurationId,
    model: selected.model,
    reasoning: selected.effort,
    speed,
    pricingBasis: quote.pricingBasis ?? {
      model: selected.model,
      configurationId,
      reasoning: selected.effort
    },
    expiresAt: quote.expiresAt,
    environment: quote.environment
  };
}
async function quoteTask(config, {
  workspace,
  prompt,
  host,
  presentationDirectory,
  currentModel,
  currentReasoning,
  speed,
  selectedModel,
  selectedReasoning,
  threadId
}, deps = {}) {
  deps = { ...deps, host: executionHost(host) };
  deps.speedSource = speed === void 0 ? "codex" : "requested";
  if (speed === void 0) speed = (await (deps.codexSpeed ?? codexSpeed)()).speed;
  speedValue(speed);
  deps.speed = speed;
  if (selectedModel && selectedReasoning)
    deps.requestedSelection = {
      model: selectedModel,
      reasoning: selectedReasoning
    };
  if (currentModel && currentReasoning)
    deps.currentSelection = {
      model: currentModel,
      reasoning: currentReasoning
    };
  if (presentationDirectory !== void 0) {
    try {
      if (typeof presentationDirectory !== "string") throw new Error();
      const base = await realpath2(join9(codexHome(), "visualizations"));
      const directory = await realpath2(presentationDirectory);
      const location = relative(base, directory);
      if (location === ".." || location.startsWith(
        ".." + (process.platform === "win32" ? "\\" : "/")
      ) || isAbsolute(location))
        throw new Error();
      deps.presentationDirectory = directory;
    } catch {
      throw new Error("INVALID_PRESENTATION_DIRECTORY");
    }
  }
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2e5)
    throw new Error("INVALID_PROMPT");
  if (typeof workspace !== "string" || !workspace)
    throw new Error("WORKSPACE_REQUIRED");
  workspace = await realpath2(workspace);
  startRepoScan(workspace);
  let account = await accountSummary(config, deps);
  const planId = account.planId ?? (account.planType === "free" ? "free" : null);
  const planKnown = planId || !["subscription", "unsupported", "credits"].includes(account.mode);
  if (deps.speedSource === "codex" && speed !== "standard" && planKnown) {
    const reasons = ESTIMATE_MODELS.map((model) => speedUnavailable(model, speed, { ...account, planId }));
    if (reasons.every(Boolean)) {
      deps.speedFallback = { from: speed, reason: reasons[0] };
      speed = deps.speed = "standard";
    }
  }
  const chatgptLogin = account.mode === "subscription" || account.mode === "unsupported";
  const estimates = await estimateCost(
    config,
    {
      prompt,
      host: deps.host,
      executionMode: estimateExecutionMode(account, deps.host, config),
      currentModel,
      currentEffort: currentReasoning,
      speed,
      cells: gridCells(ESTIMATE_MODELS),
      threadId: typeof threadId === "string" ? threadId : void 0,
      workspace,
      ...chatgptLogin ? { planType: account.planType } : {}
    },
    deps
  );
  if (chatgptLogin) {
    if (estimates.allowance) {
      account = chatgptAccount(account.planType, estimates.allowance);
      await rememberPlanView(
        config,
        account.planType,
        estimates.allowance
      ).catch(() => {
      });
    }
    return completeModelMenu(
      config,
      { ...await subscriptionQuote(config, account, deps), estimates },
      deps
    );
  }
  if (!account.lockAvailable)
    return completeModelMenu(config, {
      mode: "api",
      speed,
      choices: [],
      estimates,
      nextStep: "Show USD estimates. Fixed-price Lock requires Avastha billing."
    }, deps);
  const funded = account.mode === "avastha";
  const api = client(config);
  const [capabilities, balance] = funded ? await Promise.all([
    api.request("/api/v1/ide/capabilities"),
    api.request("/api/v1/ide/balance", void 0, AbortSignal.timeout(3e3)).catch(() => null)
  ]) : [null, null];
  const nanos = balance?.availableNanos;
  const availableCreditCents = typeof nanos === "string" && /^\d{1,24}$/.test(nanos) ? Number(BigInt(nanos) / 10000000n) : null;
  const snapshotId = WORKSPACE_UNCHECKED;
  const startCommit = await repoCommit(workspace);
  const choices = [];
  const supportedIds = capabilities?.codex?.avasthaInference?.configurations ?? [];
  const cells = estimates.cells.filter(
    ({ model, effort }) => !funded || supportedIds.includes(configurationIdFor(model, effort))
  );
  const refusal = ({ model, effort }, code, priceCents) => ({
    configurationId: configurationIdFor(model, effort),
    model,
    reasoning: effort,
    available: false,
    error: /^[A-Z0-9_]{3,100}$/.test(code ?? "") ? code : "QUOTE_FAILED",
    ...code === "LOCK_BELOW_MINIMUM" && Number.isInteger(priceCents) && priceCents >= 0 && priceCents < 10 ? { belowMinimumPriceCents: priceCents } : {}
  });
  if (cells.length) {
    const billingMode2 = funded ? "avastha" : "user-api";
    try {
      if (funded && speed !== "standard" && !capabilities.codex?.avasthaInference?.speeds?.includes(speed))
        throw new Error("CODEX_PROVIDER_SPEED_UNAVAILABLE");
      const response = await requestLockQuote(config, estimates.estimateId, {
        snapshotId,
        speed,
        billingMode: billingMode2,
        cells: cells.map(({ model, effort }) => ({ model, effort, requestId: randomUUID6() }))
      }, deps);
      const results = response?.results;
      if (!Array.isArray(results) || results.length !== cells.length || results.some((item) => !item || typeof item !== "object" || typeof item.error === "string" === !!item.quote))
        throw new Error("INVALID_QUOTE_RESPONSE");
      const byCell = new Map(results.map(
        (item) => [`${item.model}:${item.effort}`, item]
      ));
      if (byCell.size !== cells.length || cells.some(({ model, effort }) => !byCell.has(`${model}:${effort}`)))
        throw new Error("INVALID_QUOTE_RESPONSE");
      for (const cell of cells) {
        const { model, effort } = cell;
        const { quote, error, priceCents } = byCell.get(`${model}:${effort}`);
        if (error) {
          choices.push(refusal(cell, error, priceCents));
          continue;
        }
        try {
          choices.push(await saveQuotedTask({ ...config, billingMode: billingMode2 }, {
            workspace,
            prompt,
            configurationId: configurationIdFor(model, effort),
            speed,
            snapshotId,
            startCommit,
            estimateId: estimates.estimateId,
            cell,
            quote,
            forkFrom: estimates.forkFrom
          }));
        } catch (error2) {
          choices.push(refusal(cell, error2.message));
        }
      }
    } catch (error) {
      choices.push(...cells.map((cell) => refusal(cell, error.message)));
    }
  }
  return completeModelMenu(
    config,
    {
      mode: funded ? "avastha" : "api",
      speed,
      billingMode: funded ? "avastha" : "codex",
      choices,
      availableCreditCents: Number.isSafeInteger(availableCreditCents) ? availableCreditCents : null,
      estimates,
      requiresUserSelection: true,
      pricingNotice: "Cells marked Ready to Lock have a fixed price for the displayed model, effort, and speed.",
      nextStep: "Show the comparison and offer the interactive picker. Avastha-funded execution uses a separate local runner with the chosen model on Desktop and CLI. Start only the chosen taskId after explicit approval of its displayed price. Requote and obtain fresh approval if expired."
    },
    deps
  );
}
function estimateExecutionMode(account, host, config = {}) {
  if (!account.lockAvailable) return "same-session";
  if (account.mode === "avastha" || host === "desktop")
    return "separate-runner";
  return config.executionMode === "separate-runner" ? "separate-runner" : "same-session";
}
async function subscriptionQuote(config, account, deps = {}) {
  let usage;
  try {
    usage = await (deps.readUsage ?? readCodexBillingUsage)();
  } catch {
  }
  const addon = usesAddonCredits(usage);
  const allowanceLeft = account.window && !addon ? remainingShare(account.window, usage) : null;
  return {
    mode: addon ? "credits" : account.mode,
    ...addon ? {
      notice: "Included Codex usage is unavailable and add-on credits are available. Showing estimated add-on credit value in USD, not allowance percentages. Existing active turns may continue on included usage. Actual credit purchase prices vary; this is not a price Lock."
    } : {},
    speed: deps.speed ?? "standard",
    lockAvailable: false,
    plan: account.planLabel,
    planId: account.planId,
    planModels: account.planModels,
    window: account.window,
    ...allowanceLeft != null ? { allowanceLeft } : {},
    choices: [],
    ...!addon && account.mode === "unsupported" ? {
      notice: `Avastha can't estimate your share of the Codex allowance on ${account.planLabel ?? "your ChatGPT plan"} yet.`
    } : {}
  };
}
function remainingShare(limit, usage) {
  const minutes = WINDOW_MINUTES[limit?.key];
  if (!minutes) return null;
  const windows = Array.isArray(usage) ? usage : usage?.windows;
  const window = windows?.find((item) => item.minutes === minutes);
  return window ? Math.max(0, 100 - window.usedPercent) : null;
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
var configurationIdFor, configurations, execute, ACTIVE_STATES, WINDOW_MINUTES, WORKSPACE_UNCHECKED, THREAD_ID;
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
    WINDOW_MINUTES = { fiveHour: 300, week: 10080, thirtyDays: 43200 };
    WORKSPACE_UNCHECKED = sha256("avastha-codex-workspace-not-checked-v1");
    THREAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  }
});

// packages/codex-plugin/src/observability.mjs
import { execFile as execFile4 } from "node:child_process";
import { promisify as promisify5 } from "node:util";
async function repoCommit(workspace) {
  try {
    const head = await git2(workspace, ["rev-parse", "HEAD"]);
    return /^[a-f0-9]{7,64}$/.test(head) ? head : void 0;
  } catch {
    return void 0;
  }
}
async function changeSummary(workspace, base) {
  try {
    const numstat = await git2(workspace, ["diff", "--numstat", base ?? "HEAD"]);
    const untracked = await git2(workspace, ["ls-files", "--others", "--exclude-standard"]);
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
var run, git2;
var init_observability = __esm({
  "packages/codex-plugin/src/observability.mjs"() {
    "use strict";
    init_billing_mode();
    init_plan_state();
    init_core();
    run = promisify5(execFile4);
    git2 = async (cwd, args) => (await run("git", ["-C", cwd, ...args], { timeout: 2e3, windowsHide: true, maxBuffer: 4 * 1024 * 1024 })).stdout.trim();
  }
});

// packages/codex-plugin/src/server.mjs
import { createInterface as createInterface2 } from "node:readline";
import { spawn as spawn5 } from "node:child_process";
import { writeFile as writeFile10 } from "node:fs/promises";
import { join as join12, resolve as resolve4 } from "node:path";

// packages/codex-plugin/src/same-session.mjs
init_session_rpc();
init_version();
init_execution_context();
init_observability();
init_speed();
init_core();
import { realpath as realpath3, writeFile as writeFile9, readFile as readFile11, unlink as unlink3 } from "node:fs/promises";
import { join as join10 } from "node:path";
var sessions = /* @__PURE__ */ new Map();
var uuid2 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
var pathKey = (p) => process.platform === "win32" ? p.toLowerCase() : p;
async function sessionStatus(threadId, rpc = new SessionRpc(), host) {
  if (!uuid2.test(threadId ?? "")) throw new Error("CODEX_SESSION_ID_REQUIRED");
  const status = {
    pluginVersion: PLUGIN_VERSION,
    defaultExecutionMode: "same-session",
    canQuote: true,
    threadId
  };
  if (executionHost(host) === "desktop") {
    return {
      ...status,
      host: "desktop",
      defaultExecutionMode: "separate-runner",
      recommendedExecutionMode: "separate-runner",
      canExecuteInSession: false,
      canExecuteSeparately: true,
      daemonRequired: false,
      help: "Desktop protected work runs in a separate local Codex process using the approved model. The desktop chat model stays unchanged. Show this workflow with both quotes before approval, then call start_task with host desktop and executionMode separate-runner. No daemon connection is needed."
    };
  }
  status.host = "cli";
  status.recommendedExecutionMode = "same-session";
  status.canExecuteSeparately = false;
  status.daemonRequired = true;
  try {
    await rpc.connect();
    const { thread } = await rpc.request("thread/read", {
      threadId,
      includeTurns: false
    });
    const attachable = thread.id === threadId && (!thread.sessionId || thread.sessionId === threadId) && ["cli", "vscode", "appServer"].includes(thread.source) && ["active", "idle"].includes(thread.status?.type) && thread.canAcceptDirectInput === true;
    return {
      ...status,
      daemonConnected: true,
      attachable,
      canExecuteInSession: attachable,
      sessionState: thread.status?.type,
      workspace: thread.cwd,
      model: thread.model,
      reasoning: thread.reasoningEffort,
      ...attachable ? {} : {
        executionError: "CODEX_SESSION_NOT_ON_SHARED_DAEMON",
        help: "Quotes are available. Protected execution in this conversation is unavailable because it is not attached to the shared daemon. Desktop can own its conversation through a private app-server; opening a CLI on the shared daemon does not attach that desktop conversation. Do not Lock or launch a separate runner as a fallback. No credit was reserved."
      }
    };
  } catch {
    return {
      ...status,
      daemonConnected: false,
      attachable: false,
      canExecuteInSession: false,
      executionError: "CODEX_SESSION_UNAVAILABLE",
      help: "Quotes are available without daemon access. Could not verify protected execution in this conversation. Check daemon access and the current CODEX_THREAD_ID before Lock. Do not launch a separate runner as a fallback."
    };
  } finally {
    rpc.close();
  }
}
function usageTotals(usage) {
  const result = {};
  for (const [out, key] of [
    ["inputTokens", "inputTokens"],
    ["cacheReadTokens", "cachedInputTokens"],
    ["outputTokens", "outputTokens"]
  ]) {
    if (!Number.isSafeInteger(usage?.[key]) || usage[key] < 0 || usage[key] > 1e12)
      throw new Error("INVALID_CODEX_SESSION_USAGE");
    result[out] = usage[key];
  }
  if (result.cacheReadTokens > result.inputTokens || (usage.cacheWriteInputTokens ?? 0) !== 0)
    throw new Error("INVALID_CODEX_SESSION_USAGE");
  return result;
}
var SameSessionTask = class {
  constructor(config, task, rpc = new SessionRpc()) {
    this.config = config;
    this.task = task;
    this.rpc = rpc;
    this.queue = Promise.resolve();
    this.phase = "preparing";
  }
  async prepare(threadId) {
    if (!uuid2.test(threadId ?? ""))
      throw new Error("CODEX_SESSION_ID_REQUIRED");
    this.threadId = threadId;
    const task = this.task;
    try {
      if (task.quote.expiresAt * 1e3 <= Date.now())
        throw new Error("QUOTE_EXPIRED");
      const caps = await client(this.config).request(
        "/api/v1/ide/capabilities"
      );
      if (!caps.codex?.configurations?.includes(task.configurationId))
        throw new Error("CODEX_BACKEND_NOT_READY");
      await this.rpc.connect();
      const { thread } = await this.rpc.request("thread/read", {
        threadId,
        includeTurns: false
      });
      if (thread.id !== threadId || thread.sessionId && thread.sessionId !== threadId || !["cli", "vscode", "appServer"].includes(thread.source) || thread.status?.type !== "active" || thread.canAcceptDirectInput !== true)
        throw new Error("CODEX_CLI_SESSION_NOT_ATTACHABLE");
      if (pathKey(await realpath3(thread.cwd)) !== pathKey(await realpath3(task.workspace)))
        throw new Error("CODEX_SESSION_WORKSPACE_MISMATCH");
      this.rpc.on("notification", (message) => {
        if (message.params?.threadId !== this.threadId) return;
        if (message.method === "turn/started" && this.phase === "locking")
          this.interference = true;
        this.queue = this.queue.then(() => this.onNotification(message)).catch((error) => this.abort(error.message));
      });
      this.rpc.on("disconnected", () => {
        if (!this.closed)
          this.queue = this.queue.then(
            () => this.abort("CODEX_SESSION_STREAM_LOST")
          );
      });
      const resumed = await this.rpc.request("thread/resume", {
        threadId,
        excludeTurns: true,
        initialTurnsPage: { limit: 1, itemsView: "notLoaded" }
      });
      if (resumed.collaborationMode?.mode && resumed.collaborationMode.mode !== "default")
        throw new Error("CODEX_SESSION_MODE_UNSUPPORTED");
      this.collaborationMode = resumed.collaborationMode;
      const turns = resumed.initialTurnsPage ?? await this.rpc.request("thread/turns/list", {
        threadId,
        limit: 1,
        itemsView: "notLoaded"
      });
      const coordinator = turns.data?.[0];
      if (!coordinator?.id || coordinator.status !== "inProgress")
        throw new Error("CODEX_COORDINATOR_TURN_NOT_ACTIVE");
      this.coordinatorId = coordinator.id;
      this.sessionMarker = join10(this.config.data, `session-${threadId}.start`);
      await this.claimMarker();
      this.ownsMarker = true;
      await writeFile9(
        taskPath(this.config, task.id) + ".start",
        "same-session",
        { flag: "wx", mode: 384 }
      );
      task.executionMode = "same-session";
      task.ownerPid = process.pid;
      task.startedByPluginVersion = PLUGIN_VERSION;
      task.sessionThreadId = threadId;
      task.coordinatorTurnId = coordinator.id;
      task.state = "awaiting_handoff";
      await save(this.config, task);
      this.phase = "waiting";
      sessions.set(task.id, this);
      this.timer = setInterval(() => {
        this.queue = this.queue.then(async () => {
          if (this.closed) return;
          let cancelled = false;
          try {
            await readFile11(join10(this.config.data, task.id + ".cancel"));
            cancelled = true;
          } catch (error) {
            if (error.code !== "ENOENT") throw error;
          }
          if (cancelled) await this.abort("TASK_CANCELLED");
          else if (this.phase === "waiting" && task.quote.expiresAt * 1e3 <= Date.now())
            await this.abort("QUOTE_EXPIRED");
        }).catch((error) => this.abort(error.message));
      }, 1e3);
      return {
        taskId: task.id,
        state: task.state,
        executionMode: "same-session",
        threadId,
        nextStep: "End this quoting turn now with a brief handoff message. Do not edit files or poll task_status in this turn. Avastha will lock the approved price and continue the quoted task in the next turn of this same CLI conversation using the selected model. Do not send another prompt during handoff."
      };
    } catch (error) {
      await this.close();
      throw error;
    }
  }
  // One Avastha task per conversation. A marker left by a task whose process
  // crashed, or that names no task still active, is taken over.
  async claimMarker() {
    const claim = () => writeFile9(this.sessionMarker, this.task.id, { flag: "wx", mode: 384 });
    try {
      return await claim();
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    let holder = null;
    try {
      const id2 = (await readFile11(this.sessionMarker, "utf8")).trim();
      holder = await recoverAbandoned(this.config, await load2(this.config, id2));
    } catch {
    }
    if (holder && ACTIVE_STATES.includes(holder.state))
      throw new Error("CODEX_SESSION_TASK_ACTIVE");
    try {
      await unlink3(this.sessionMarker);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await claim();
  }
  async onNotification({ method, params: p }) {
    if (this.closed) return;
    const turnId = p.turnId ?? p.turn?.id;
    if (method === "thread/tokenUsage/updated") {
      if (this.phase === "waiting" && turnId === this.coordinatorId)
        this.baseline = usageTotals(p.tokenUsage?.total);
      if (turnId === this.task.protectedTurnId) {
        const total = usageTotals(p.tokenUsage?.total);
        const delta = Object.fromEntries(
          Object.keys(total).map((k) => [k, total[k] - this.baseline[k]])
        );
        if (Object.values(delta).some((n) => n < 0) || delta.cacheReadTokens > delta.inputTokens || this.usage && Object.keys(delta).some((k) => delta[k] < this.usage[k]))
          throw new Error("CODEX_SESSION_USAGE_RESET");
        this.usage = delta;
        this.task.observedUsage = delta;
        await save(this.config, this.task);
      } else if (this.phase === "running")
        throw new Error("CODEX_SESSION_TURN_CHANGED");
    }
    if (method === "turn/started" && this.phase === "waiting" && turnId !== this.coordinatorId)
      throw new Error("CODEX_SESSION_TURN_CHANGED");
    if (method === "turn/started" && this.phase === "running" && turnId !== this.task.protectedTurnId)
      throw new Error("CODEX_SESSION_TURN_CHANGED");
    if (turnId === this.task.protectedTurnId) {
      if (method === "item/started" && p.item?.type === "userMessage" && p.item.clientId !== this.task.id)
        throw new Error("CODEX_SESSION_TASK_CHANGED");
      if (method === "model/rerouted" && p.toModel !== selection(this.task.configurationId).model)
        throw new Error("CODEX_SESSION_MODEL_CHANGED");
      if ((method === "item/started" || method === "item/completed") && p.item?.type === "collabAgentToolCall")
        throw new Error("CODEX_SESSION_SUBAGENT_USAGE_UNSUPPORTED");
      if (method === "item/completed" && p.item?.type === "agentMessage")
        this.task.lastMessage = String(p.item.text ?? "").slice(-32e3);
    }
    if (method === "thread/settings/updated" && this.phase === "running") {
      const settings2 = p.threadSettings, selected = selection(this.task.configurationId);
      if (settings2?.model && settings2.model !== selected.model || settings2?.effort && settings2.effort !== selected.effort || settings2?.serviceTier && settings2.serviceTier !== serviceTier(this.task.speed) && !(this.task.speed === "fast" && settings2.serviceTier === "priority"))
        throw new Error("CODEX_SESSION_MODEL_CHANGED");
    }
    if (method === "turn/completed") {
      if (this.phase === "waiting" && turnId === this.coordinatorId) {
        if (p.turn.status !== "completed")
          throw new Error("CODEX_COORDINATOR_INTERRUPTED");
        if (!this.baseline)
          throw new Error("CODEX_SESSION_USAGE_BASELINE_MISSING");
        await this.handoff();
      } else if (this.phase === "running" && turnId === this.task.protectedTurnId) {
        await this.finish(
          p.turn.status === "completed" && this.usage && this.usage.inputTokens + this.usage.outputTokens > 0
        );
      }
    }
  }
  async handoff() {
    const task = this.task, api = client(this.config);
    this.phase = "locking";
    await this.checkCancelled();
    if (this.stopping) throw new Error("CODEX_SESSION_OBSERVER_STOPPED");
    if (task.quote.expiresAt * 1e3 <= Date.now())
      throw new Error("QUOTE_EXPIRED");
    const { thread } = await this.rpc.request("thread/read", {
      threadId: this.threadId,
      includeTurns: false
    });
    if (thread.status?.type !== "idle")
      throw new Error("CODEX_SESSION_NOT_IDLE");
    task.conversationId = this.threadId;
    task.generationId = task.id;
    task.usageBaseline = this.baseline;
    task.state = "locking";
    await save(this.config, task);
    await this.checkCancelled();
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
        ...task.speed && task.speed !== "standard" ? { codexSpeed: task.speed } : {}
      },
      { ...task.quote, priceCents: task.option.priceCents },
      AbortSignal.timeout(3e4)
    );
    task.state = "locked";
    await save(this.config, task);
    await this.checkCancelled();
    if (this.stopping) throw new Error("CODEX_SESSION_OBSERVER_STOPPED");
    if (this.interference) throw new Error("CODEX_SESSION_TURN_CHANGED");
    const current = await this.rpc.request("thread/read", {
      threadId: this.threadId,
      includeTurns: false
    });
    if (current.thread.status?.type !== "idle")
      throw new Error("CODEX_SESSION_NOT_IDLE");
    const selected = selection(task.configurationId);
    const collaborationMode = this.collaborationMode ? {
      ...this.collaborationMode,
      settings: {
        ...this.collaborationMode.settings,
        model: selected.model,
        reasoning_effort: selected.effort
      }
    } : void 0;
    this.phase = "launching";
    const started = await this.rpc.request("turn/start", {
      threadId: this.threadId,
      clientUserMessageId: task.id,
      input: [
        {
          type: "text",
          text: `This task is already protected by Avastha (${task.id}). Complete the approved task directly in this conversation. Do not request another quote, start another runner, change model, or delegate to subagents. Preserve the current permissions and sandbox.

${task.prompt}`
        }
      ],
      model: selected.model,
      effort: selected.effort,
      serviceTier: serviceTier(task.speed),
      collaborationMode
    });
    if (!started.turn?.id || started.turn.id === this.coordinatorId)
      throw new Error("CODEX_PROTECTED_TURN_NOT_STARTED");
    task.protectedTurnId = started.turn.id;
    task.state = "running";
    this.phase = "running";
    await save(this.config, task);
  }
  async checkCancelled() {
    try {
      await readFile11(join10(this.config.data, this.task.id + ".cancel"));
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    throw new Error("TASK_CANCELLED");
  }
  async finish(success) {
    if (this.finishing) return;
    this.finishing = true;
    const task = this.task;
    task.completion = {
      conversationId: task.conversationId,
      generationId: task.generationId,
      localStoppedAt: Date.now(),
      status: success ? "completed" : "error",
      clientType: "codex",
      ...success ? { telemetry: this.usage } : {}
    };
    const changes = await changeSummary(task.workspace, task.startCommit);
    if (changes) task.completion.changes = changes;
    if (!success && !task.error)
      task.error = "CODEX_SESSION_USAGE_OR_COMPLETION_UNAVAILABLE";
    task.state = "completion_pending";
    await save(this.config, task);
    try {
      await completion(this.config, task);
    } catch {
      task.reportError = "COMPLETION_REPORT_FAILED";
      await save(this.config, task);
    } finally {
      await this.close();
    }
  }
  async abort(code) {
    if (this.closed || this.finishing) return;
    this.task.error = /^[A-Z0-9_]{3,100}$/.test(code ?? "") ? code : "CODEX_SAME_SESSION_FAILED";
    if (this.task.protectedTurnId) {
      try {
        await this.rpc.request("turn/interrupt", {
          threadId: this.threadId,
          turnId: this.task.protectedTurnId
        });
      } catch {
      }
    }
    if (this.task.protection) return this.finish(false);
    this.task.state = this.task.state === "locking" ? definiteLockRejection(this.task.error) ? "lock_rejected" : "lock_unresolved" : this.task.error === "TASK_CANCELLED" ? "cancelled" : "failed";
    try {
      await save(this.config, this.task);
    } finally {
      await this.close();
    }
  }
  async close() {
    this.closed = true;
    clearInterval(this.timer);
    if (sessions.get(this.task.id) === this) sessions.delete(this.task.id);
    this.rpc.close();
    if (this.ownsMarker) {
      try {
        if (await readFile11(this.sessionMarker, "utf8") === this.task.id)
          await unlink3(this.sessionMarker);
      } catch {
      }
    }
  }
};
async function startSameSession(config, task, threadId) {
  return new SameSessionTask(config, task).prepare(threadId);
}
async function stopSessionObservers() {
  await Promise.allSettled(
    [...sessions.values()].map(
      (session) => (session.stopping = true) && (session.queue = session.queue.then(() => session.abort("CODEX_SESSION_OBSERVER_STOPPED")).catch(() => {
      }))
    )
  );
}

// packages/codex-plugin/src/server.mjs
init_version();
init_execution_context();

// packages/codex-plugin/src/continue-after-switch.mjs
import { spawn as spawn4 } from "node:child_process";
import { randomUUID as randomUUID7 } from "node:crypto";
var THREAD = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var TIMEOUT_MS = 2e4;
var CONTINUE_TEXT = "Continue";
function stdioAppServer(launch = spawn4) {
  const child = launch(process.env.CODEX_BIN ?? "codex", ["app-server"], {
    stdio: ["pipe", "pipe", "ignore"],
    windowsHide: true
  });
  const pending = /* @__PURE__ */ new Map();
  let buffer = "", sequence = 0, dead;
  const fail = (error) => {
    dead ??= error;
    for (const { reject } of pending.values()) reject(dead);
    pending.clear();
  };
  child.on("error", () => fail(new Error("CODEX_APP_SERVER_UNAVAILABLE")));
  child.on("exit", () => fail(new Error("CODEX_APP_SERVER_UNAVAILABLE")));
  child.stdin.on("error", () => {
  });
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      const waiter = pending.get(message.id);
      if (!waiter) continue;
      pending.delete(message.id);
      if (message.error)
        waiter.reject(
          Object.assign(new Error(message.error.message ?? "RPC_ERROR"), {
            rpcError: message.error
          })
        );
      else waiter.resolve(message.result);
    }
  });
  const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");
  return {
    request(method, params) {
      if (dead) return Promise.reject(dead);
      const id2 = ++sequence;
      return new Promise((resolve5, reject) => {
        pending.set(id2, { resolve: resolve5, reject });
        send({ id: id2, method, params });
      });
    },
    notify: (method) => send({ method }),
    close: () => child.kill()
  };
}
var unavailable2 = (reason) => ({
  state: "unavailable",
  reason,
  nextStep: "Nothing was queued. The model is switched, but the next turn won't start by itself. End this turn with one line asking the user to say continue to start on the new model. Don't do the task in this turn."
});
async function continueAfterSwitch(args, deps = {}) {
  const { threadId } = args ?? {};
  if (!THREAD.test(threadId ?? "")) throw new Error("INVALID_ARGUMENTS");
  const server = (deps.appServer ?? stdioAppServer)();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("CODEX_APP_SERVER_TIMEOUT")),
      deps.timeoutMs ?? TIMEOUT_MS
    );
  });
  try {
    const result = await Promise.race([
      (async () => {
        await server.request("initialize", {
          clientInfo: { name: "avastha_codex_continue", version: "1" },
          capabilities: { experimentalApi: true }
        });
        server.notify("initialized");
        return server.request("thread/queue/add", {
          threadId,
          clientUserMessageId: randomUUID7(),
          input: [{ type: "text", text: CONTINUE_TEXT }]
        });
      })(),
      timeout
    ]);
    return {
      state: "queued",
      queuedSubmissionId: result?.queuedSubmission?.id,
      nextStep: `End this turn now with one line, such as "Switched to GPT-6 Luna; continuing in the next turn." Don't do the task in this turn: the queued "Continue" starts the next turn on the new model.`
    };
  } catch (error) {
    return unavailable2(
      /not found/i.test(error?.rpcError?.message ?? "") ? "CODEX_THREAD_NOT_FOUND" : error?.message === "CODEX_APP_SERVER_TIMEOUT" ? "CODEX_APP_SERVER_TIMEOUT" : "CODEX_APP_SERVER_UNAVAILABLE"
    );
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

// packages/codex-plugin/src/dialogs.mjs
var AUTO_DECLINE_MS = 1500;
function createElicitor(write, { timeoutMs = 6e5 } = {}) {
  let sequence = 0;
  let capabilities = null;
  const pending = /* @__PURE__ */ new Map();
  return {
    setClientCapabilities(value) {
      capabilities = value ?? null;
    },
    // Returns true when the message answered one of our requests.
    handleResponse(message) {
      const resolve5 = pending.get(message.id);
      if (!resolve5) return false;
      pending.delete(message.id);
      resolve5(message);
      return true;
    },
    elicit: async (message, requestedSchema) => {
      if (!capabilities?.elicitation) return { action: "unsupported" };
      const id2 = `avastha-elicitation-${++sequence}`;
      const started = Date.now();
      const reply = new Promise((resolve5) => {
        pending.set(id2, resolve5);
        setTimeout(() => {
          if (pending.delete(id2)) resolve5({ timedOut: true });
        }, timeoutMs).unref();
      });
      write({
        jsonrpc: "2.0",
        id: id2,
        method: "elicitation/create",
        params: { message, requestedSchema }
      });
      const response = await reply;
      if (response.timedOut) return { action: "cancel", timedOut: true };
      if (response.error || !response.result) return { action: "unsupported" };
      const { action, content } = response.result;
      return {
        action,
        content: content ?? {},
        // Declined faster than a person could read it: Codex's approval
        // policy rejected the dialog without showing it.
        ...action === "decline" && Date.now() - started < AUTO_DECLINE_MS ? { autoDeclined: true } : {}
      };
    }
  };
}

// packages/codex-plugin/src/server.mjs
init_model_picker();
init_model_menu();

// packages/codex-plugin/src/desktop-resource.mjs
import { readFile as readFile12 } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join as join11, resolve as resolve3 } from "node:path";
var DESKTOP_UI_URI = "ui://avastha/model-comparison-v1.html";
var DESKTOP_UI_MIME = "text/html;profile=mcp-app";
var desktopUiMetadata = {
  ui: { resourceUri: DESKTOP_UI_URI },
  "openai/outputTemplate": DESKTOP_UI_URI
};
async function desktopResource() {
  const runtimeRoot = process.env.PLUGIN_ROOT ?? resolve3(import.meta.dirname, "..");
  const file = join11(runtimeRoot, "ui/model-picker.html");
  const path = existsSync(file) ? file : resolve3(
    import.meta.dirname,
    "../dist/avastha-codex/ui/model-picker.html"
  );
  return {
    contents: [
      {
        uri: DESKTOP_UI_URI,
        mimeType: DESKTOP_UI_MIME,
        text: await readFile12(path, "utf8"),
        _meta: {
          ui: {
            prefersBorder: true,
            csp: { connectDomains: [], resourceDomains: [] }
          },
          "openai/widgetDescription": "Avastha interactive model and reasoning comparison with live task estimates and explicit review before price approval.",
          "openai/widgetPrefersBorder": true
        }
      }
    ]
  };
}

// packages/codex-plugin/src/server.mjs
init_plan_state();
init_billing_mode();
init_session_digest();
init_repo_scan();
init_account_link();
init_core();
var object = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false
});
var string = { type: "string", minLength: 1 };
var id = object({ taskId: string }, ["taskId"]);
var tools = [
  {
    name: "connect_account",
    description: "Link the plugin to the user's Avastha account in their browser. Call action start only when the user wants to connect, then show the returned URL as a clickable link and the verification code. If it answers already_connected, there is nothing to approve: say so and follow its nextStep. After browser approval call action status to confirm. Never ask the user for their key or password.",
    inputSchema: object({ action: { enum: ["start", "status"] } }, ["action"]),
    annotations: { readOnlyHint: false, destructiveHint: false }
  },
  {
    name: "disconnect_account",
    description: "Log the plugin out of the user's Avastha account: deletes the API key this plugin linked (at Avastha and here) and forgets any pending link. Only when the user asks to log out, disconnect or switch accounts, after they confirm; pass confirm true. Afterwards they can connect again with connect_account. Never affects a key the user configured by hand.",
    inputSchema: object({ confirm: { type: "boolean", const: true } }, ["confirm"]),
    annotations: { readOnlyHint: false, destructiveHint: true }
  },
  {
    name: "billing_mode",
    description: "Read or switch how future Codex tasks are billed. codex uses the current Codex login (subscription allowance or the user's API billing); avastha uses Avastha-funded inference and charges the approved fixed price to Avastha credit. Avastha mode keeps execution local in a separate Codex process and never shares Avastha's provider key. Switching does not sign out, charge credit, start work, or change running tasks. Requote after switching. Call without mode to read the preference; with choose true to show the native selector.",
    inputSchema: object({
      mode: { enum: ["codex", "avastha"] },
      choose: { type: "boolean" }
    }),
    annotations: { readOnlyHint: false, destructiveHint: false }
  },
  {
    name: "show_model_comparison",
    description: "Display an existing quote menu as a registered interactive MCP Apps component with model radios, effort dropdowns, live prices and a review action. Desktop only; call immediately after quote_task with its quoteMenuId. This does not quote again, upload files, reserve credit or start work. Do not emit visualization markers or HTML links as a replacement. If the host cannot display the attached component, state that limitation and offer model_picker.",
    inputSchema: object({ quoteMenuId: string }, ["quoteMenuId"]),
    annotations: { readOnlyHint: true, idempotentHint: true },
    _meta: desktopUiMetadata
  },
  {
    name: "session_status",
    description: "Read the running plugin version, host workflow, and Codex account mode. Pass host desktop for a separate local runner without contacting a daemon; pass host cli for same-session execution checks. Quotes never require daemon attachment. The account field reports the login: an API key, or a ChatGPT plan and whether Avastha supports it. No model execution, session resume, credit reservation, or daemon startup.",
    inputSchema: object(
      { threadId: string, host: { enum: ["desktop", "cli"] } },
      ["threadId"]
    ),
    annotations: { readOnlyHint: true }
  },
  {
    name: "quote_task",
    description: "Compare the current OpenAI Codex models the login can use. Always pass host. Without speed, prices are at the user's current Codex speed setting; pass speed standard, fast or ultrafast only when the user asks for one. Speed changes require fresh quotes and approval. selectedModel and selectedReasoning preserve a prior comparison choice during requote without another selection form. Desktop: immediately call show_model_comparison with the returned quoteMenuId to attach the interactive model and reasoning component, for every login. A generated HTML file or visualization marker does not prove that the host rendered controls. CLI: returns a model-by-effort price grid and opens one combined model/effort form, without Lock approval. With Avastha billing, any cell marked Ready to Lock can be selected for protected local execution. With own API billing, show USD estimates only. With current Codex billing, ChatGPT logins get API-equivalent dollars and, on supported plans, each model's share of the plan's allowance (weekly, or 30 days on Free); they never Lock. No execution or credit reservation.",
    inputSchema: object(
      {
        workspace: string,
        prompt: {
          ...string,
          description: "The task to price, as the instruction that would start it: the user's own words when their message gives the task; when they only ask what a task would cost, that task as an instruction in their words, nothing added."
        },
        host: { enum: ["desktop", "cli"] },
        presentationDirectory: string,
        currentModel: string,
        currentReasoning: string,
        speed: { enum: ["standard", "fast", "ultrafast"] },
        selectedModel: string,
        selectedReasoning: string,
        threadId: string
      },
      ["workspace", "prompt"]
    ),
    annotations: { readOnlyHint: false, destructiveHint: false }
  },
  {
    name: "model_picker",
    description: "Choose a model and reasoning from an existing quote menu. intent select only compares and never asks for Lock; this works for ChatGPT logins too. intent lock presents exact terms in chat and verifies a later explicit user reply from the current thread; always pass threadId. Follow the returned nextStep: show the exact terms verbatim, ask the user to reply \u201Cgo ahead, lock\u201D, and end the turn. After a later explicit user reply, call again with the same selection and threadId; only selectionApproved true permits start_task. No financial confirmation form is used. Estimates and subscription allowance quotes never Lock. Desktop inline UI is comparison only and cannot approve execution.",
    inputSchema: object(
      {
        quoteMenuId: string,
        threadId: string,
        speed: { enum: ["standard", "fast", "ultrafast"] },
        host: { enum: ["desktop", "cli"] },
        model: string,
        reasoning: string,
        intent: { enum: ["select", "lock"] }
      },
      ["quoteMenuId", "host"]
    ),
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: {
      ui: { visibility: ["model", "app"] },
      "openai/widgetAccessible": true
    }
  },
  {
    name: "start_task",
    description: "After explicit price and workflow approval, start protected work. Desktop: pass host desktop and executionMode separate-runner to run a separate local Codex process with the selected model; no daemon or private opt-in needed. CLI: pass host cli and executionMode same-session to continue in the same conversation; finish the quoting turn after awaiting_handoff. CLI attachment failures never launch a separate runner. Always pass the current threadId.",
    inputSchema: object(
      {
        taskId: string,
        confirm: { type: "boolean", const: true },
        executionMode: { enum: ["same-session", "separate-runner"] },
        threadId: string,
        host: { enum: ["desktop", "cli"] }
      },
      ["taskId", "confirm", "threadId"]
    ),
    annotations: { readOnlyHint: false, destructiveHint: true }
  },
  {
    name: "task_status",
    description: "Read local task progress, final response, and backend protection/settlement status.",
    inputSchema: id,
    annotations: { readOnlyHint: true }
  },
  {
    name: "cancel_task",
    description: "Request that the active local Codex process stop. Credit release depends on backend verification.",
    inputSchema: id,
    annotations: { readOnlyHint: false, destructiveHint: true }
  },
  {
    name: "retry_completion",
    description: "Retry the saved completion report without rerunning the coding task.",
    inputSchema: id,
    annotations: { readOnlyHint: false, idempotentHint: true }
  },
  {
    name: "account_status",
    description: "Read Avastha billing, available credit, and ledger.",
    inputSchema: object({}),
    annotations: { readOnlyHint: true }
  },
  {
    name: "continue_after_switch",
    description: `Right after send_message_to_thread switched this chat's model for a task the user asked to run here: queue a "Continue" message so the next turn starts by itself, on the new model, when this turn ends. Pass the current threadId. If it answers queued, end this turn at once without doing the task; if unavailable, follow its nextStep.`,
    inputSchema: object({ threadId: string }, ["threadId"]),
    annotations: { readOnlyHint: false, destructiveHint: false }
  }
];
function assertApproved(task, args) {
  const approval = task.approval;
  if (!approval) throw new Error("LOCK_APPROVAL_REQUIRED");
  if (approval.threadId && approval.threadId !== args.threadId || approval.configurationId !== task.configurationId || approval.priceCents !== task.option?.priceCents || approval.speed !== (task.speed ?? "standard") || args.host !== void 0 && approval.host && approval.host !== args.host)
    throw new Error("LOCK_APPROVAL_MISMATCH");
  if (task.quote?.expiresAt && task.quote.expiresAt * 1e3 <= Date.now())
    throw new Error("QUOTE_EXPIRED");
}
async function callTool(config, name, args, { launchWorker = spawn5, accountDeps = {}, elicit, approvalDeps = {} } = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new Error("INVALID_ARGUMENTS");
  if (name === "disconnect_account") {
    if (args.confirm !== true) throw new Error("INVALID_ARGUMENTS");
    return disconnectAccount(config);
  }
  if (name === "continue_after_switch") return continueAfterSwitch(args);
  if (name === "connect_account") {
    if (args.action === "status") return finishAccountLink(config);
    if (args.action !== "start") throw new Error("INVALID_ARGUMENTS");
    const link = await beginAccountLink(config);
    if (link.state === "pending") watchAccountLink(config, link.expiresAt);
    return link;
  }
  if (!config.apiKey && config.backendUrl && config.data)
    config.apiKey = await linkedCredential(config);
  if (name === "billing_mode") {
    let mode = args.mode;
    if (args.choose === true && !mode) {
      if (!elicit)
        return { mode: await billingMode(config), state: "unsupported" };
      const answer2 = await elicit(
        "Choose billing for future quotes. No credit is reserved. Your Codex sign-in stays unchanged.",
        {
          type: "object",
          properties: {
            mode: {
              type: "string",
              title: "Billing",
              enum: ["codex", "avastha"],
              enumNames: [
                "Current Codex account \u2014 subscription or own API",
                "Avastha balance \u2014 fixed price, local execution"
              ]
            }
          },
          required: ["mode"]
        }
      );
      if (answer2.action !== "accept")
        return { mode: await billingMode(config), state: answer2.action };
      mode = answer2.content?.mode;
    }
    return mode ? setBillingMode(config, mode) : {
      mode: await billingMode(config),
      account: shownAccount(await accountSummary(config, accountDeps))
    };
  }
  if (name === "show_model_comparison")
    return readMenu(config, args.quoteMenuId);
  if (name === "session_status") {
    threadCwd(args.threadId, {
      ...accountDeps.codexHome ? { home: accountDeps.codexHome } : {}
    }).then((cwd) => cwd && startRepoScan(cwd)).catch(() => {
    });
    let account;
    try {
      account = shownAccount(await accountSummary(config, accountDeps));
    } catch {
      account = { mode: "unknown", error: "CODEX_ACCOUNT_UNAVAILABLE" };
    }
    const status = await sessionStatus(
      args.threadId,
      void 0,
      account.mode === "avastha" ? "desktop" : args.host
    );
    return {
      ...status,
      account,
      ...account.mode === "avastha" ? {
        host: executionHost(args.host),
        recommendedExecutionMode: "separate-runner",
        canExecuteSeparately: true,
        daemonRequired: false,
        help: "Avastha-funded execution uses a separate local Codex process with task-scoped inference access. No shared daemon is required. The fixed price is charged to Avastha credit."
      } : {}
    };
  }
  if (name === "quote_task")
    return quoteTask(config, args, { ...accountDeps, elicit });
  if (name === "model_picker") {
    if (!["desktop", "cli"].includes(args.host))
      throw new Error("INVALID_CODEX_HOST");
    return modelPicker(config, args, elicit, approvalDeps);
  }
  const api = client(config);
  if (name === "account_status")
    return {
      billing: await api.request("/api/v1/billing"),
      ledger: await api.request("/api/v1/ledger"),
      protections: await api.request("/api/v1/ide/protections")
    };
  if (!["start_task", "task_status", "cancel_task", "retry_completion"].includes(
    name
  ))
    throw new Error("UNKNOWN_TOOL");
  taskPath(config, args.taskId);
  if (name === "start_task") {
    const account = await accountSummary(config, { ...accountDeps, fresh: true });
    if (account.mode === "subscription" || account.mode === "unsupported")
      throw new Error("SUBSCRIPTION_INFORMATION_ONLY");
  }
  const task = await load2(config, args.taskId);
  if (name !== "start_task") await recoverAbandoned(config, task);
  if (api.url !== task.backendUrl) throw new Error("BACKEND_CHANGED");
  if (name === "start_task") {
    if (args.host !== void 0) executionHost(args.host);
    if (args.confirm !== true)
      throw new Error("EXPLICIT_LOCK_CONFIRMATION_REQUIRED");
    if (task.state !== "quoted") throw new Error("TASK_ALREADY_STARTED");
    selection(task.configurationId);
    assertApproved(task, args);
    const funded = task.billingMode === "avastha";
    if (await billingMode(config) === "avastha" !== funded)
      throw new Error("BILLING_CHANGED_REQUOTE_REQUIRED");
    const mode = funded ? "separate-runner" : args.executionMode ?? config.executionMode ?? "same-session";
    if (mode === "same-session")
      return startSameSession(config, task, args.threadId);
    if (mode !== "separate-runner") throw new Error("INVALID_EXECUTION_MODE");
    const desktopRunner = args.host === "desktop" && executionHost(args.host) === "desktop" && args.executionMode === "separate-runner";
    if (!funded && !desktopRunner && config.allowSeparateRunner !== true)
      throw new Error("SEPARATE_RUNNER_DISABLED");
    await writeFile10(taskPath(config, task.id) + ".start", "starting", {
      flag: "wx",
      mode: 384
    });
    task.state = "starting";
    task.executionMode = "separate-runner";
    task.ownerPid = process.pid;
    task.executionHost = args.host ?? (desktopRunner ? "desktop" : "cli");
    task.startedByPluginVersion = PLUGIN_VERSION;
    await save(config, task);
    const worker = join12(
      process.env.PLUGIN_ROOT ?? resolve4(import.meta.dirname, ".."),
      "scripts/worker.mjs"
    );
    const child = launchWorker(
      process.execPath,
      [worker, "--worker", task.id],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: {
          ...process.env,
          PLUGIN_DATA: config.data,
          AVASTHA_CODEX_DATA: config.data
        }
      }
    );
    try {
      await new Promise((resolve5, reject) => {
        child.once("spawn", resolve5);
        child.once("error", reject);
      });
    } catch {
      task.state = "failed";
      task.error = "WORKER_START_FAILED";
      await save(config, task);
      throw new Error("WORKER_START_FAILED");
    }
    child.unref();
    return {
      taskId: task.id,
      state: "starting",
      executionMode: task.executionMode,
      host: task.executionHost,
      model: selection(task.configurationId).model,
      nextStep: "The task is running in a separate Codex process with the chosen model; the work happens there, not in this chat. Tell the user it has started, then check task_status about once a minute and report progress until it finishes, ending with its final message."
    };
  }
  if (name === "cancel_task") {
    if (task.state === "quoted") {
      task.state = "cancelled";
      await save(config, task);
    } else if (!["reported", "failed", "cancelled"].includes(task.state))
      await writeFile10(join12(config.data, task.id + ".cancel"), "cancel", {
        mode: 384
      });
    return { taskId: task.id, state: task.state, cancellationRequested: true };
  }
  if (name === "retry_completion") return completion(config, task);
  let protection, backendError;
  if (task.protection) {
    try {
      protection = await api.request(
        `/api/v1/ide/protections/${task.protection.id}`
      );
    } catch {
      backendError = "BACKEND_STATUS_UNAVAILABLE";
    }
  }
  return {
    taskId: task.id,
    runtimePluginVersion: PLUGIN_VERSION,
    startedByPluginVersion: task.startedByPluginVersion,
    executionMode: task.executionMode ?? "separate-runner",
    host: task.executionHost,
    threadId: task.sessionThreadId,
    protectedTurnId: task.protectedTurnId,
    speed: task.speed ?? "standard",
    state: task.state === "lock_unresolved" && !task.protection && definiteLockRejection(task.error) ? "lock_rejected" : task.state,
    error: task.error,
    // What to tell the user about a task that failed in the runner.
    ...errorHelp(config)[task.error] ? { help: errorHelp(config)[task.error] } : {},
    reportError: task.reportError,
    exitCode: task.exitCode,
    runnerError: task.runnerError,
    lastMessage: task.lastMessage,
    usage: task.completion?.telemetry,
    protection,
    backendError
  };
}
var offeredTools = () => tools;
var SIGNUP_URL = "https://avastha.dev/beta";
var APP_URL = "https://beta.avastha.dev";
function errorHelp(config = {}) {
  const signup = config.signupUrl ?? SIGNUP_URL;
  const connect = `Offer to link the user's Avastha account with connect_account. Users without beta access can request it at ${signup}.`;
  return {
    INVALID_TASK_ID: "This task ID is invalid. Use the task ID returned by Avastha for the selected quote.",
    INSUFFICIENT_AVASTHA_CREDIT: "Your available Avastha balance is below the fixed price. Add credit or choose a lower-priced option, then get a fresh quote. No credit was reserved.",
    INSUFFICIENT_SIMULATED_CREDIT: "Your available Avastha test balance is below the fixed price. Add test credit or choose a lower-priced option.",
    INSUFFICIENT_ACCOUNT_CREDIT: "Your available account credit is below the fixed price. Check your balance and add credit before requesting a new quote.",
    LOCK_NOT_CONFIRMED: "Avastha could not confirm the reservation. No work started. Check task status before retrying to avoid a duplicate reservation.",
    COMPLETION_REPORT_FAILED: "The local run stopped, but Avastha could not record completion. Retry completion for this task before starting it again.",
    QUOTE_EXPIRED: "This fixed-price offer has expired. Request a fresh quote and approve its price before starting.",
    QUOTE_NOT_READY_OR_EXPIRED: "This fixed-price offer is no longer available. Request a fresh quote before trying again.",
    BILLING_CHANGED_REQUOTE_REQUIRED: "Your billing mode changed after the quote. Request a fresh quote using the current billing mode.",
    CODEX_BACKEND_NOT_READY: "The backend does not currently support this model and effort for protected execution. Choose another offer or try again later.",
    AVASTHA_INFERENCE_NOT_CONFIGURED: "Avastha-funded inference is unavailable for this model and effort. Choose another offer or try again later.",
    CODEX_INFERENCE_TASK_LIMIT: "This run reached its Avastha inference limit. Check the task's settlement before retrying with a fresh quote or a smaller task.",
    CODEX_INFERENCE_PROVIDER_UNAVAILABLE: "The inference provider rejected or could not serve this run. Check the task's settlement before retrying.",
    LOCAL_CODEX_RUN_FAILED: "The local Codex process failed. Check the task's settlement before retrying.",
    AVASTHA_SERVICE_UNREACHABLE: "The Avastha backend could not be reached. If you had already approved a Lock, check task status before trying again.",
    AVASTHA_BILLING_REQUIRED: "Lock requires Avastha billing. Your own Codex API billing can still show USD estimates.",
    AVASTHA_API_KEY_REQUIRED: `Connect an Avastha account to continue. ${connect}`,
    SUBSCRIPTION_INFORMATION_ONLY: "With a ChatGPT login on Codex billing, Avastha gives estimates only: the work would use the user's plan, which Avastha cannot fix a price for. To Lock a price, the user can switch to Avastha billing (billing_mode with mode avastha: Avastha pays for inference and charges the fixed price to their Avastha balance, whatever the Codex login), or sign in to Codex with an API key. Requote after switching.",
    CODEX_SESSION_TASK_ACTIVE: "Another Avastha task is still running in this conversation. Wait for it to finish (task_status) or stop it with cancel_task, then quote again.",
    RUNNER_EXITED: "The process running this task stopped before it finished, so the task was marked failed. Nothing more will run for it; quote again to retry.",
    LOCK_APPROVAL_REQUIRED: "This quote has not been approved. Call model_picker with intent lock so the user can approve the exact model and price in chat. End the turn and wait for a later explicit user reply, then call model_picker again with threadId. Only selectionApproved true permits start_task.",
    LOCK_APPROVAL_MISMATCH: "The quote changed after the user approved it, or a different quote was started. Show the current price and ask for approval again through model_picker with intent lock.",
    AVASTHA_API_KEY_INVALID: `Avastha did not accept the configured credential. ${connect} If a manually configured key overrides the connection, remove or replace it privately.`,
    AVASTHA_ACCOUNT_REQUIRED: `Your free estimates are used up. Connect an Avastha account to keep getting estimates. ${connect}`,
    AVASTHA_LINK_UNAVAILABLE: "Avastha couldn't be reached to check or change the account connection. Nothing was changed; try again shortly.",
    // Someone with a key only needs to wait.
    AVASTHA_ESTIMATES_RATE_LIMITED: config.apiKey ? "Tell the user: Avastha's estimates are busy right now. Please try again shortly." : `Tell the user: Avastha's free estimates are busy right now. Please try again later, or get a free Avastha account to keep getting estimates: request access at ${signup}.`
  };
}
async function dispatch(config, message, options = {}) {
  const { method, id: id2 } = message;
  if (id2 === void 0) return;
  let result;
  if (method === "initialize")
    result = {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "avastha-local", version: PLUGIN_VERSION }
    };
  else if (method === "ping") result = {};
  else if (method === "tools/list") result = { tools: offeredTools(config) };
  else if (method === "resources/list")
    result = {
      resources: [
        {
          uri: DESKTOP_UI_URI,
          name: "avastha-model-comparison",
          title: "Avastha model comparison",
          mimeType: "text/html;profile=mcp-app"
        }
      ]
    };
  else if (method === "resources/templates/list")
    result = { resourceTemplates: [] };
  else if (method === "resources/read") {
    if (message.params?.uri !== DESKTOP_UI_URI)
      return {
        jsonrpc: "2.0",
        id: id2,
        error: { code: -32602, message: "Unknown resource" }
      };
    result = await desktopResource();
  } else if (method === "tools/call") {
    try {
      const value = await callTool(
        config,
        message.params?.name,
        message.params?.arguments ?? {},
        options
      );
      result = message.params?.name === "show_model_comparison" ? {
        content: [
          {
            type: "text",
            text: "Avastha sent the comparison card to Codex. If Codex does not render it, show the full saved comparison and offer model_picker. The estimate is still available."
          }
        ],
        structuredContent: value,
        _meta: desktopUiMetadata
      } : message.params?.name === "quote_task" ? quoteToolResult(value) : { content: [{ type: "text", text: JSON.stringify(value) }] };
    } catch (error) {
      const code = /^[A-Z0-9_]{3,100}$/.test(error.message) ? error.message : "AVASTHA_TOOL_FAILED";
      const help = errorHelp(config)[code];
      const text = help ? `${code}: ${help}` : `${code}: Avastha could not complete this request. If a Lock was already approved, check task status before retrying.`;
      result = { isError: true, content: [{ type: "text", text }] };
    }
  } else
    return {
      jsonrpc: "2.0",
      id: id2,
      error: { code: -32601, message: "Method not found" }
    };
  return { jsonrpc: "2.0", id: id2, result };
}
function serve({
  config,
  input = process.stdin,
  output = process.stdout,
  options = {}
}) {
  const write = (message) => output.write(JSON.stringify(message) + "\n");
  const elicitor = createElicitor(write);
  const lines = createInterface2({ input });
  lines.on("close", () => {
    void stopSessionObservers();
  });
  let queue = Promise.resolve();
  lines.on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
    }
    if (message?.jsonrpc === "2.0" && message.method === void 0 && ("result" in message || "error" in message)) {
      elicitor.handleResponse(message);
      return;
    }
    if (message?.method === "initialize")
      elicitor.setClientCapabilities(message.params?.capabilities);
    queue = queue.then(async () => {
      let response;
      try {
        if (Buffer.byteLength(line) > 1024 * 1024)
          throw new Error("REQUEST_TOO_LARGE");
        if (!message || typeof message !== "object" || message.jsonrpc !== "2.0" || typeof message.method !== "string")
          throw new Error("INVALID_REQUEST");
        response = await dispatch(config, message, {
          ...options,
          elicit: elicitor.elicit
        });
      } catch {
        response = {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Invalid JSON-RPC request" }
        };
      }
      if (response) write(response);
    });
  });
  return lines;
}
if (process.argv[2] === "--serve" || process.argv[1]?.endsWith("server.mjs")) {
  const config = await settings();
  void refreshInBackground(config);
  serve({ config });
}
export {
  APP_URL,
  SIGNUP_URL,
  assertApproved,
  callTool,
  dispatch,
  errorHelp,
  offeredTools,
  serve,
  tools
};
