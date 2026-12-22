import os
import sys
import subprocess
import webbrowser
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
BACKEND = ROOT / "backend"

def run_command(command):
    result = subprocess.run(
        command,
        cwd=str(FRONTEND),
        shell=True
    )
    if result.returncode != 0:
        raise RuntimeError("Frontend setup/build failed.")

def main():
    print("\n===================================")
    print("       FAMILYDOC AI STARTING")
    print("===================================\n")

    if not (FRONTEND / "package.json").exists():
        raise FileNotFoundError("frontend/package.json missing.")

    if not (BACKEND / "app" / "main.py").exists():
        raise FileNotFoundError("backend/app/main.py missing.")

    if not (FRONTEND / "node_modules").exists():
        print("Installing frontend dependencies...")
        run_command("npm.cmd install")

    print("\nBuilding frontend...")
    run_command("npm.cmd run build")

    print("\nStarting FamilyDoc AI...")
    print("Browser: http://127.0.0.1:8000")
    print("Stop server: CTRL + C\n")

    os.chdir(ROOT)
    sys.path.insert(0, str(BACKEND))

    import uvicorn

    def open_browser():
        time.sleep(2)
        webbrowser.open("http://127.0.0.1:8000")

    import threading
    threading.Thread(target=open_browser, daemon=True).start()

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=8000,
        reload=False
    )

if __name__ == "__main__":
    main()
