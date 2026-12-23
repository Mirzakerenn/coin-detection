import cv2
import numpy as np
import matplotlib.pyplot as plt

# ==================================================
# 1. INPUT CITRA
# Ganti nama file sesuai gambar yang akan diuji (misal: koin4.jpeg atau koin8.jpeg)
# ==================================================
IMAGE_PATH = "foto_koin/koin4.jpeg"

# ==================================================
# 2. PREPROCESSING
# Resize, ubah ke grayscale, dan kurangi noise.
# ==================================================
image = cv2.imread(IMAGE_PATH)

if image is None:
    raise FileNotFoundError(
        f"Gambar '{IMAGE_PATH}' tidak ditemukan. "
        "Pastikan file .py berada di dalam folder 'foto_koin'."
    )

image = cv2.resize(image, (600, 600))
gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
blur = cv2.GaussianBlur(gray, (5, 5), 0)

# ==================================================
# 3. SEGMENTASI (OTSU THRESHOLDING)
# Otsu Thresholding memisahkan objek koin dan background secara otomatis.
# ==================================================
_, mask_otsu = cv2.threshold(
    blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
)

# Pastikan background bernilai hitam (0) dan koin putih (255)
tepi = np.concatenate([
    mask_otsu[0, :], mask_otsu[-1, :], mask_otsu[:, 0], mask_otsu[:, -1]
])

if np.mean(tepi == 255) > 0.5:
    mask_otsu = cv2.bitwise_not(mask_otsu)

# ==================================================
# 4. MORFOLOGI (OPENING & CLOSING)
# Opening mengurangi noise di luar objek, closing menutup lubang di dalam koin.
# ==================================================
kernel = np.ones((5, 5), np.uint8)
mask_opening = cv2.morphologyEx(mask_otsu, cv2.MORPH_OPEN, kernel)
mask_morfologi = cv2.morphologyEx(mask_opening, cv2.MORPH_CLOSE, kernel)

# ==================================================
# 5. DETEKSI MULTI-KONTUR
# ==================================================
contours, _ = cv2.findContours(
    mask_morfologi, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
)

# Filter kontur kecil (noise) agar hanya koin yang terhitung
MIN_AREA = 300
kontur_koin = [c for c in contours if cv2.contourArea(c) > MIN_AREA]

if len(kontur_koin) == 0:
    raise ValueError("Objek koin tidak ditemukan. Coba periksa threshold/segmentasi.")

