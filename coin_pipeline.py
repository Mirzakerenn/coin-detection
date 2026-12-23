"""OpenCV coin detection, counting, and feature extraction pipeline.

Preserves the exact processing flow from `deteksi_koin.py`:
1. Resize input image to 600x600 px
2. Convert to Grayscale and apply Gaussian Blur
3. Segment with Otsu Thresholding (coins white = 255, background black = 0)
4. Apply Morphological Opening & Closing (default 5x5 kernel)
5. Detect external contours (RETR_EXTERNAL), filter noise by minimum area,
   sort top-to-bottom / left-to-right, and draw green contours + red labels
6. Extract per-coin & averaged RGB color and shape features
"""

from __future__ import annotations

import base64
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np

RESIZE_DIM = (600, 600)
DEFAULT_MIN_AREA = 300
DEFAULT_KERNEL_SIZE = 5
DEFAULT_BLUR_SIZE = 5
DEFAULT_ROW_BAND = 50


class CoinDetectionError(Exception):
    """Raised when an image is invalid or no coins are detected."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 422,
        error_code: str = "detection_error",
        diagnostics: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.diagnostics = diagnostics or {}


@dataclass(frozen=True)
class PipelineParams:
    min_area: int = DEFAULT_MIN_AREA
    kernel_size: int = DEFAULT_KERNEL_SIZE
    blur_size: int = DEFAULT_BLUR_SIZE
    row_band: int = DEFAULT_ROW_BAND


def _encode_png_data_url(image: np.ndarray) -> str:
    success, buffer = cv2.imencode(".png", image)
    if not success:
        raise CoinDetectionError(
            "Gagal mengodekan citra hasil pemrosesan.",
            status_code=500,
            error_code="encode_failed",
        )
    encoded = base64.b64encode(buffer.tobytes()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def decode_image_bytes(raw_bytes: bytes) -> np.ndarray:
    """Decode uploaded raw image bytes into an OpenCV BGR image."""
    if not raw_bytes:
        raise CoinDetectionError(
            "File gambar kosong. Pilih file JPG, JPEG, atau PNG yang valid.",
            status_code=400,
            error_code="empty_file",
        )

    np_arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise CoinDetectionError(
            "File tidak dapat dibaca sebagai gambar valid. Pastikan format JPG/JPEG/PNG tidak rusak.",
            status_code=400,
            error_code="invalid_image",
        )
    return image


def validate_params(
    *,
    min_area: int = DEFAULT_MIN_AREA,
    kernel_size: int = DEFAULT_KERNEL_SIZE,
    blur_size: int = DEFAULT_BLUR_SIZE,
    row_band: int = DEFAULT_ROW_BAND,
) -> PipelineParams:
    """Validate optional pipeline parameters while preserving safe defaults."""
    if not (10 <= min_area <= 50000):
        raise CoinDetectionError(
            "Parameter min_area harus berada di antara 10 dan 50000 px².",
            status_code=400,
            error_code="invalid_param",
        )

    if kernel_size < 1 or kernel_size > 21 or kernel_size % 2 == 0:
        raise CoinDetectionError(
            "Parameter kernel_size harus bilangan ganjil antara 1 dan 21 (mis. 3, 5, 7, 9).",
            status_code=400,
            error_code="invalid_param",
        )

    if blur_size < 1 or blur_size > 21 or blur_size % 2 == 0:
        raise CoinDetectionError(
            "Parameter blur_size harus bilangan ganjil antara 1 dan 21 (mis. 3, 5, 7).",
            status_code=400,
            error_code="invalid_param",
        )

    if not (10 <= row_band <= 300):
        raise CoinDetectionError(
            "Parameter row_band harus berada di antara 10 dan 300 px.",
            status_code=400,
            error_code="invalid_param",
        )

    return PipelineParams(
        min_area=min_area,
        kernel_size=kernel_size,
        blur_size=blur_size,
        row_band=row_band,
    )


def analyze_coin_image(
    image_bgr: np.ndarray,
    *,
    filename: str = "uploaded_image",
    params: PipelineParams | None = None,
) -> dict[str, Any]:
    """Run the full coin detection & feature extraction pipeline."""
    cfg = params or PipelineParams()
    orig_h, orig_w = image_bgr.shape[:2]

    # ==================================================
    # 1. PREPROCESSING
    # Resize to 600x600 px, convert to grayscale, and Gaussian blur.
    # ==================================================
    image = cv2.resize(image_bgr, RESIZE_DIM)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (cfg.blur_size, cfg.blur_size), 0)

    # ==================================================
    # 2. SEGMENTATION (OTSU THRESHOLDING)
    # ==================================================
    otsu_threshold, mask_otsu = cv2.threshold(
        blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
    )

    # Ensure background is black (0) and foreground coins are white (255)
    tepi = np.concatenate(
        [mask_otsu[0, :], mask_otsu[-1, :], mask_otsu[:, 0], mask_otsu[:, -1]]
    )
    mask_inverted = bool(np.mean(tepi == 255) > 0.5)
    if mask_inverted:
        mask_otsu = cv2.bitwise_not(mask_otsu)

    # ==================================================
    # 3. MORPHOLOGY (OPENING & CLOSING)
    # ==================================================
    kernel = np.ones((cfg.kernel_size, cfg.kernel_size), np.uint8)
    mask_opening = cv2.morphologyEx(mask_otsu, cv2.MORPH_OPEN, kernel)
    mask_morfologi = cv2.morphologyEx(mask_opening, cv2.MORPH_CLOSE, kernel)

    # ==================================================
    # 4. MULTI-CONTOUR DETECTION
    # ==================================================
    contours, _ = cv2.findContours(
        mask_morfologi, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )

    raw_contour_count = len(contours)
    kontur_koin = [c for c in contours if cv2.contourArea(c) > cfg.min_area]
    filtered_noise_count = raw_contour_count - len(kontur_koin)

    # Encode intermediate images (reused in both success & diagnostic error responses)
    pipeline_images = {
        "original_rgb": _encode_png_data_url(image),
        "preprocessing": _encode_png_data_url(blur),
        "otsu": _encode_png_data_url(mask_otsu),
        "morphology": _encode_png_data_url(mask_morfologi),
    }

    if len(kontur_koin) == 0:
        raise CoinDetectionError(
            "Objek koin tidak ditemukan. Coba turunkan Min Area atau ubah ukuran Kernel Morfologi, "
            "dan pastikan koin memiliki kontras jelas terhadap latar belakang.",
            status_code=422,
            error_code="no_coins_found",
            diagnostics={
                "filename": filename,
                "original_size": {"width": orig_w, "height": orig_h},
                "resized_size": {"width": RESIZE_DIM[0], "height": RESIZE_DIM[1]},
                "params": {
                    "min_area": cfg.min_area,
                    "kernel_size": cfg.kernel_size,
                    "blur_size": cfg.blur_size,
                    "row_band": cfg.row_band,
                },
                "metadata": {
                    "otsu_threshold": round(float(otsu_threshold), 2),
                    "mask_inverted": mask_inverted,
                    "raw_contours": raw_contour_count,
                    "filtered_noise": filtered_noise_count,
                },
                "images": pipeline_images,
            },
        )

    # Sort coins top-to-bottom (grouped by row_band), then left-to-right
    kontur_koin = sorted(
        kontur_koin,
        key=lambda c: (cv2.boundingRect(c)[1] // cfg.row_band, cv2.boundingRect(c)[0]),
    )
    total_koin = len(kontur_koin)

    # ==================================================
    # 5. FEATURE EXTRACTION (COLOR & SHAPE)
    # ==================================================
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    hasil_kontur = image.copy()

    list_r: list[float] = []
    list_g: list[float] = []
    list_b: list[float] = []
    list_area: list[float] = []
    list_perimeter: list[float] = []
    list_aspect: list[float] = []
    list_circ: list[float] = []
    coins: list[dict[str, Any]] = []

    for idx, kontur in enumerate(kontur_koin, start=1):
        mask_individu = np.zeros(gray.shape, dtype=np.uint8)
        cv2.drawContours(mask_individu, [kontur], -1, 255, -1)

        # Color features (RGB)
        piksel_objek = rgb[mask_individu == 255]
        mean_r_i = float(np.mean(piksel_objek[:, 0]))
        mean_g_i = float(np.mean(piksel_objek[:, 1]))
        mean_b_i = float(np.mean(piksel_objek[:, 2]))

        # Shape features
        area = float(cv2.contourArea(kontur))
        perimeter = float(cv2.arcLength(kontur, True))
        x, y, w, h = cv2.boundingRect(kontur)
        aspect_ratio = float(w / h) if h > 0 else 0.0
        circularity = (
            float((4.0 * np.pi * area) / (perimeter ** 2)) if perimeter > 0 else 0.0
        )

        list_r.append(mean_r_i)
        list_g.append(mean_g_i)
        list_b.append(mean_b_i)
        list_area.append(area)
        list_perimeter.append(perimeter)
        list_aspect.append(aspect_ratio)
        list_circ.append(circularity)

        # Draw green contour & legible red numbered label (#1, #2, ...) matching deteksi_koin.py
        cv2.drawContours(hasil_kontur, [kontur], -1, (0, 255, 0), 2)
        label_text = f"#{idx}"
        font_scale = 0.62
        (tw, th), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, font_scale, 2)
        tx = x + (w - tw) // 2
        ty = y + (h + th) // 2
        cv2.putText(
            hasil_kontur,
            label_text,
            (tx, ty),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (255, 255, 255),
            4,
            cv2.LINE_AA,
        )
        cv2.putText(
            hasil_kontur,
            label_text,
            (tx, ty),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (0, 0, 255),
            2,
            cv2.LINE_AA,
        )

        hex_color = f"#{int(round(mean_r_i)):02x}{int(round(mean_g_i)):02x}{int(round(mean_b_i)):02x}"
        coins.append(
            {
                "id": idx,
                "label": f"#{idx}",
                "area": round(area, 1),
                "perimeter": round(perimeter, 1),
                "aspect_ratio": round(aspect_ratio, 3),
                "circularity": round(circularity, 3),
                "mean_r": round(mean_r_i, 1),
                "mean_g": round(mean_g_i, 1),
                "mean_b": round(mean_b_i, 1),
                "hex_color": hex_color,
                "bbox": {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
            }
        )

    pipeline_images["contours"] = _encode_png_data_url(hasil_kontur)

    summary = {
        "total_coins": total_koin,
        "image_size": "600×600 px",
        "width": RESIZE_DIM[0],
        "height": RESIZE_DIM[1],
        "mean_r": round(float(np.mean(list_r)), 1),
        "mean_g": round(float(np.mean(list_g)), 1),
        "mean_b": round(float(np.mean(list_b)), 1),
        "mean_hex": (
            f"#{int(round(float(np.mean(list_r)))):02x}"
            f"{int(round(float(np.mean(list_g)))):02x}"
            f"{int(round(float(np.mean(list_b)))):02x}"
        ),
        "mean_area": round(float(np.mean(list_area)), 1),
        "total_area": round(float(np.sum(list_area)), 1),
        "mean_perimeter": round(float(np.mean(list_perimeter)), 1),
        "mean_aspect_ratio": round(float(np.mean(list_aspect)), 3),
        "mean_circularity": round(float(np.mean(list_circ)), 3),
    }

    return {
        "ok": True,
        "filename": filename,
        "original_size": {"width": orig_w, "height": orig_h},
        "resized_size": {"width": RESIZE_DIM[0], "height": RESIZE_DIM[1]},
        "params": {
            "min_area": cfg.min_area,
            "kernel_size": cfg.kernel_size,
            "blur_size": cfg.blur_size,
            "row_band": cfg.row_band,
        },
        "metadata": {
            "otsu_threshold": round(float(otsu_threshold), 2),
            "mask_inverted": mask_inverted,
            "raw_contours": raw_contour_count,
            "filtered_noise": filtered_noise_count,
        },
        "summary": summary,
        "coins": coins,
        "images": pipeline_images,
    }
