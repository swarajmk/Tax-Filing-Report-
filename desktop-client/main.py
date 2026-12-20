"""Entry point for the FintechDataLLC Windows Desktop Thick Client (PyQt6)."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

CLIENT_DIR = Path(__file__).resolve().parent
if str(CLIENT_DIR) not in sys.path:
    sys.path.insert(0, str(CLIENT_DIR))

from PyQt6.QtWidgets import QApplication

from api_client import MidTierClient
from main_window import MainWindow
from theme import PURPLE_BLACK_QSS


def main() -> None:
    parser = argparse.ArgumentParser(description="FintechDataLLC Tax Desktop Client")
    parser.add_argument(
        "--api-url",
        default=None,
        help="Mid-Tier REST API base URL (default: http://127.0.0.1:8000 or TAX_MIDTIER_URL)",
    )
    args = parser.parse_args()

    app = QApplication(sys.argv)
    app.setApplicationName("FintechDataLLC Tax Client")
    app.setStyleSheet(PURPLE_BLACK_QSS)

    client = MidTierClient(base_url=args.api_url)
    window = MainWindow(api_client=client)
    window.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
