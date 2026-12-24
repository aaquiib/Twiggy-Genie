"""Run the real server in a separate process for tests that need HTTP."""

import os
import socket
import subprocess
import sys
import time
from collections.abc import Iterator

import httpx


def run_server() -> Iterator[str]:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    env = os.environ | {"PORT": str(port), "LLM_MODEL": ""}
    process = subprocess.Popen([sys.executable, "run.py"], env=env)
    url = f"http://127.0.0.1:{port}"
    try:
        for _ in range(150):
            try:
                httpx.get(f"{url}/health")
                break
            except httpx.TransportError:
                time.sleep(0.2)
        yield url
    finally:
        process.terminate()
        process.wait(10)
