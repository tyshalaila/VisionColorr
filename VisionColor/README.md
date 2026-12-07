# VisionColor

Website skrining persepsi warna berbasis **Computer Vision** dan **Machine Learning**.
Stack: Flask · HTML/CSS/JavaScript · OpenCV · NumPy · Pandas · scikit-learn · Chart.js · SQLite.

> **Skrining edukatif, bukan diagnosis medis.** Hasil bergantung pada layar, cahaya, dan kondisi pengguna.

## Menjalankan di VS Code

```bash
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python backend/app.py
```

Buka **http://127.0.0.1:5000** (Flask menyajikan frontend dan API sekaligus).
Di VS Code juga bisa lewat *Run and Debug → "VisionColor: jalankan server"*.
Jangan membuka `index.html` lewat Live Server/`file://`: tes tetap tampil, tetapi analisis butuh server Flask.

Uji: `pip install -r requirements-dev.txt && python -m pytest backend/tests` (41 tes).

## Fitur

| Halaman | Isi |
|---|---|
| `index.html` | Landing page (desain asli dipertahankan, fitur ditautkan) |
| `tes.html` | Tes Ishihara 6 plate, waktu respons, hasil + analisis server, kirim data dengan persetujuan |
| `riwayat.html` | Riwayat lokal + grafik, data di server, hapus data |
| `dashboard.html` | Agregasi dari SQLite, grafik Chart.js, status & evaluasi ML, panel peneliti |
| `cv-lab.html` | Profil CV tiap plate, simulasi, grafik Lab/RGB, analisis gambar unggahan, metodologi |
| `hue.html` | Hue Arrangement **eksperimental** (bukan D-15 klinis) |
| `edukasi.html` | Edukasi, simulator buta warna (slider severity, gambar sendiri), FAQ |
| `alat-warna.html` | Color picker (RGB/HSV/CIELAB/LCh) dan perbandingan warna (ΔE76/94/2000 + simulasi) |

## Arsitektur & pembagian fungsi

```
backend/
  app.py                  Flask: statis + API
  config.py               path, bank plate & kunci, ambang ML
  database.py             SQLite + migrasi ringan
  build_plate_profiles.py bangun profil CV semua plate  -> dataset/plate_profiles.json, ishihara_features.csv, frontend/assets/generated/
  utils/
    color_science.py      sRGB/XYZ/CIELAB, ΔE76/94/2000, simulasi CVD (Machado 2009)
    segmentation.py       muat plate (alpha-aware), mask stimulus
    plate_profile.py      CV pada GAMBAR: figure-ground tanpa label, kontras, retensi simulasi
    response_analysis.py  analisis JAWABAN peserta (tidak membaca piksel)
    hue_test.py           Hue Arrangement
    image_lab.py          analisis gambar unggahan
    color_analysis.py     fungsi analisis asli (dipertahankan)
  ml/features.py, pipeline.py   fitur respons + KNN/SVM/RF nested CV
  train_models.py, import_labels.py, prepare_ml_dataset.py, build_participant_dataset.py, check_dataset.py, visualize_features.py
  tests/                  pytest
frontend/                 HTML, style.css (asli), pages.css, js/, assets/
dataset/ models/ reports/ label referensi, model, laporan
legacy/                   proyek ColorSense sebelumnya & script.js lama (arsip)
```

**CV dan analisis respons sengaja dipisah.** CV hanya menjawab *seperti apa plate ini secara fisik* (identik untuk siapa pun).
Analisis respons hanya menjawab *apa yang dijawab peserta*. Satu-satunya jembatan: `screening_strength` plate
(dari CV) dipakai untuk menafsirkan pola jawaban, misalnya salah di plate kontrol tetapi benar di plate sulit
ditandai sebagai pola tidak konsisten. Fitur CV per plate **tidak** dimasukkan ke model ML karena nilainya konstan
untuk semua peserta (tidak informatif dan menyesatkan).

## Hasil audit project awal

Yang dipertahankan: seluruh landing page dan animasinya, enam gambar Ishihara, database SQLite beserta datanya
(skema hanya ditambah kolom), endpoint `/api/submit-test`, skrip dataset, dan proyek ColorSense (di `legacy/`).

Masalah yang ditemukan dan diperbaiki:

1. **Segmentasi mengabaikan alpha.** Lima plate adalah PNG RGBA; area transparan menyimpan RGB sisa yang tidak pernah
   dilihat peserta. Pada `Ishihara_74` ±51% piksel transparan, sehingga "94% area berwarna" adalah artefak. Kini alpha dipakai
   sebagai mask; plate tanpa alpha (`Ishihara_96`) memakai deteksi latar di CIELAB.
