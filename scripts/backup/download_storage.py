#!/usr/bin/env python3
"""Download every Supabase Storage object for the encrypted nightly backup.

Required environment variables:
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Usage:
  python scripts/backup/download_storage.py <output-dir>

Objects are written to <output-dir>/<bucket>/<object-key> and a
<output-dir>/storage_manifest.json file records bucket names, object keys,
sizes and SHA-256 hashes. Only aggregate counts/bytes are printed, so public
Actions logs never include private object paths or secrets.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PAGE_SIZE = 1000
TIMEOUT_SECONDS = 120


def request(url: str, headers: dict[str, str], *, data: bytes | None = None, method: str | None = None) -> bytes:
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as response:
            return response.read()
    except urllib.error.HTTPError as exc:
        # Never log response bodies or headers: they can contain private data.
        raise RuntimeError(f"Storage API request failed with HTTP {exc.code}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Storage API request failed: {exc.reason}") from None


def api_headers(service_key: str, *, json_body: bool = False) -> dict[str, str]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    if json_body:
        headers["Content-Type"] = "application/json"
    return headers


def safe_segments(key: str) -> list[str]:
    segments = key.split("/")
    for segment in segments:
        if segment in ("", ".", "..") or "\\" in segment or "\x00" in segment:
            raise RuntimeError("Unsafe storage object path")
    return segments


def list_page(base_url: str, service_key: str, bucket: str, prefix: str, offset: int) -> list[dict]:
    url = f"{base_url}/storage/v1/object/list/{urllib.parse.quote(bucket, safe='')}"
    payload = {
        "prefix": prefix,
        "limit": PAGE_SIZE,
        "offset": offset,
        "sortBy": {"column": "name", "order": "asc"},
    }
    raw = request(
        url,
        api_headers(service_key, json_body=True),
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
    )
    items = json.loads(raw)
    if not isinstance(items, list):
        raise RuntimeError("Storage list API returned an unexpected response")
    return items


def download_object(base_url: str, service_key: str, bucket: str, object_key: str) -> bytes:
    quoted_key = "/".join(urllib.parse.quote(part, safe="") for part in safe_segments(object_key))
    url = f"{base_url}/storage/v1/object/{urllib.parse.quote(bucket, safe='')}/{quoted_key}"
    return request(url, api_headers(service_key))


def main() -> int:
    base_url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").strip().rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not base_url or not service_key:
        print("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.", file=sys.stderr)
        return 1

    output_root = Path(sys.argv[1] if len(sys.argv) > 1 else "storage-backup")
    output_root.mkdir(parents=True, exist_ok=True)

    buckets_raw = json.loads(request(f"{base_url}/storage/v1/bucket", api_headers(service_key)))
    if not isinstance(buckets_raw, list):
        raise RuntimeError("Storage buckets API returned an unexpected response")
    bucket_names = sorted(
        {
            bucket_id
            for item in buckets_raw
            if isinstance(item, dict)
            for bucket_id in [item.get("id") or item.get("name")]
            if isinstance(bucket_id, str) and bucket_id
        }
    )

    objects: list[dict] = []
    seen_objects: set[tuple[str, str]] = set()
    buckets_report: list[dict] = []

    for bucket in bucket_names:
        if any(char in bucket for char in ("/", "\\", "\x00")) or bucket in (".", ".."):
            raise RuntimeError("Unsafe storage bucket name")
        bucket_dir = output_root / bucket
        bucket_dir.mkdir(parents=True, exist_ok=True)

        stack = [""]
        seen_prefixes: set[str] = set()
        bucket_objects = 0
        bucket_bytes = 0

        while stack:
            prefix = stack.pop()
            offset = 0
            while True:
                items = list_page(base_url, service_key, bucket, prefix, offset)
                for item in items:
                    if not isinstance(item, dict):
                        raise RuntimeError("Unexpected storage list entry")
                    name = item.get("name")
                    if not isinstance(name, str) or not name or "/" in name or "\\" in name or name in (".", ".."):
                        raise RuntimeError("Unexpected storage entry name")
                    object_key = f"{prefix}/{name}" if prefix else name
                    safe_segments(object_key)

                    # Supabase Storage returns pseudo-folders with a null id.
                    if item.get("id") is None:
                        if object_key not in seen_prefixes:
                            seen_prefixes.add(object_key)
                            stack.append(object_key)
                        continue

                    identity = (bucket, object_key)
                    if identity in seen_objects:
                        raise RuntimeError("Duplicate storage object listing")
                    seen_objects.add(identity)

                    data = download_object(base_url, service_key, bucket, object_key)
                    metadata = item.get("metadata")
                    if isinstance(metadata, dict) and isinstance(metadata.get("size"), int):
                        if len(data) != metadata["size"]:
                            raise RuntimeError("Downloaded storage object size mismatch")

                    destination = bucket_dir.joinpath(*safe_segments(object_key))
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(data)

                    objects.append(
                        {
                            "bucket": bucket,
                            "path": object_key,
                            "size": len(data),
                            "sha256": hashlib.sha256(data).hexdigest(),
                        }
                    )
                    bucket_objects += 1
                    bucket_bytes += len(data)

                if len(items) < PAGE_SIZE:
                    break
                offset += len(items)

        buckets_report.append({"name": bucket, "objects": bucket_objects, "bytes": bucket_bytes})

    total_bytes = sum(item["size"] for item in objects)
    manifest = {
        "buckets": buckets_report,
        "objects": objects,
        "total_objects": len(objects),
        "total_bytes": total_bytes,
    }
    (output_root / "storage_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    print(
        f"Storage backup downloaded: {len(objects)} object(s), {total_bytes} bytes "
        f"across {len(bucket_names)} bucket(s)."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
