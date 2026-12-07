# dataset/ — label referensi dari peneliti

Taruh di sini CSV berisi label dari pemeriksaan **independen** (dokter mata, anomaloskop,
Ishihara 38 plate oleh pemeriksa, dst.). Buat templatnya dengan:

    python backend/prepare_ml_dataset.py      # -> dataset/labeled_participants_template.csv

Isi `reference_label` (normal, protan, deutan, tritan, merah_hijau, defisiensi, total) dan
`label_source`, simpan sebagai `labeled_participants.csv`, lalu:

    python backend/import_labels.py dataset/labeled_participants.csv
    python backend/train_models.py

Sumber `visioncolor`, `website`, `rule`, `auto`, atau `model` ditolak karena menyebabkan kebocoran label.