2. **Ambang HSV tetap** membuang titik abu-abu di `Ishihara_42`. Diganti pendekatan di atas.
3. **Fitur beda resolusi** (262k–2M piksel). Kini semua dianalisis di 480 px.
4. **Fitur CV konstan per plate** digabung ke tiap baris respons (tanpa informasi). Dipisah secara metodologis.
5. **Tidak ada label dan tidak ada model ML.** Ditambah pipeline yang jujur (lihat bawah).
6. **Font tidak cocok:** CSS memakai Fraunces/DM Sans/Manrope tetapi HTML memuat Outfit/Plus Jakarta Sans, sehingga judul jatuh ke font serif cadangan. Kini Outfit + Plus Jakarta Sans dimuat lokal (tanpa internet).
7. Teks 7–9 px (footer, label) dinaikkan agar terbaca.
8. **Path backend relatif** (`backend/dataset/...`) hanya jalan dari root. Kini berbasis `config.py`.
9. URL API di-*hardcode* dan penilaian di klien. Kini penilaian ulang di server; kunci tidak dipercayakan ke klien.
10. `window.confirm` untuk persetujuan diganti kotak persetujuan yang jelas; ditambah fitur hapus data.
11. Skrip hasil lama diarsipkan di `backend/dataset/legacy/` (CSV versi 1).

## Computer Vision pada stimulus

Alur: muat dengan alpha → resize 480 px → bilateral filter → CIELAB → k-means (k=2–4) dan pilih klaster
dengan **koherensi spasial** tertinggi sebagai figure → ΔE2000 figure–ground → simulasi CVD pada piksel yang sama →
**retensi kontras** (ΔE00 setelah simulasi ÷ ΔE00 asli) → pemisahan oleh kecerahan saja (AUC).

Temuan pada enam plate: semuanya menguji sumbu **merah–hijau** (retensi tritan ≥ ~100%).
`Ishihara_12` tetap terbaca pada simulasi (berperilaku seperti plate kontrol). `Ishihara_27` punya isyarat kecerahan
(keterpisahan L* 0,87), jadi kurang ideal sebagai penguji. Angka tersembunyi pada keenam plate terpulihkan secara
visual tanpa label; **diperiksa secara visual, tidak ada akurasi segmentasi yang dilaporkan.**

## Machine Learning

KNN, SVM (RBF), dan Random Forest dibandingkan lewat **nested CV** (`StratifiedGroupKFold` per `participant_id`;
imputer & scaler di dalam fold), dengan pembanding wajib: kelas mayoritas dan aturan skor (`n_correct < 5`).

**Status saat ini: tidak ada akurasi yang dilaporkan.** Database hanya berisi 2 tes uji tanpa label klinis. Label wajib
berasal dari pemeriksaan independen (bukan skor website); ambang minimal 30 peserta berlabel dan 8 per kelas
(`backend/config.py`). Saat data cukup:

```bash
python backend/prepare_ml_dataset.py                       # template label
python backend/import_labels.py dataset/labeled_participants.csv
python backend/train_models.py                              # atau tombol di Dashboard (kunci admin)
```

Dashboard otomatis menampilkan hasil. Kunci admin default `visioncolor-dev`; ubah dengan environment variable
`VISIONCOLOR_ADMIN_KEY`. Tes ML di `backend/tests` memakai data sintetis hanya untuk menguji mekanika kode
(tidak pernah disimpan atau ditampilkan).

## Batasan yang perlu dinyatakan saat presentasi

- Enam plate ≠ tes klinis; hanya sumbu merah–hijau; **jenis (protan/deutan) dan tingkat tidak dapat ditentukan**.
- Ambang kategori (5–6 / 3–4 / ≤2 benar) adalah heuristik, belum divalidasi klinis.
- **HRR tidak dibuat**: plate berlisensi, tidak tersedia. **Hue Arrangement** dibuat sebagai tes eksperimental dengan
  deret warna CIELAB sendiri di layar tak terkalibrasi; bukan Farnsworth D-15/FM-100.
- Simulasi CVD adalah model (Machado 2009); severity < 100% adalah interpolasi linear (pendekatan).
- Asal-usul enam plate belum diverifikasi sebagai plate Ishihara resmi; kunci jawaban mengikuti proyek.
- Prevalensi 8% pria / 0,5% wanita dikutip dari Colour Blind Awareness untuk keturunan Eropa Utara.

## API ringkas

`GET /api/health` · `GET /api/plate-profiles` · `POST /api/analyze` · `POST /api/submit-test` ·
`GET /api/history/<id>` · `DELETE /api/participant/<id>` · `GET /api/dashboard` · `GET /api/ml/status` ·
`POST /api/color/info|compare` · `GET /api/hue/caps` · `POST /api/hue/analyze` · `POST /api/lab/analyze-image` ·
admin (header `X-Admin-Key`): `/api/admin/submissions|labels|train`.
