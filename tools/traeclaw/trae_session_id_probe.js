#!/usr/bin/env node
"use strict";

/*
 * Best-effort Trae Session ID helper.
 *
 * The official marking flow copies a Trae Session ID by double-clicking the
 * Trae avatar on the matching Agent message. This script uses Trae's CDP port
 * to double-click the latest likely assistant avatar, then reads the Windows
 * clipboard. It never fabricates IDs; failure is reported as JSON so the
 * operator/Hermes can mark the row for manual copy and continue.
 */

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SESSION_ID_REGEX = /(\.\d{10,}:[^\r\n]*?:Trae\s*(?:CN|IDE)\.T\(\d{4}\/\d{1,2}\/\d{1,2}\s+\d{1,2}:\d{2}:\d{2}\))/g;

function quoteCmd(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

function quotePowerShell(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function wslToWindowsPath(value) {
  return execFileSync("wslpath", ["-w", value], { encoding: "utf8" }).trim();
}

function maybeRelaunchUnderWindowsNode() {
  if (process.platform !== "linux" || !process.env.WSL_DISTRO_NAME || process.env.TRAE_SESSION_ID_PROBE_WINDOWS_NODE === "1") {
    return;
  }
  const windowsNode = "D:\\Program Files\\nodejs\\node.exe";
  try {
    const windowsScript = wslToWindowsPath(__filename);
    const rawArgs = process.argv.slice(2);
    const forwardedArgs = rawArgs
      .map((arg, index) => (rawArgs[index - 1] === "--dump-diagnostics" ? wslToWindowsPath(path.resolve(arg)) : arg))
      .map(quotePowerShell);
    const runtimeDir = path.resolve("out/trae_marking/runtime");
    fs.mkdirSync(runtimeDir, { recursive: true });
    const outPath = wslToWindowsPath(path.join(runtimeDir, `session_probe_windows_${Date.now()}.stdout.txt`));
    const errPath = wslToWindowsPath(path.join(runtimeDir, `session_probe_windows_${Date.now()}.stderr.txt`));
    const argumentList = [quotePowerShell(windowsScript), ...forwardedArgs].join(", ");
    const command = [
      "Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue",
      "$env:TRAE_SESSION_ID_PROBE_WINDOWS_NODE = '1'",
      `$p = Start-Process -FilePath ${quotePowerShell(windowsNode)} -ArgumentList @(${argumentList}) -Wait -PassThru -RedirectStandardOutput ${quotePowerShell(outPath)} -RedirectStandardError ${quotePowerShell(errPath)}`,
      `if (Test-Path -LiteralPath ${quotePowerShell(outPath)}) { [Console]::Out.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(outPath)})) }`,
      `if (Test-Path -LiteralPath ${quotePowerShell(errPath)}) { [Console]::Error.Write((Get-Content -Raw -LiteralPath ${quotePowerShell(errPath)})) }`,
      "exit $p.ExitCode"
    ].join("; ");
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], { stdio: "inherit" });
    process.exit(0);
  } catch (error) {
    process.exit(typeof error.status === "number" ? error.status : 2);
  }
}

maybeRelaunchUnderWindowsNode();

