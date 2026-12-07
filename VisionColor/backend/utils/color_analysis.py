
import cv2
import numpy as np


def analyze_image(image_path):
    image = cv2.imread(str(image_path))

    if image is None:
        raise FileNotFoundError(f"Gambar tidak ditemukan: {image_path}")

    # Konversi warna
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)

    # Statistik RGB
    rgb_mean = np.mean(rgb, axis=(0, 1))
    rgb_std = np.std(rgb, axis=(0, 1))

    # Konversi OpenCV Lab ke skala CIELAB standar
    lab_float = lab.astype(np.float32)
    lab_float[:, :, 0] *= 100 / 255
    lab_float[:, :, 1] -= 128
    lab_float[:, :, 2] -= 128

    lab_mean = np.mean(lab_float, axis=(0, 1))
    lab_std = np.std(lab_float, axis=(0, 1))

    # Histogram RGB
    histograms = {}

    for index, channel in enumerate(["red", "green", "blue"]):
        histogram = cv2.calcHist(
            [rgb], [index], None, [16], [0, 256]
        )
        histograms[channel] = histogram.flatten().tolist()

    # Clustering warna menggunakan K-Means
    pixels = lab_float.reshape(-1, 3)

    rng = np.random.default_rng(42)
    sample_size = min(20000, len(pixels))
    sample_indices = rng.choice(
        len(pixels), sample_size, replace=False
    )
    samples = pixels[sample_indices].astype(np.float32)

    k = min(5, len(np.unique(samples, axis=0)))

    criteria = (
        cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER,
        100,
        0.2
    )

    _, labels, centers = cv2.kmeans(
        samples,
        k,
        None,
        criteria,
        5,
        cv2.KMEANS_PP_CENTERS
    )

    # Proporsi setiap kelompok warna
    counts = np.bincount(labels.flatten(), minlength=k)
    proportions = counts / sample_size * 100

    color_clusters = []

    for index, center in enumerate(centers):
        color_clusters.append({
            "cluster": index + 1,
            "lab": center.round(2).tolist(),
            "proportion_percent": round(
                float(proportions[index]), 2
            )
        })

    # Jarak warna antarcluster menggunakan Delta E 76
    color_distances = []

    for i in range(k):
        for j in range(i + 1, k):
            delta_e = float(
                np.linalg.norm(centers[i] - centers[j])
            )

            color_distances.append({
                "cluster_1": i + 1,
                "cluster_2": j + 1,
                "delta_e_76": round(delta_e, 2)
            })

    # Analisis area gambar dalam grid 4 x 4
    height, width = lab_float.shape[:2]
    regional_lab = []

    for row in range(4):
        for col in range(4):
            y1 = row * height // 4
            y2 = (row + 1) * height // 4
            x1 = col * width // 4
            x2 = (col + 1) * width // 4

            region = lab_float[y1:y2, x1:x2]
            mean_color = np.mean(region, axis=(0, 1))

            regional_lab.append({
                "row": row + 1,
                "column": col + 1,
                "mean_lab": mean_color.round(2).tolist()
            })

    return {
        "image_size": {
            "width": int(width),
            "height": int(height)
        },
        "rgb_mean": rgb_mean.round(2).tolist(),
        "rgb_std": rgb_std.round(2).tolist(),
        "lab_mean": lab_mean.round(2).tolist(),
        "lab_std": lab_std.round(2).tolist(),
        "histograms": histograms,
        "color_clusters": color_clusters,
        "color_distances": color_distances,
        "regional_lab": regional_lab
    }
