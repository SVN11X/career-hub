"""Stop the background local career-hub server started by launch_app.py."""

from __future__ import annotations

import os
import signal
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
PID_FILE = REPO_ROOT / "backend" / "data" / "server.pid"


def main() -> int:
    if not PID_FILE.is_file():
        print("No running career-hub server PID file found.")
        return 0
    raw = PID_FILE.read_text(encoding="utf-8").strip()
    if not raw.isdigit():
        PID_FILE.unlink(missing_ok=True)
        return 0
    pid = int(raw)
    if sys.platform == "win32":
        subprocess.run(
            ["taskkill", "/PID", str(pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    PID_FILE.unlink(missing_ok=True)
    print(f"Stopped career-hub server (PID {pid}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
