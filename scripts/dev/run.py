"""Start both SoraLink development servers from any working directory."""

import os
import shutil
import sys
import time
from pathlib import Path
from subprocess import Popen

ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "frontend"
PYTHON_PATH = "Scripts/python.exe" if os.name == "nt" else "bin/python"
AI_PYTHON = ROOT / "backend" / ".venv-ai" / PYTHON_PATH
PYTHON = AI_PYTHON if AI_PYTHON.is_file() else ROOT / "backend" / ".venv" / PYTHON_PATH
VITE = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"


def main() -> int:
    node = shutil.which("node")
    if not node or not VITE.is_file() or not PYTHON.is_file():
        print("Install the frontend dependencies and backend virtual environment first. See README.md.", file=sys.stderr)
        return 1

    processes = []
    try:
        # Both processes inherit the project environment variables.
        processes.append(Popen([str(PYTHON), str(ROOT / "backend" / "run.py")], cwd=ROOT))
        processes.append(Popen([node, str(VITE)], cwd=FRONTEND))
        while all(process.poll() is None for process in processes):
            time.sleep(0.2)
        return next(process.returncode for process in processes if process.returncode is not None) or 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            process.wait()


if __name__ == "__main__":
    raise SystemExit(main())
