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
  if (process.platform !== "linux" || !process.env.WSL_DISTRO_NAME || process.env.TRAE_CDP_KEYPRESS_WINDOWS_NODE === "1") {
    return;
  }
  const windowsNode = "D:\\Program Files\\nodejs\\node.exe";
  const runtimeDir = path.resolve("out/trae_marking/runtime");
  fs.mkdirSync(runtimeDir, { recursive: true });
  const outPath = wslToWindowsPath(path.join(runtimeDir, `trae_cdp_keypress_${Date.now()}.stdout.txt`));
  const errPath = wslToWindowsPath(path.join(runtimeDir, `trae_cdp_keypress_${Date.now()}.stderr.txt`));
  const args = process.argv.slice(2).map(quotePowerShell).join(", ");
  const command = [
    "Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue",
    "$env:TRAE_CDP_KEYPRESS_WINDOWS_NODE = '1'",
    `$p = Start-Process -FilePath ${quotePowerShell(windowsNode)} -ArgumentList @(${quotePowerShell(wslToWindowsPath(__filename))}${args ? ", " + args : ""}) -Wait -PassThru -RedirectStandardOutput ${quotePowerShell(outPath)} -RedirectStandardError ${quotePowerShell(errPath)}`,
    `if (Test-Path -LiteralPath ${quotePowerShell(outPath)}) { [Console]::Out.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(outPath)})) }`,
    `if (Test-Path -LiteralPath ${quotePowerShell(errPath)}) { [Console]::Error.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(errPath)})) }`,
    "exit $p.ExitCode"
  ].join("; ");
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], { stdio: "inherit" });
  process.exit(0);
}

maybeRelaunchUnderWindowsNode();

function parseArgs(argv) {
  const args = { host: "127.0.0.1", port: 9333, key: "Enter", ctrl: false, timeoutMs: 5000, wheelDeltaY: null, click: false, x: 640, y: 420 };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" || arg === "--debug-port") args.port = Number(argv[++i] || args.port);
    else if (arg === "--host") args.host = argv[++i] || args.host;
    else if (arg === "--key") args.key = argv[++i] || args.key;
    else if (arg === "--ctrl") args.ctrl = true;
    else if (arg === "--ctrl-enter") {
      args.ctrl = true;
      args.key = "Enter";
    } else if (arg === "--timeout-ms") args.timeoutMs = Number(argv[++i] || args.timeoutMs);
    else if (arg === "--wheel-up") args.wheelDeltaY = -Math.abs(Number(argv[++i] || 800));
    else if (arg === "--wheel-down") args.wheelDeltaY = Math.abs(Number(argv[++i] || 800));
    else if (arg === "--click") args.click = true;
    else if (arg === "--x") args.x = Number(argv[++i] || args.x);
    else if (arg === "--y") args.y = Number(argv[++i] || args.y);
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node tools/traeclaw/trae_cdp_keypress.js --ctrl-enter | --wheel-up 800 --x 640 --y 420 | --click --x 824 --y 656");
      process.exit(0);
    }
  }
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
        reject(new Error(`${method} timed out`));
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

function keyParams(type, args) {
  const key = args.key;
  const isEnter = key.toLowerCase() === "enter";
  return {
    type,
    modifiers: args.ctrl ? 2 : 0,
    windowsVirtualKeyCode: isEnter ? 13 : key.toUpperCase().charCodeAt(0),
    nativeVirtualKeyCode: isEnter ? 13 : key.toUpperCase().charCodeAt(0),
    code: isEnter ? "Enter" : `Key${key.toUpperCase()}`,
    key: isEnter ? "Enter" : key,
  };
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
    await session.send("Runtime.enable").catch(() => {});
    await session.send("Page.bringToFront").catch(() => {});
    if (args.click) {
      await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: args.x, y: args.y, button: "left", buttons: 0 });
      await session.send("Input.dispatchMouseEvent", { type: "mousePressed", x: args.x, y: args.y, button: "left", buttons: 1, clickCount: 1 });
      await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: args.x, y: args.y, button: "left", buttons: 0, clickCount: 1 });
      console.log(JSON.stringify({ ok: true, title: target.title, click: true, x: args.x, y: args.y }, null, 2));
    } else if (args.wheelDeltaY !== null) {
      await session.send("Input.dispatchMouseEvent", {
        type: "mouseWheel",
        x: args.x,
        y: args.y,
        deltaX: 0,
        deltaY: args.wheelDeltaY,
        modifiers: 0,
      });
      console.log(JSON.stringify({ ok: true, title: target.title, wheelDeltaY: args.wheelDeltaY, x: args.x, y: args.y }, null, 2));
    } else {
      await session.send("Input.dispatchKeyEvent", keyParams("rawKeyDown", args));
      await session.send("Input.dispatchKeyEvent", keyParams("keyUp", args));
      console.log(JSON.stringify({ ok: true, title: target.title, key: args.key, ctrl: args.ctrl }, null, 2));
    }
  } finally {
    session.close();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: error && error.message ? error.message : String(error) }, null, 2));
  process.exit(2);
});