# Urutkan koin dari atas ke bawah, lalu kiri ke kanan
kontur_koin = sorted(
    kontur_koin,
    key=lambda c: (cv2.boundingRect(c)[1] // 50, cv2.boundingRect(c)[0])
)

total_koin = len(kontur_koin)

# ==================================================
# 6. EKSTRAKSI CIRI WARNA & BENTUK (RATA-RATA KESELURUHAN)
# ==================================================
rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
mask_semua_koin = np.zeros(gray.shape, dtype=np.uint8)
hasil_kontur = image.copy()

list_r, list_g, list_b = [], [], []
list_area, list_perimeter, list_aspect, list_circ = [], [], [], []

for idx, kontur in enumerate(kontur_koin, start=1):
    mask_individu = np.zeros(gray.shape, dtype=np.uint8)
    cv2.drawContours(mask_individu, [kontur], -1, 255, -1)
    cv2.drawContours(mask_semua_koin, [kontur], -1, 255, -1)

    # Ekstraksi Ciri Warna (RGB)
    piksel_objek = rgb[mask_individu == 255]
    list_r.append(np.mean(piksel_objek[:, 0]))
    list_g.append(np.mean(piksel_objek[:, 1]))
    list_b.append(np.mean(piksel_objek[:, 2]))

    # Ekstraksi Ciri Bentuk
    area = cv2.contourArea(kontur)
    perimeter = cv2.arcLength(kontur, True)
    x, y, w, h = cv2.boundingRect(kontur)
    aspect_ratio = w / h if h > 0 else 0
    circularity = (4 * np.pi * area) / (perimeter ** 2) if perimeter > 0 else 0

    list_area.append(area)
    list_perimeter.append(perimeter)
    list_aspect.append(aspect_ratio)
    list_circ.append(circularity)

    # Gambar kontur hijau & label nomor (#1, #2, ...)
    cv2.drawContours(hasil_kontur, [kontur], -1, (0, 255, 0), 2)
    cv2.putText(
        hasil_kontur,
        f"#{idx}",
        (x + w // 4, y + h // 2 + 5),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (0, 0, 255),
        2
    )

mean_r = np.mean(list_r)
mean_g = np.mean(list_g)
mean_b = np.mean(list_b)
mean_area = np.mean(list_area)
mean_perimeter = np.mean(list_perimeter)
mean_aspect = np.mean(list_aspect)
mean_circ = np.mean(list_circ)

# ==================================================
# 7. TAMPILKAN HASIL DI TERMINAL & SIMPAN GAMBAR
# ==================================================
print("\n==========================================")
print("   HASIL DETEKSI & EKSTRAKSI CIRI KOIN")
print("==========================================")
print(f"File Input           : {IMAGE_PATH}")
print(f"Total Koin Terdeteksi: {total_koin} koin")
print("------------------------------------------")
print(f"Rata-rata Mean R     : {mean_r:.1f}")
print(f"Rata-rata Mean G     : {mean_g:.1f}")
print(f"Rata-rata Mean B     : {mean_b:.1f}")
print(f"Rata-rata Area       : {mean_area:.0f} piksel^2")
print(f"Rata-rata Perimeter  : {mean_perimeter:.1f} piksel")
print(f"Rata-rata Aspect R.  : {mean_aspect:.2f}")
print(f"Rata-rata Circular.  : {mean_circ:.2f}")
print("==========================================\n")

# Simpan semua tahapan gambar
cv2.imwrite("01_preprocessing_gray.jpg", gray)
cv2.imwrite("02_segmentasi_otsu_thresholding.png", mask_otsu)
cv2.imwrite("03_morfologi_mask.png", mask_morfologi)
cv2.imwrite("04_hasil_kontur.jpg", hasil_kontur)

# ==================================================
# 8. VISUALISASI DALAM SATU FIGURE (GRID 2x3)
# ==================================================
hasil_kontur_rgb = cv2.cvtColor(hasil_kontur, cv2.COLOR_BGR2RGB)

fig, axes = plt.subplots(2, 3, figsize=(15, 9))
fig.suptitle(
    f"Deteksi & Ekstraksi Ciri Objek Koin ({IMAGE_PATH})\nTotal Terdeteksi: {total_koin} Koin",
    fontsize=15,
    fontweight="bold"
)

# Panel 1: Citra Asli
axes[0, 0].imshow(rgb)
axes[0, 0].set_title("1. Citra Asli (RGB)", fontsize=11, fontweight="bold")
axes[0, 0].axis("off")

# Panel 2: Preprocessing (Grayscale + Blur)
axes[0, 1].imshow(blur, cmap="gray")
axes[0, 1].set_title("2. Preprocessing (Grayscale + Blur)", fontsize=11, fontweight="bold")
axes[0, 1].axis("off")

# Panel 3: Segmentasi Otsu Thresholding
axes[0, 2].imshow(mask_otsu, cmap="gray")
axes[0, 2].set_title("3. Segmentasi (Otsu Thresholding)", fontsize=11, fontweight="bold")
axes[0, 2].axis("off")

# Panel 4: Hasil Morfologi (Opening & Closing)
axes[1, 0].imshow(mask_morfologi, cmap="gray")
axes[1, 0].set_title("4. Morfologi (Opening + Closing)", fontsize=11, fontweight="bold")
axes[1, 0].axis("off")

# Panel 5: Hasil Akhir Kontur & Penomoran
axes[1, 1].imshow(hasil_kontur_rgb)
axes[1, 1].set_title(f"5. Hasil Deteksi ({total_koin} Koin Terdeteksi)", fontsize=11, fontweight="bold", color="darkgreen")
axes[1, 1].axis("off")

# Panel 6: Kotak Ringkasan Metrik Ciri
axes[1, 2].axis("off")
ringkasan_panel = (
    "RINGKASAN EKSTRAKSI CIRI\n"
    "(Rata-Rata Seluruh Koin)\n"
    "──────────────────────────\n"
    f"Resize      : 600x600 px Koin\n"
    f"Total Objek   : {total_koin} Koin\n\n"
    f"Mean Red (R)  : {mean_r:.1f}\n"
    f"Mean Green (G): {mean_g:.1f}\n"
    f"Mean Blue (B) : {mean_b:.1f}\n\n"
    f"Area          : {mean_area:.0f} px²\n"
    f"Perimeter     : {mean_perimeter:.1f} px\n"
    f"Aspect Ratio  : {mean_aspect:.2f}\n"
    f"Circularity   : {mean_circ:.2f}"
)
axes[1, 2].text(
    0.5, 0.5, ringkasan_panel,
    ha="center", va="center",
    fontsize=11, family="monospace",
    bbox=dict(boxstyle="round,pad=0.8", facecolor="#f0f4f8", edgecolor="#4a777a", linewidth=1.5)
)

plt.tight_layout(rect=[0, 0.02, 1, 0.92])
plt.show()