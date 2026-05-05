#!/usr/bin/env python3
"""Small TraeClaw HTTP client for Hermes/OpenClaw terminal use."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def candidate_base_urls() -> list[str]:
    urls = [os.environ.get("TRAECLAW_BASE_URL", "").strip(), "http://127.0.0.1:8787"]
    try:
        with open("/etc/resolv.conf", "r", encoding="utf-8") as f:
            for line in f:
                parts = line.strip().split()
                if len(parts) == 2 and parts[0] == "nameserver":
                    urls.append(f"http://{parts[1]}:8787")
                    break
    except OSError:
        pass
    seen = []
    for url in urls:
        if url and url not in seen:
            seen.append(url.rstrip("/"))
    return seen


def request(base_url: str, method: str, path: str, body: dict | None = None, timeout: int = 30) -> dict:
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url}{path}",
        data=data,
        method=method,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        text = resp.read().decode("utf-8")
        return json.loads(text) if text else {}


def resolve_base_url(timeout: int = 2) -> str:
    for base_url in candidate_base_urls():
        try:
            request(base_url, "GET", "/health", timeout=timeout)
            return base_url
        except Exception:
            continue
    raise SystemExit("TraeClaw is not reachable. Start it with tools/traeclaw/start-traeclaw-windows.ps1")


def wait_ready(base_url: str, seconds: int) -> dict:
    deadline = time.time() + seconds
    last: dict | None = None
    while time.time() < deadline:
        try:
            last = request(base_url, "GET", "/ready", timeout=5)
            if last.get("success"):
                return last
        except Exception as exc:
            last = {"success": False, "error": str(exc)}
        time.sleep(1)
    raise SystemExit(json.dumps({"ready": False, "last": last}, ensure_ascii=False, indent=2))


def summarize(payload: dict, base_url: str) -> dict:
    data = payload.get("data", {}) if isinstance(payload, dict) else {}
    automation = data.get("automation", {}) if isinstance(data, dict) else {}
    target = automation.get("target", {}) if isinstance(automation, dict) else {}
    details = automation.get("details", {}) if isinstance(automation, dict) else {}
    version = automation.get("version", {}) if isinstance(automation, dict) else {}
    return {
        "base_url": base_url,
        "success": payload.get("success"),
        "status": data.get("status"),
        "ready": automation.get("ready"),
        "title": target.get("title") or details.get("title"),
        "debug_port": version.get("port"),
        "composer_found": details.get("composerFound"),
        "send_button_found": details.get("sendButtonFound"),
        "new_chat_found": details.get("newChatFound"),
    }


def assert_ui_not_busy() -> None:
    diagnostics_dir = ROOT / "out" / "trae_marking" / "session_probe_diagnostics"
    diagnostics_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    dump_path = diagnostics_dir / f"send_guard_{stamp}.json"
    proc = subprocess.run(
        [
            "node",
            "tools/traeclaw/trae_session_id_probe.js",
            "--diagnose",
            "--dump-diagnostics",
            str(dump_path),
        ],
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=45,
        check=False,
    )
    payload: dict = {}
    if proc.stdout.strip():
        try:
            payload = json.loads(proc.stdout)
        except json.JSONDecodeError:
            payload = {}
    if not payload and dump_path.exists():
        try:
            payload = json.loads(dump_path.read_text(encoding="utf-8"))
        except Exception:
            payload = {}

    busy_scan = payload.get("busyScan") if isinstance(payload, dict) else {}
    if isinstance(busy_scan, dict) and busy_scan.get("isBusy"):
        raise SystemExit(
            json.dumps(
                {
                    "send_blocked": True,
                    "reason": "Trae UI is still busy; refusing to send a new prompt into an active round.",
                    "busy_terms": busy_scan.get("busyTerms", []),
                    "incomplete_plans": busy_scan.get("incompletePlans", []),
                    "diagnostics": str(dump_path),
                },
                ensure_ascii=False,
                indent=2,
            )
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="", help="Override TraeClaw base URL.")
    parser.add_argument("--raw", action="store_true", help="Print full TraeClaw JSON response.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status")
    p_wait = sub.add_parser("wait-ready")
    p_wait.add_argument("--seconds", type=int, default=120)

    p_new = sub.add_parser("new-chat")
    p_new.add_argument("--metadata", default="{}")

    p_send = sub.add_parser("send")
    p_send.add_argument("--session-id", default="")
    p_send.add_argument("--prompt", required=True)
    p_send.add_argument("--timeout", type=int, default=900)
    p_send.add_argument("--allow-busy", action="store_true", help="Operator override: send even if the Trae UI appears busy.")

    args = parser.parse_args()
    base_url = args.base_url.rstrip("/") if args.base_url else resolve_base_url()

    try:
        if args.cmd == "status":
            health = request(base_url, "GET", "/health")
            ready = request(base_url, "GET", "/ready")
            payload = {"base_url": base_url, "health": health, "ready": ready}
            print(json.dumps(payload if args.raw else summarize(ready, base_url), ensure_ascii=False, indent=2))
        elif args.cmd == "wait-ready":
            payload = wait_ready(base_url, args.seconds)
            print(json.dumps(payload if args.raw else summarize(payload, base_url), ensure_ascii=False, indent=2))
        elif args.cmd == "new-chat":
            metadata = json.loads(args.metadata)
            result = request(base_url, "POST", "/v1/sessions", {"metadata": metadata, "prepare": True}, timeout=120)
            print(json.dumps(result, ensure_ascii=False, indent=2))
        elif args.cmd == "send":
            if not args.allow_busy:
                assert_ui_not_busy()
            body = {"content": args.prompt}
            if args.session_id:
                body["sessionId"] = args.session_id
            print(json.dumps(request(base_url, "POST", "/v1/chat", body, timeout=args.timeout), ensure_ascii=False, indent=2))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        print(detail, file=sys.stderr)
        raise SystemExit(exc.code)


if __name__ == "__main__":
    main()
