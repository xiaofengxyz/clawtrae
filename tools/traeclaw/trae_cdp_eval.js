#!/usr/bin/env node
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function quotePowerShell(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function wslToWindowsPath(value) {
  return execFileSync("wslpath", ["-w", value], { encoding: "utf8" }).trim();
}

function maybeRelaunchUnderWindowsNode() {
  if (process.platform !== "linux" || !process.env.WSL_DISTRO_NAME || process.env.TRAE_CDP_EVAL_WINDOWS_NODE === "1") {
    return;
  }
  const windowsNode = "D:\\Program Files\\nodejs\\node.exe";
  const windowsScript = wslToWindowsPath(__filename);
  const rawArgs = process.argv.slice(2);
  const forwardedArgs = rawArgs.map((arg, index) => {
    if (rawArgs[index - 1] === "--expr-file") return quotePowerShell(wslToWindowsPath(path.resolve(arg)));
    return quotePowerShell(arg);
  }).join(", ");
  const runtimeDir = path.resolve("out/trae_marking/runtime");
  fs.mkdirSync(runtimeDir, { recursive: true });
  const outPath = wslToWindowsPath(path.join(runtimeDir, `cdp_eval_windows_${Date.now()}.stdout.txt`));
  const errPath = wslToWindowsPath(path.join(runtimeDir, `cdp_eval_windows_${Date.now()}.stderr.txt`));
  const command = [
    "Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue",
    "$env:TRAE_CDP_EVAL_WINDOWS_NODE = '1'",
    `$p = Start-Process -FilePath ${quotePowerShell(windowsNode)} -ArgumentList @(${quotePowerShell(windowsScript)}${forwardedArgs ? `, ${forwardedArgs}` : ""}) -Wait -PassThru -RedirectStandardOutput ${quotePowerShell(outPath)} -RedirectStandardError ${quotePowerShell(errPath)}`,
    `if (Test-Path -LiteralPath ${quotePowerShell(outPath)}) { [Console]::Out.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(outPath)})) }`,
    `if (Test-Path -LiteralPath ${quotePowerShell(errPath)}) { [Console]::Error.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(errPath)})) }`,
    "exit $p.ExitCode"
  ].join("; ");
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], { stdio: "inherit" });
  process.exit(0);
}

maybeRelaunchUnderWindowsNode();

function parseArgs(argv) {
  const args = { host: "127.0.0.1", port: 9333, timeoutMs: 8000, expr: "", exprFile: "" };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--host") args.host = argv[++i] || args.host;
    else if (arg === "--debug-port" || arg === "--port") args.port = Number(argv[++i] || args.port);
    else if (arg === "--timeout-ms") args.timeoutMs = Number(argv[++i] || args.timeoutMs);
    else if (arg === "--expr") args.expr = argv[++i] || "";
    else if (arg === "--expr-file") args.exprFile = argv[++i] || "";
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node tools/traeclaw/trae_cdp_eval.js --expr '<js expression>' | --expr-file file.js");
      process.exit(0);
    }
  }
  if (args.exprFile) args.expr = fs.readFileSync(args.exprFile, "utf8");
  if (!args.expr) throw new Error("Missing --expr or --expr-file");
  return args;
}

async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function targetScore(target) {
  if (!target || target.type !== "page") return Number.NEGATIVE_INFINITY;
  const title = String(target.title || "").toLowerCase();
  const url = String(target.url || "").toLowerCase();
  let score = 0;
  if (title) score += 5;
  if (url && url !== "about:blank") score += 2;
  if (title.includes("trae")) score += 6;
  if (url.includes("trae")) score += 4;
  if (title.includes("devtools") || url.startsWith("devtools://")) score -= 50;
  return score;
}

async function discoverTarget(args) {
  const targets = await fetchJson(`http://${args.host}:${args.port}/json/list`, args.timeoutMs);
  const ranked = targets
    .map((target) => ({ target, score: targetScore(target) }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => b.score - a.score);
  if (!ranked.length) throw new Error("No inspectable Trae page target found");
  return ranked[0].target;
}

class CdpSession {
  constructor(webSocketDebuggerUrl, timeoutMs) {
    this.timeoutMs = timeoutMs;
    this.nextId = 1;
    this.pending = new Map();
    this.socket = new WebSocket(webSocketDebuggerUrl);
    this.opened = new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", () => reject(new Error("Failed to open CDP websocket")), { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timeout);
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(`${pending.method} failed: ${JSON.stringify(message.error)}`));
      else pending.resolve(message.result);
    });
  }

  async send(method, params = {}) {
    await this.opened;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
      this.pending.set(id, { method, resolve, reject, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket.close();
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const target = await discoverTarget(args);
  const session = new CdpSession(target.webSocketDebuggerUrl, args.timeoutMs);
  try {
    await session.send("Runtime.enable");
    await session.send("Page.enable").catch(() => {});
    await session.send("Page.bringToFront").catch(() => {});
    const result = await session.send("Runtime.evaluate", {
      expression: args.expr,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      throw new Error(`Runtime.evaluate failed: ${JSON.stringify(result.exceptionDetails)}`);
    }
    console.log(JSON.stringify(result.result ? result.result.value : null, null, 2));
  } finally {
    session.close();
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(2);
});
