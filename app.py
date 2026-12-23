"""Flask web server for KOIN.px — Automatic Coin Detection & Feature Extraction."""

from __future__ import annotations

import re
import os
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, request, send_file

from coin_pipeline import (
    DEFAULT_BLUR_SIZE,
    DEFAULT_KERNEL_SIZE,
    DEFAULT_MIN_AREA,
    DEFAULT_ROW_BAND,
    CoinDetectionError,
    analyze_coin_image,
    decode_image_bytes,
    validate_params,
)

BASE_DIR = Path(__file__).resolve().parent
SAMPLE_DIR = BASE_DIR / "sample_images"
DEFAULT_SAMPLE_NAME = "koin4.jpeg"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
MAX_UPLOAD_BYTES = 12 * 1024 * 1024  # 12 MB

app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "templates"),
    static_folder=str(BASE_DIR / "static"),
)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES


def _sample_sort_key(path: Path) -> tuple[int, str]:
    match = re.search(r"(\d+)", path.stem)
    return (int(match.group(1)) if match else 10**9, path.name.lower())


def list_sample_files() -> list[Path]:
    if not SAMPLE_DIR.exists():
        return []
    files = [
        p
        for p in SAMPLE_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS
    ]
    return sorted(files, key=_sample_sort_key)


def resolve_sample_path(requested_name: str | None) -> Path | None:
    samples = list_sample_files()
    if not samples:
        return None
    sample_map = {p.name: p for p in samples}
    if requested_name:
        clean_name = Path(requested_name).name
        return sample_map.get(clean_name)
    if DEFAULT_SAMPLE_NAME in sample_map:
        return sample_map[DEFAULT_SAMPLE_NAME]
    return samples[0]


def _parse_int_field(name: str, default: int) -> int:
    raw = request.form.get(name, "").strip()
    if not raw:
        return default
    try:
        return int(float(raw))
    except ValueError as exc:
        raise CoinDetectionError(
            f"Nilai parameter '{name}' harus berupa angka bulat.",
            status_code=400,
            error_code="invalid_param",
        ) from exc


def _extract_params() -> Any:
    return validate_params(
        min_area=_parse_int_field("min_area", DEFAULT_MIN_AREA),
        kernel_size=_parse_int_field("kernel_size", DEFAULT_KERNEL_SIZE),
        blur_size=_parse_int_field("blur_size", DEFAULT_BLUR_SIZE),
        row_band=_parse_int_field("row_band", DEFAULT_ROW_BAND),
    )


@app.errorhandler(413)
def handle_file_too_large(_error: Any):
    return (
        jsonify(
            {
                "ok": False,
                "error_code": "file_too_large",
                "error": "Ukuran file terlalu besar. Maksimal 12 MB per gambar.",
            }
        ),
        413,
    )


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def api_health():
    samples = list_sample_files()
    default_sample = resolve_sample_path(None)
    return jsonify(
        {
            "ok": True,
            "service": "koin-px-detector",
            "sample_available": bool(samples),
            "sample_count": len(samples),
            "default_sample": default_sample.name if default_sample else None,
        }
    )


@app.route("/api/samples", methods=["GET"])
def api_samples():
    default_sample = resolve_sample_path(None)
    default_name = default_sample.name if default_sample else None
    items = []
    for p in list_sample_files():
        match = re.search(r"(\d+)", p.stem)
        label = f"{match.group(1)} coins" if match else p.stem
        items.append(
            {
                "name": p.name,
                "label": p.stem,
                "hint": label,
                "url": f"/api/sample-image/{p.name}",
                "is_default": p.name == default_name,
            }
        )
    return jsonify({"ok": True, "default": default_name, "samples": items})


@app.route("/api/sample-image", methods=["GET"])
@app.route("/api/sample-image/<path:filename>", methods=["GET"])
def api_sample_image(filename: str | None = None):
    sample_path = resolve_sample_path(filename)
    if sample_path is None or not sample_path.exists():
        return (
            jsonify(
                {
                    "ok": False,
                    "error_code": "sample_missing",
                    "error": "Gambar contoh tidak ditemukan di server.",
                }
            ),
            404,
        )
    mimetype = "image/png" if sample_path.suffix.lower() == ".png" else "image/jpeg"
    return send_file(sample_path, mimetype=mimetype, download_name=sample_path.name)


@app.route("/api/analyze", methods=["POST"])
def api_analyze():
    try:
        params = _extract_params()
        use_sample = request.form.get("use_sample", "").strip().lower() in {"1", "true", "yes"}
        sample_name = request.form.get("sample_name", "").strip() or None

        if use_sample or sample_name:
            sample_path = resolve_sample_path(sample_name)
            if sample_path is None or not sample_path.exists():
                raise CoinDetectionError(
                    f"Gambar contoh '{sample_name or DEFAULT_SAMPLE_NAME}' tidak tersedia di server.",
                    status_code=404,
                    error_code="sample_missing",
                )
            raw_bytes = sample_path.read_bytes()
            filename = sample_path.name
        else:
            file = request.files.get("image") or request.files.get("file")
            if file is None or not file.filename:
                raise CoinDetectionError(
                    "Belum ada gambar yang dipilih. Unggah file JPG, JPEG, atau PNG terlebih dahulu.",
                    status_code=400,
                    error_code="missing_file",
                )

            suffix = Path(file.filename).suffix.lower()
            if suffix not in ALLOWED_EXTENSIONS:
                raise CoinDetectionError(
                    f"Format file '{suffix or 'unknown'}' tidak didukung. Gunakan JPG, JPEG, atau PNG.",
                    status_code=400,
                    error_code="unsupported_format",
                )

            raw_bytes = file.read()
            filename = Path(file.filename).name

        image_bgr = decode_image_bytes(raw_bytes)
        result = analyze_coin_image(image_bgr, filename=filename, params=params)
        return jsonify(result), 200

    except CoinDetectionError as exc:
        payload: dict[str, Any] = {
            "ok": False,
            "error_code": exc.error_code,
            "error": exc.message,
        }
        if exc.diagnostics:
            payload["diagnostics"] = exc.diagnostics
        return jsonify(payload), exc.status_code

    except Exception as exc:  # pragma: no cover - defensive fallback
        return (
            jsonify(
                {
                    "ok": False,
                    "error_code": "server_error",
                    "error": f"Terjadi kesalahan internal saat memproses gambar: {exc}",
                }
            ),
            500,
        )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)


