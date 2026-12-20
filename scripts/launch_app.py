"""Launch career-hub in single-process local app mode without opening terminal windows."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
DIST_INDEX = REPO_ROOT / "frontend" / "dist" / "index.html"
DATA_DIR = BACKEND_DIR / "data"
PID_FILE = DATA_DIR / "server.pid"
LOG_FILE = DATA_DIR / "server.log"
APP_PORT = 8000
APP_URL = f"http://127.0.0.1:{APP_PORT}"
HEALTH_URL = f"{APP_URL}/api/health"


def _expected_css_href() -> str | None:
    if not DIST_INDEX.is_file():
        return None
    html = DIST_INDEX.read_text(encoding="utf-8")
    match = re.search(r"/assets/[^\"']+\.css", html)
    return match.group(0) if match else None


def is_server_current(timeout: float = 1.0) -> bool:
    """Return True only if the server is healthy AND serves the current frontend build + CSS."""
    try:
        with urllib.request.urlopen(HEALTH_URL, timeout=timeout) as resp:
            if resp.status != 200:
                return False
        with urllib.request.urlopen(APP_URL, timeout=timeout) as root_resp:
            if root_resp.status != 200:
                return False
            content_type = root_resp.headers.get("Content-Type", "")
            if "text/html" not in content_type:
                return False
            body = root_resp.read().decode("utf-8", errors="replace")
            expected_css = _expected_css_href()
            if expected_css and expected_css not in body:
                return False
            if expected_css:
                with urllib.request.urlopen(f"{APP_URL}{expected_css}", timeout=timeout) as css_resp:
                    if css_resp.status != 200:
                        return False
                    if "text/css" not in css_resp.headers.get("Content-Type", ""):
                        return False
            return True
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def stop_stale_port_listener() -> None:
    """Stop any stale local process bound to APP_PORT so a fresh server can start."""
    if PID_FILE.is_file():
        raw_pid = PID_FILE.read_text(encoding="utf-8").strip()
        if raw_pid.isdigit() and sys.platform == "win32":
            subprocess.run(
                ["taskkill", "/PID", raw_pid, "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        PID_FILE.unlink(missing_ok=True)

    if sys.platform != "win32":
        return

    # Fallback: find any listener PID on port 8000 via netstat and terminate it cleanly.
    res = subprocess.run(
        ["netstat", "-ano", "-p", "TCP"],
        capture_output=True,
        text=True,
        check=False,
    )
    pids: set[str] = set()
    for line in res.stdout.splitlines():
        if f"127.0.0.1:{APP_PORT}" in line and "LISTENING" in line:
            parts = line.split()
            if parts and parts[-1].isdigit():
                pids.add(parts[-1])
    for pid in pids:
        subprocess.run(
            ["taskkill", "/PID", pid, "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    if pids:
        time.sleep(0.6)


def find_app_browser() -> str | None:
    candidates = [
        shutil.which("msedge"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        shutil.which("chrome"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    return None


def start_backend_server() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    pythonw = BACKEND_DIR / ".venv" / "Scripts" / "pythonw.exe"
    python_exe = pythonw if pythonw.is_file() else (BACKEND_DIR / ".venv" / "Scripts" / "python.exe")
    if not python_exe.is_file():
        raise FileNotFoundError(
            f"Virtualenv Python not found at {python_exe}. Run 'make install' first."
        )

    env = os.environ.copy()
    env.pop("PYTHONPATH", None)

    creationflags = 0
    if sys.platform == "win32":
        creationflags = (
            getattr(subprocess, "CREATE_NO_WINDOW", 0)
            | getattr(subprocess, "DETACHED_PROCESS", 0)
        )

    with LOG_FILE.open("wb") as log_handle:
        proc = subprocess.Popen(
            [
                str(python_exe),
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(APP_PORT),
            ],
            cwd=str(BACKEND_DIR),
            env=env,
            stdout=log_handle,
            stderr=log_handle,
            stdin=subprocess.DEVNULL,
            creationflags=creationflags,
        )
    PID_FILE.write_text(str(proc.pid), encoding="utf-8")


def wait_for_server(max_seconds: float = 12.0) -> bool:
    deadline = time.monotonic() + max_seconds
    while time.monotonic() < deadline:
        if is_server_current(timeout=0.8):
            return True
        time.sleep(0.25)
    return False


def open_app_window() -> None:
    browser = find_app_browser()
    if browser:
        subprocess.Popen([browser, f"--app={APP_URL}"], stdin=subprocess.DEVNULL)
    else:
        webbrowser.open(APP_URL)


def main() -> int:
    if not is_server_current():
        stop_stale_port_listener()
        start_backend_server()
        if not wait_for_server():
            sys.stderr.write(
                f"career-hub server did not respond with current build on {APP_URL}. Check {LOG_FILE}.\n"
            )
            return 1
    open_app_window()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