function parseArgs(argv) {
  const args = {
    host: "127.0.0.1",
    port: 9333,
    copyLast: false,
    readClipboard: false,
    diagnose: false,
    dumpDiagnostics: "",
    candidateOffset: 0,
    clickPoint: null,
    timeoutMs: 5000,
    idleTimeoutMs: 900000,
    idlePollMs: 3000,
    waitIdle: true,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--host") {
      args.host = argv[++i] || args.host;
    } else if (arg === "--debug-port" || arg === "--port") {
      args.port = Number(argv[++i] || args.port);
    } else if (arg === "--copy-last") {
      args.copyLast = true;
    } else if (arg === "--read-clipboard") {
      args.readClipboard = true;
    } else if (arg === "--diagnose") {
      args.diagnose = true;
    } else if (arg === "--dump-diagnostics") {
      args.dumpDiagnostics = argv[++i] || "";
    } else if (arg === "--candidate-offset") {
      args.candidateOffset = Number(argv[++i] || 0);
    } else if (arg === "--click-point") {
      const raw = argv[++i] || "";
      const match = raw.match(/^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/);
      if (!match) {
        throw new Error("--click-point expects X,Y viewport coordinates");
      }
      args.clickPoint = { x: Number(match[1]), y: Number(match[2]) };
    } else if (arg === "--timeout-ms") {
      args.timeoutMs = Number(argv[++i] || args.timeoutMs);
    } else if (arg === "--idle-timeout-ms") {
      args.idleTimeoutMs = Number(argv[++i] || args.idleTimeoutMs);
    } else if (arg === "--idle-poll-ms") {
      args.idlePollMs = Number(argv[++i] || args.idlePollMs);
    } else if (arg === "--no-wait-idle") {
      args.waitIdle = false;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
  }
  if (!args.copyLast && !args.readClipboard && !args.diagnose) {
    args.copyLast = true;
    args.readClipboard = true;
  }
  return args;
}

function printHelp() {
  console.log(`Usage: node tools/traeclaw/trae_session_id_probe.js [--copy-last] [--read-clipboard] [--diagnose]

Options:
  --debug-port 9333   Trae remote debugging port.
  --copy-last         Double-click the latest likely Agent/assistant avatar.
  --read-clipboard    Read system clipboard and parse a real Trae Session ID.
  --diagnose          Print CDP target and avatar candidate diagnostics.
  --dump-diagnostics  Write JSON diagnostics next to a PNG screenshot.
  --candidate-offset  Pick an older avatar candidate: 0 means latest, 1 previous.
  --click-point X,Y    Double-click an explicit viewport point from a screenshot.
  --idle-timeout-ms N  When copying, wait up to N ms for Trae to stop showing active work.
  --no-wait-idle      Copy immediately even if Trae still appears busy.
`);
}

async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function targetScore(target) {
  if (!target || target.type !== "page") {
    return Number.NEGATIVE_INFINITY;
  }
  const title = String(target.title || "").toLowerCase();
  const url = String(target.url || "").toLowerCase();
  let score = 0;
  if (title) score += 5;
  if (url && url !== "about:blank") score += 2;
  if (title.includes("trae")) score += 6;
  if (url.includes("trae")) score += 4;
  if (title.includes("devtools")) score -= 50;
  if (url.startsWith("devtools://")) score -= 50;
  return score;
}

async function discoverTarget(args) {
  const base = `http://${args.host}:${args.port}`;
  const [version, targets] = await Promise.all([
    fetchJson(`${base}/json/version`, args.timeoutMs),
    fetchJson(`${base}/json/list`, args.timeoutMs),
  ]);
  const ranked = targets
    .map((target) => ({ target, score: targetScore(target) }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => b.score - a.score);
  if (!ranked.length) {
    throw new Error(`No inspectable Trae page target found on ${base}`);
  }
  return { version, target: ranked[0].target, inspectedTargetCount: targets.length };
}

class CdpSession {
  constructor(webSocketDebuggerUrl, timeoutMs) {
    this.webSocketDebuggerUrl = webSocketDebuggerUrl;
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
      if (!message || typeof message.id !== "number") return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timeout);
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(new Error(`${pending.method} failed: ${JSON.stringify(message.error)}`));
      } else {
        pending.resolve(message.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.opened;
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
      this.pending.set(id, { method, resolve, reject, timeout });
      this.socket.send(payload);
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      throw new Error(`Runtime.evaluate failed: ${JSON.stringify(result.exceptionDetails)}`);
    }
    return result.result ? result.result.value : undefined;
  }

  async close() {
    try {
      this.socket.close();
    } catch {
      // Ignore close races.
    }
  }
}

