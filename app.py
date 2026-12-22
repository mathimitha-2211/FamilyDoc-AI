import subprocess
import sys
import time
import webbrowser
from pathlib import Path

BASE = Path(__file__).resolve().parent

print("\nStarting FamilyDoc AI...\n")

backend = subprocess.Popen(
    [
        sys.executable, "-m", "uvicorn",
        "app.main:app",
        "--reload",
        "--port", "8000"
    ],
    cwd=str(BASE / "backend")
)

time.sleep(3)

frontend = subprocess.Popen(
    ["npm.cmd", "run", "dev", "--", "--host", "127.0.0.1"],
    cwd=str(BASE / "frontend"),
    shell=True
)

time.sleep(5)
webbrowser.open("http://localhost:5173")

print("\nFamilyDoc AI is starting!")
print("Website: http://localhost:5173")
print("Backend: http://localhost:8000")
print("\nPress Ctrl+C to stop both servers.")

try:
    while True:
        if backend.poll() is not None:
            print("Backend stopped.")
            break
        if frontend.poll() is not None:
            print("Frontend stopped.")
            break
        time.sleep(1)
except KeyboardInterrupt:
    print("\nStopping FamilyDoc AI...")
finally:
    for process in (frontend, backend):
        if process.poll() is None:
            process.terminate()
