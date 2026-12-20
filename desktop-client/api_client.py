"""Pure HTTP REST client connecting the Windows Desktop App to the exposed Mid-Tier API."""

from __future__ import annotations

import json
import mimetypes
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any


class MidTierError(RuntimeError):
    """Raised when the Mid-Tier API returns an HTTP or network error."""


class MidTierClient:
    """Thin HTTP client for FintechDataLLC Mid-Tier /api/v1 endpoints."""

    def __init__(self, base_url: str | None = None, timeout: float = 15.0) -> None:
        raw = base_url or os.environ.get("TAX_MIDTIER_URL", "http://127.0.0.1:8000")
        self.base_url = raw.rstrip("/")
        self.timeout = timeout

    def set_base_url(self, url: str) -> None:
        self.base_url = url.strip().rstrip("/")

    def _build_url(self, path: str, params: dict[str, Any] | None = None) -> str:
        clean_params = {
            k: str(v) for k, v in (params or {}).items() if v is not None and str(v) != ""
        }
        qs = urllib.parse.urlencode(clean_params)
        return f"{self.base_url}{path}" + (f"?{qs}" if qs else "")

    def _request_json(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        url = self._build_url(path, params)
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = f"HTTP {exc.code}"
            try:
                body = json.loads(exc.read().decode("utf-8", errors="replace"))
                if body.get("detail"):
                    detail = str(body["detail"])
            except Exception:
                pass
            raise MidTierError(detail) from exc
        except urllib.error.URLError as exc:
            raise MidTierError(
                f"Cannot reach Mid-Tier at {self.base_url}: {exc.reason}"
            ) from exc

    def _request_bytes(
        self, path: str, *, params: dict[str, Any] | None = None
    ) -> bytes:
        url = self._build_url(path, params)
        req = urllib.request.Request(url, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            raise MidTierError(f"Export failed (HTTP {exc.code})") from exc
        except urllib.error.URLError as exc:
            raise MidTierError(f"Cannot reach Mid-Tier at {self.base_url}: {exc.reason}") from exc

    def _upload_multipart(self, path: str, file_path: Path) -> dict[str, Any]:
        boundary = f"----FintechDataBoundary{uuid.uuid4().hex}"
        mime = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        file_bytes = file_path.read_bytes()

        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{file_path.name}"\r\n'
            f"Content-Type: {mime}\r\n\r\n"
        ).encode("utf-8") + file_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

        url = self._build_url(path)
        req = urllib.request.Request(
            url,
            data=body,
            headers={
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Accept": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=max(self.timeout, 30.0)) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = f"Upload failed (HTTP {exc.code})"
            try:
                err_body = json.loads(exc.read().decode("utf-8", errors="replace"))
                if err_body.get("detail"):
                    detail = str(err_body["detail"])
            except Exception:
                pass
            raise MidTierError(detail) from exc
        except urllib.error.URLError as exc:
            raise MidTierError(f"Cannot reach Mid-Tier at {self.base_url}: {exc.reason}") from exc

    # --- Public Mid-Tier API wrappers ---

    def health(self) -> dict[str, Any]:
        return self._request_json("GET", "/api/v1/health")

    def stats(self, start_date: str | None = None, end_date: str | None = None) -> dict[str, Any]:
        return self._request_json(
            "GET", "/api/v1/stats", params={"start_date": start_date, "end_date": end_date}
        )

    def get_categories(self) -> list[str]:
        res = self._request_json("GET", "/api/v1/categories")
        return list(res.get("names", []))

    def get_cards(self) -> list[str]:
        res = self._request_json("GET", "/api/v1/cards")
        return list(res.get("names", []))

    def query_records(
        self,
        *,
        page: int = 1,
        page_size: int = 25,
        sort_by: str = "item_id",
        sort_dir: str = "desc",
        search: str | None = None,
        category: str | None = None,
        card_used: str | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
        min_amount: float | None = None,
        max_amount: float | None = None,
    ) -> dict[str, Any]:
        return self._request_json(
            "GET",
            "/api/v1/records",
            params={
                "page": page,
                "page_size": page_size,
                "sort_by": sort_by,
                "sort_dir": sort_dir,
                "search": search,
                "category": category,
                "card_used": card_used,
                "start_date": start_date,
                "end_date": end_date,
                "min_amount": min_amount,
                "max_amount": max_amount,
            },
        )

    def add_record(self, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request_json("POST", "/api/v1/records", payload=payload)["item"]

    def update_record(self, item_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request_json("PUT", f"/api/v1/records/{item_id}", payload=payload)["item"]

    def delete_record(self, item_id: int) -> dict[str, Any]:
        return self._request_json("DELETE", f"/api/v1/records/{item_id}")

    def import_csv(self, file_path: Path) -> dict[str, Any]:
        return self._upload_multipart("/api/v1/records/import-csv", file_path)

    def upload_attachment(self, file_path: Path) -> dict[str, Any]:
        return self._upload_multipart("/api/v1/uploads", file_path)

    def consolidate_by_category(
        self,
        *,
        start_date: str | None = None,
        end_date: str | None = None,
        category: str | None = None,
        card_used: str | None = None,
        search: str | None = None,
    ) -> dict[str, Any]:
        return self._request_json(
            "GET",
            "/api/v1/pivot/category",
            params={
                "start_date": start_date,
                "end_date": end_date,
                "category": category,
                "card_used": card_used,
                "search": search,
            },
        )

    def export_pivot_csv_bytes(
        self,
        *,
        start_date: str | None = None,
        end_date: str | None = None,
        category: str | None = None,
        card_used: str | None = None,
        search: str | None = None,
    ) -> bytes:
        return self._request_bytes(
            "/api/v1/pivot/export-csv",
            params={
                "start_date": start_date,
                "end_date": end_date,
                "category": category,
                "card_used": card_used,
                "search": search,
            },
        )

    def export_ledger_csv_bytes(
        self,
        *,
        start_date: str | None = None,
        end_date: str | None = None,
        category: str | None = None,
        card_used: str | None = None,
        search: str | None = None,
    ) -> bytes:
        return self._request_bytes(
            "/api/v1/records/export-csv",
            params={
                "start_date": start_date,
                "end_date": end_date,
                "category": category,
                "card_used": card_used,
                "search": search,
            },
        )
