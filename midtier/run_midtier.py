"""Cross-platform launcher for the standalone FintechDataLLC Mid-Tier REST API."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import uvicorn

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


def main() -> None:
    parser = argparse.ArgumentParser(description="Run FintechDataLLC Mid-Tier REST API")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on (default: 8000)")
    args = parser.parse_args()
    uvicorn.run("midtier.app:app", host=args.host, port=args.port, reload=False)


if __name__ == "__main__":
    main()
