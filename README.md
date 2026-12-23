# KOIN.px — Pixel-Art Coin Detection & Feature Extraction Web App

Aplikasi web deteksi, penghitungan, dan ekstraksi ciri koin otomatis berbasis **Python (Flask) + OpenCV** dengan antarmuka **retro pixel-art bertema koin emas**.

Seluruh alur pemrosesan OpenCV dipertahankan persis seperti script asli [`deteksi_koin.py`](./deteksi_koin.py).

## Fitur Utama

- **Upload fleksibel**: Drag-and-drop atau file picker (`JPG`, `JPEG`, `PNG`, maks 12 MB) + tombol **Try Sample Coin Image**.
- **Panel Parameter Collapsible (`Params`)**:
  - `Min Contour Area` (default `300 px²`)
  - `Morphology Kernel Size` (default `5×5`)
  - `Gaussian Blur Kernel` (default `5×5`)
  - `Row Sort Band` (default `50 px`)
- **Alur OpenCV Lengkap (identik dengan `deteksi_koin.py`)**:
  1. Resize citra input ke **600×600 px**
  2. Konversi **Grayscale** + **Gaussian Blur**
  3. Segmentasi **Otsu Thresholding** (koin putih = `255`, background hitam = `0`, auto-invert bila tepi mayoritas putih)
  4. **Morfologi Opening** (Erosi → Dilasi) & **Closing** (Dilasi → Erosi) dengan kernel `5×5`
  5. Deteksi multi-kontur **`RETR_EXTERNAL`**, filter noise (`area > min_area`), urutkan atas-ke-bawah lalu kiri-ke-kanan, gambar kontur hijau & label `#1, #2, ...` merah
  6. Ekstraksi ciri per koin & rata-rata: **Mean R/G/B**, **Area (px²)**, **Perimeter (px)**, **Aspect Ratio (w/h)**, **Circularity (`4πA / P²`)**
- **Tampilan Hasil Interaktif**:
  - 5 pixel stat cards di atas (`Total Coins`, `Avg Area`, `Avg Circularity`, `Avg Aspect Ratio`, `Image Size 600×600 px`)
  - Grid **2×3 interaktif** (6 panel sesuai `deteksi_koin.py`) dengan fitur **click-to-zoom/inspect**, navigasi keyboard (`←` / `→` / `Esc`), dan download PNG
  - Tabel detail per koin (filter `#n`, sorting kolom, swatch warna RGB, bar circularity, bounding box) + export **CSV** & **JSON**
- **Error handling diagnostik**: Jika koin tidak terdeteksi (`0` kontur lolos filter), backend tetap mengembalikan gambar tahap 1–4 agar Anda dapat menyesuaikan parameter langsung.

## Struktur Proyek

```text
deteksi koin/
├── deteksi_koin.py              # Script asli OpenCV (tetap utuh)
├── coin_pipeline.py             # Modul OpenCV reusable (alur identik)
├── app.py                       # Server Flask & endpoint API
├── requirements.txt             # Daftar dependensi Python
├── sample_images/
│   └── koin2.jpeg..koin18.jpeg  # 17 foto koin asli (default: koin4.jpeg)
├── templates/
│   └── index.html               # Halaman utama web app
└── static/
    ├── assets/
    │   └── coin_mascot.png      # Maskot koin bintang pixel-art transparan
    ├── css/
    │   └── style.css            # Tema retro pixel-art koin emas
    └── js/
        └── app.js               # Logika upload, /api/analyze, zoom modal & export
```

## Cara Menjalankan

1. Clone repository dan masuk ke folder proyek:
   ```bash
   git clone [https://github.com/Mirzakerenn/coin-detection.git](https://github.com/Mirzakerenn/coin-detection.git) cd coin-detection
   ```
2. (Opsional) Install dependensi jika belum terpasang:
   ```bash
   pip install -r requirements.txt
   ```
3. Jalankan server Flask:
   ```bash
   python app.py
   ```
4. Buka browser di:
   ```
   http://127.0.0.1:5000
   ```

## Endpoint API

- `GET /api/health` — Status server dan ketersediaan gambar contoh.
- `GET /api/samples` — Daftar seluruh foto contoh koin asli di `sample_images/`.
- `GET /api/sample-image` / `GET /api/sample-image/<filename>` — Mengembalikan foto contoh koin (default `koin4.jpeg`).
- `POST /api/analyze` — Menerima `multipart/form-data`:
  - `image` (file `.jpg`/`.jpeg`/`.png`) **atau** `use_sample=true` (opsional `sample_name=koin8.jpeg`)
  - Parameter opsional: `min_area` (default `300`), `kernel_size` (default `5`), `blur_size` (default `5`), `row_band` (default `50`)
  - Mengembalikan JSON berisi `summary`, `coins`, `metadata`, `params`, dan gambar pipeline base64 (`original_rgb`, `preprocessing`, `otsu`, `morphology`, `contours`).
