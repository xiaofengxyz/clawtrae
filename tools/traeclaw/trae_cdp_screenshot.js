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
  if (process.platform !== "linux" || !process.env.WSL_DISTRO_NAME || process.env.TRAE_CDP_SCREENSHOT_WINDOWS_NODE === "1") {
    return;
  }
  const windowsNode = "D:\\Program Files\\nodejs\\node.exe";
  const rawArgs = process.argv.slice(2);
  const forwardedArgs = rawArgs
    .map((arg, index) => (rawArgs[index - 1] === "--out" ? wslToWindowsPath(path.resolve(arg)) : arg))
    .map(quotePowerShell);
  const runtimeDir = path.resolve("out/trae_marking/runtime");
  fs.mkdirSync(runtimeDir, { recursive: true });
  const outPath = wslToWindowsPath(path.join(runtimeDir, `trae_cdp_screenshot_${Date.now()}.stdout.txt`));
  const errPath = wslToWindowsPath(path.join(runtimeDir, `trae_cdp_screenshot_${Date.now()}.stderr.txt`));
  const argumentList = [quotePowerShell(wslToWindowsPath(__filename)), ...forwardedArgs].join(", ");
  const command = [
    "Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue",
    "$env:TRAE_CDP_SCREENSHOT_WINDOWS_NODE = '1'",
    `$p = Start-Process -FilePath ${quotePowerShell(windowsNode)} -ArgumentList @(${argumentList}) -Wait -PassThru -RedirectStandardOutput ${quotePowerShell(outPath)} -RedirectStandardError ${quotePowerShell(errPath)}`,
    `if (Test-Path -LiteralPath ${quotePowerShell(outPath)}) { [Console]::Out.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(outPath)})) }`,
    `if (Test-Path -LiteralPath ${quotePowerShell(errPath)}) { [Console]::Error.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(errPath)})) }`,
    "exit $p.ExitCode",
  ].join("; ");
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], { stdio: "inherit" });
  process.exit(0);
}

maybeRelaunchUnderWindowsNode();

function parseArgs(argv) {
  const args = { host: "127.0.0.1", port: 9333, out: "", timeoutMs: 8000 };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--host") args.host = argv[++i] || args.host;
    else if (arg === "--port" || arg === "--debug-port") args.port = Number(argv[++i] || args.port);
    else if (arg === "--out") args.out = argv[++i] || args.out;
    else if (arg === "--timeout-ms") args.timeoutMs = Number(argv[++i] || args.timeoutMs);
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node tools/traeclaw/trae_cdp_screenshot.js --out path/to/screenshot.png");
      process.exit(0);
    }
  }
  if (!args.out) throw new Error("--out is required");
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
  if (title.includes("trae")) score += 8;
  if (url.includes("trae")) score += 4;
  if (title.includes("devtools") || url.startsWith("devtools://")) score -= 50;
  return score;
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
      message.error ? pending.reject(new Error(JSON.stringify(message.error))) : pending.resolve(message.result);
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
      this.pending.set(id, { resolve, reject, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.socket.close();
    } catch {}
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const targets = await fetchJson(`http://${args.host}:${args.port}/json/list`, args.timeoutMs);
  const target = targets
    .map((entry) => ({ entry, score: targetScore(entry) }))
    .sort((a, b) => b.score - a.score)[0]?.entry;
  if (!target || !target.webSocketDebuggerUrl) throw new Error("No Trae CDP page target found");

  const session = new CdpSession(target.webSocketDebuggerUrl, args.timeoutMs);
  try {
    await session.send("Page.bringToFront").catch(() => {});
    await session.send("Page.enable").catch(() => {});
    const shot = await session.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(args.out), { recursive: true });
    fs.writeFileSync(args.out, shot.data, "base64");
    console.log(JSON.stringify({ ok: true, title: target.title, out: args.out }, null, 2));
  } finally {
    session.close();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error && error.message ? error.message : String(error) }, null, 2));
  process.exit(1);
});