const CANDIDATE_EXPRESSION = `(() => {
  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const style = window.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 8 && rect.height >= 8 && rect.bottom >= 0 && rect.right >= 0 && rect.top <= window.innerHeight && rect.left <= window.innerWidth;
  }
  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function textOf(el) {
    return [el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("alt"), el.className, el.id, el.textContent]
      .map((value) => typeof value === "string" ? value : "")
      .join(" ")
      .replace(/\\s+/g, " ")
      .trim();
  }
  function isExcludedUi(el) {
    if (!el || !el.closest) return false;
    if (el.closest(".monaco-editor,.part.statusbar,.statusbar,.tabs-container,.quick-input-widget,textarea,[contenteditable='true']")) return true;
    if (el.closest("[class*='file-card'],[class*='review-area'],[class*='status-icon'],[class*='composer'],[class*='chat-input'],[class*='input-box'],[class*='inputBox']")) return true;
    const meta = textOf(el).toLowerCase();
    return /file-card|review-area|status-icon|codicon-icube-edit|plan-reasoning-content__title_icon/.test(meta);
  }
  function descriptor(el, score, content) {
    const rect = rectOf(el);
    return {
      score,
      tag: el.tagName ? el.tagName.toLowerCase() : "",
      className: typeof el.className === "string" ? el.className.slice(0, 160) : "",
      text: textOf(el).slice(0, 160),
      rect,
      contentText: content ? (content.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 160) : ""
    };
  }
  const contentSelectors = [
    ".assistant-chat-turn-content",
    ".agent-plan-items.assistant-chat-turn-element",
    "[data-message-author-role='assistant']",
    "[data-role='assistant']",
    "[data-author='assistant']",
    "[data-testid*='assistant']",
    ".assistant"
  ];
  const contents = Array.from(new Set(contentSelectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)))))
    .filter((el) => isVisible(el) && (el.textContent || "").trim().length > 0);
  const allVisible = Array.from(document.querySelectorAll("img,svg,button,[role='button'],[class*='avatar'],[class*='Avatar'],[class*='icon'],[class*='Icon'],[aria-label],[title]"))
    .filter((el) => isVisible(el) && !isExcludedUi(el));
  const composerTops = Array.from(document.querySelectorAll("textarea,[contenteditable='true'],[class*='composer'],[class*='chat-input'],[class*='input-box'],[class*='inputBox']"))
    .filter(isVisible);
  const composerTop = composerTops.length ? Math.min(...composerTops.map((el) => rectOf(el).top)) : Number.POSITIVE_INFINITY;
  const candidates = [];
  const labels = Array.from(document.querySelectorAll("div,span,p"))
    .filter((el) => isVisible(el) && !isExcludedUi(el))
    .filter((el) => {
      const r = rectOf(el);
      const text = (el.textContent || "").replace(/\\s+/g, " ").trim();
      return r.top < composerTop - 8 && r.width <= 260 && r.height <= 80 && /^SOLO Coder(?:\\s*思考过程)?$/.test(text);
    });
  for (const label of labels) {
    const labelRect = rectOf(label);
    for (const el of allVisible) {
      const r = rectOf(el);
      if (r.width > 72 || r.height > 72 || r.width < 8 || r.height < 8) continue;
      if (r.right > labelRect.left + 16 || r.left < labelRect.left - 96) continue;
      if (Math.abs(r.y - labelRect.y) > 32) continue;
      const distance = Math.abs(r.x - labelRect.left) + Math.abs(r.y - labelRect.y);
      candidates.push(descriptor(el, 120 - distance / 4, label));
    }
  }
  for (const content of contents) {
    const contentRect = rectOf(content);
    const turn = content.closest("[class*='chat-turn'],[class*='message'],[data-message-id],[data-testid*='message'],[class*='conversation'],[class*='assistant']") || content.parentElement || content;
    for (const el of allVisible) {
      const r = rectOf(el);
      if (r.width > 96 || r.height > 96) continue;
      if (r.top >= composerTop - 8) continue;
      const meta = textOf(el).toLowerCase();
      let score = 0;
      if (turn && (turn === el || turn.contains(el))) score += 8;
      if (r.x <= contentRect.left + 96 && r.y >= contentRect.top - 48 && r.y <= contentRect.bottom + 48) score += 8;
      if (/avatar|trae|assistant|agent|bot|icon|logo|icube/.test(meta)) score += 8;
      if (/img|svg|button/.test((el.tagName || "").toLowerCase())) score += 3;
      if (r.width >= 16 && r.height >= 16 && r.width <= 64 && r.height <= 64) score += 3;
      if (score >= 10) candidates.push(descriptor(el, score, content));
    }
  }
  if (!candidates.length) {
    for (const el of allVisible) {
      const r = rectOf(el);
      const meta = textOf(el).toLowerCase();
      let score = 0;
      if (r.top >= composerTop - 8) continue;
      if (/avatar|trae|assistant|agent|bot|icube/.test(meta)) score += 10;
      if (r.width >= 16 && r.height >= 16 && r.width <= 72 && r.height <= 72) score += 4;
      if (score >= 10) candidates.push(descriptor(el, score, null));
    }
  }
  candidates.sort((a, b) => (a.score - b.score) || (a.rect.y - b.rect.y));
  return {
    title: document.title,
    url: window.location.href,
    contentCount: contents.length,
    composerTop,
    labelCount: labels.length,
    candidateCount: candidates.length,
    candidates: candidates.slice(-20)
  };
})()`;

