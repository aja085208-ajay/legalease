import subprocess
import sys
import time
import os
from pathlib import Path

# Configure utf-8 encoding for Windows terminals
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

def run():
    base_dir = Path(__file__).parent.resolve()
    print("=" * 65)
    print("  [*] Starting LegalEase System")
    print("  AI-Powered Legal Permit Eligibility & Guidance System")
    print("  Dr. Ambedkar Institute of Technology (School of CSE / Dept. of ISE)")
    print("=" * 65)

    print("\n[1/2] Starting FastAPI Backend on http://127.0.0.1:8000 ...")
    backend_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.api:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(base_dir)
    )

    # Wait briefly for FastAPI to initialize
    time.sleep(2)

    print("\n[2/2] Starting Streamlit Frontend on http://localhost:8501 ...")
    frontend_proc = subprocess.Popen(
        [sys.executable, "-m", "streamlit", "run", "frontend/app.py", "--server.port", "8501", "--server.headless", "true"],
        cwd=str(base_dir)
    )

    print("\n" + "=" * 65)
    print("  [SUCCESS] LegalEase is now running!")
    print("  Streamlit Web App: http://localhost:8501")
    print("  FastAPI Swagger Docs: http://127.0.0.1:8000/docs")
    print("  Press Ctrl+C to stop both servers.")
    print("=" * 65 + "\n")

    try:
        frontend_proc.wait()
    except KeyboardInterrupt:
        print("\nStopping LegalEase services...")
    finally:
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()

if __name__ == "__main__":
    run()