const SESSION_SCAN_EXPRESSION = `(() => {
  const sessionRegex = /(\\.\\d{10,}:[^\\r\\n"'<>]{10,900}?:Trae\\s*(?:CN|IDE)\\.T\\(\\d{4}\\/\\d{1,2}\\/\\d{1,2}\\s+\\d{1,2}:\\d{2}:\\d{2}\\))/g;
  const matches = [];
  const sources = [];
  function collect(source, text) {
    const value = String(text || "");
    if (!value) return;
    for (const match of value.matchAll(sessionRegex)) {
      const sessionId = match[1].trim();
      if (!matches.includes(sessionId)) matches.push(sessionId);
      sources.push({ source, sessionId, preview: value.slice(Math.max(0, match.index - 80), Math.min(value.length, match.index + sessionId.length + 80)) });
    }
  }
  collect("document.title", document.title);
  collect("document.body.innerText", document.body ? document.body.innerText : "");
  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      const storage = window[storageName];
      for (let i = 0; storage && i < storage.length; i += 1) {
        const key = storage.key(i);
        collect(storageName + ":" + key, key + "=" + storage.getItem(key));
      }
    } catch (error) {
      sources.push({ source: storageName, error: String(error && error.message ? error.message : error) });
    }
  }
  const elements = Array.from(document.querySelectorAll("*")).slice(-4000);
  for (const el of elements) {
    for (const attr of Array.from(el.attributes || [])) {
      collect("attr:" + el.tagName.toLowerCase() + ":" + attr.name, attr.value);
    }
  }
  return { sessionIds: matches.slice(-12), sourceCount: sources.length, sources: sources.slice(-24) };
})()`;

const BUSY_SCAN_EXPRESSION = `(() => {
  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function visibleText(el) {
    if (!el) return "";
    const style = window.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return "";
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) return "";
    return (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim();
  }
  const bodyText = document.body ? (document.body.innerText || "").replace(/\\s+/g, " ").trim() : "";
  const visibleChunks = Array.from(document.querySelectorAll("div,span,p,button"))
    .map(visibleText)
    .filter(Boolean)
    .slice(-800);
  const joined = visibleChunks.join("\\n");
  const taskCards = Array.from(document.querySelectorAll("div"))
    .filter((el) => {
      const text = visibleText(el);
      if (!text || !/(进行中|任务完成)/.test(text)) return false;
      const r = rectOf(el);
      return r.left >= 0 && r.left < 410 && r.top > 90 && r.width >= 240 && r.height >= 40 && r.height <= 120;
    })
    .map((el) => ({ text: visibleText(el), rect: rectOf(el) }))
    .sort((a, b) => a.rect.top - b.rect.top);
  const topTaskCard = taskCards[0] || null;
  const busyTerms = [];
  for (const term of ["进行中", "思考中"]) {
    if (joined.includes(term) || bodyText.includes(term)) busyTerms.push(term);
  }
  const incompletePlans = [];
  for (const match of bodyText.matchAll(/(\\d+)\\s*\\/\\s*(\\d+)\\s*已完成/g)) {
    const done = Number(match[1]);
    const total = Number(match[2]);
    if (Number.isFinite(done) && Number.isFinite(total) && done < total) {
      incompletePlans.push(match[0]);
    }
  }
  return {
    isBusy: topTaskCard
      ? topTaskCard.text.includes("进行中")
      : busyTerms.length > 0,
    topTaskCard,
    busyTerms,
    incompletePlans: incompletePlans.slice(-12),
    preview: bodyText.slice(-1000)
  };
})()`;

function dispatchDoubleClickExpression(point) {
  return `(() => {
    const x = ${JSON.stringify(point.x)};
    const y = ${JSON.stringify(point.y)};
    const el = document.elementFromPoint(x, y);
    if (!el) return { ok: false, reason: "elementFromPoint returned null", x, y };
    const common = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
    if (typeof el.focus === "function") el.focus();
    el.dispatchEvent(new MouseEvent("mousedown", { ...common, buttons: 1, detail: 1 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...common, buttons: 0, detail: 1 }));
    el.dispatchEvent(new MouseEvent("click", { ...common, buttons: 0, detail: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...common, buttons: 1, detail: 2 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...common, buttons: 0, detail: 2 }));
    el.dispatchEvent(new MouseEvent("click", { ...common, buttons: 0, detail: 2 }));
    el.dispatchEvent(new MouseEvent("dblclick", { ...common, buttons: 0, detail: 2 }));
    return {
      ok: true,
      tag: el.tagName ? el.tagName.toLowerCase() : "",
      className: typeof el.className === "string" ? el.className.slice(0, 160) : "",
      text: (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 160),
      x,
      y
    };
  })()`;
}

async function waitForTraeIdle(session, args) {
  if (!args.waitIdle) {
    return { skipped: true, isBusy: false };
  }
  const deadline = Date.now() + Math.max(0, Number(args.idleTimeoutMs || 0));
  let last = null;
  while (Date.now() <= deadline) {
    last = await session.evaluate(BUSY_SCAN_EXPRESSION);
    if (!last || !last.isBusy) {
      return { ...(last || {}), waited: true, timedOut: false };
    }
    await new Promise((resolve) => setTimeout(resolve, Math.max(500, Number(args.idlePollMs || 3000))));
  }
  return { ...(last || {}), waited: true, timedOut: true };
}

async function copyLastAssistantSessionId(session, args) {
  await session.send("Runtime.enable");
  await session.send("Page.enable").catch(() => {});
  await session.send("Page.bringToFront").catch(() => {});
  const busyScan = await waitForTraeIdle(session, args);
  if (busyScan && busyScan.isBusy) {
    return { ok: false, busyScan, reason: "trae_ui_still_busy" };
  }
  const diagnostics = await session.evaluate(CANDIDATE_EXPRESSION);
  const candidates = diagnostics.candidates || [];
  const offset = Math.max(0, Number(args.candidateOffset || 0));
  const point = args.clickPoint || (candidates[candidates.length - 1 - offset] ? candidates[candidates.length - 1 - offset].rect : null);
  const candidate = args.clickPoint
    ? { manualClickPoint: true, rect: { ...args.clickPoint, width: 0, height: 0 }, candidateOffset: null }
    : candidates[candidates.length - 1 - offset];
  if (!point || !candidate) {
    return { ok: false, diagnostics, candidateOffset: offset, reason: "no_avatar_candidate" };
  }
  await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y, button: "left", buttons: 0 });
  await session.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 1 });
  await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 1 });
  await session.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", buttons: 1, clickCount: 2 });
  await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", buttons: 0, clickCount: 2 });
  const domDispatch = await session.evaluate(dispatchDoubleClickExpression(point));
  await new Promise((resolve) => setTimeout(resolve, 800));
  return { ok: true, candidate, candidateOffset: offset, diagnostics, domDispatch };
}

function readSystemClipboard() {
  if (process.platform === "darwin") {
    try {
      return execFileSync("pbpaste", {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 5000,
      }).replace(/\u0000/g, "").trim();
    } catch (error) {
      return "";
    }
  }
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-Command", "Get-Clipboard -Raw"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 5000,
    }).replace(/\u0000/g, "").trim();
  } catch (error) {
    return "";
  }
}

function parseSessionId(text) {
  const matches = Array.from(String(text || "").matchAll(SESSION_ID_REGEX));
  return matches.length ? matches[matches.length - 1][1].trim() : "";
}

async function captureScreenshot(session, dumpPath) {
  try {
    const result = await session.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    if (!result || !result.data) return "";
    const screenshotPath = dumpPath.replace(/\.json$/i, "") + ".png";
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    fs.writeFileSync(screenshotPath, result.data, "base64");
    return screenshotPath;
  } catch (error) {
    return "";
  }
}

function writeDiagnosticsDump(dumpPath, output) {
  if (!dumpPath) return;
  fs.mkdirSync(path.dirname(dumpPath), { recursive: true });
  fs.writeFileSync(dumpPath, JSON.stringify(output, null, 2) + "\n", "utf8");
}

async function main() {
  const args = parseArgs(process.argv);
  const output = {
    ok: false,
    sessionId: "",
    clipboardPreview: "",
    copyAttempt: null,
    target: null,
    sessionIdSource: "",
    domScan: null,
    busyScan: null,
    screenshotPath: "",
    error: null,
  };
  let session = null;
  try {
    const discovery = await discoverTarget(args);
    output.target = {
      title: discovery.target.title,
      url: discovery.target.url,
      inspectedTargetCount: discovery.inspectedTargetCount,
      browser: discovery.version.Browser || discovery.version["Browser"] || "",
    };
    session = new CdpSession(discovery.target.webSocketDebuggerUrl, args.timeoutMs);
    await session.opened;
    output.domScan = await session.evaluate(SESSION_SCAN_EXPRESSION).catch((error) => ({ error: error && error.message ? error.message : String(error) }));
    output.busyScan = await session.evaluate(BUSY_SCAN_EXPRESSION).catch((error) => ({ error: error && error.message ? error.message : String(error) }));
    if (args.diagnose) {
      output.diagnostics = await session.evaluate(CANDIDATE_EXPRESSION);
    }
    if (args.copyLast) {
      output.copyAttempt = await copyLastAssistantSessionId(session, args);
      if (output.copyAttempt && output.copyAttempt.reason === "trae_ui_still_busy") {
        output.busyScan = output.copyAttempt.busyScan || output.busyScan;
      }
    }
    if (args.readClipboard) {
      const clipboard = readSystemClipboard();
      output.clipboardPreview = clipboard.slice(0, 500);
      output.sessionId = parseSessionId(clipboard);
      output.sessionIdSource = output.sessionId ? "clipboard" : "";
      output.ok = Boolean(output.sessionId);
      if (!output.ok && !output.error) {
        output.error = output.copyAttempt && output.copyAttempt.reason === "trae_ui_still_busy"
          ? "Trae UI still appears busy; do not copy or submit a stale Session ID yet."
          : "Clipboard did not contain a valid Trae Session ID.";
      }
    } else {
      output.ok = Boolean(output.copyAttempt && output.copyAttempt.ok);
    }
    if (!output.sessionId && output.domScan && output.domScan.sessionIds && output.domScan.sessionIds.length) {
      output.sessionId = output.domScan.sessionIds[output.domScan.sessionIds.length - 1];
      output.sessionIdSource = "dom_scan";
      output.ok = true;
      output.error = null;
    }
    if (args.dumpDiagnostics) {
      output.screenshotPath = await captureScreenshot(session, args.dumpDiagnostics);
    }
  } catch (error) {
    output.error = error && error.message ? error.message : String(error);
  } finally {
    if (session) {
      await session.close();
    }
  }
  writeDiagnosticsDump(args.dumpDiagnostics, output);
  console.log(JSON.stringify(output, null, 2));
  process.exit(output.ok ? 0 : 2);
}

main();
