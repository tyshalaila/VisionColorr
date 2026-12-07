// Verify the approved product copy and required section order.
const { chromium } = require('playwright');

const A = [
  'VisionColor',
  'Kenali persepsi warnamu.',
  'VisionColor adalah website interaktif untuk membantu kamu mengeksplorasi kemampuan membedakan warna melalui tes berbasis pola Ishihara serta memahami informasi seputar buta warna.',
  'Mulai Tes',
  'Informasi',
  'Tentang Tes',
  'Tes ini menggunakan pola titik berwarna yang membentuk angka atau bentuk tertentu. Kamu akan diminta melihat pola tersebut dan memilih jawaban yang paling sesuai dengan apa yang kamu lihat.',
  'Cara Kerja',
  'Pastikan layar berada pada kecerahan yang nyaman.',
  'Amati setiap pola yang ditampilkan.',
  'Pilih jawaban yang sesuai dengan apa yang kamu lihat.',
  'Selesaikan seluruh soal untuk melihat ringkasan hasil.',
  'Amati pola berikut dan pilih jawaban yang paling sesuai dengan apa yang kamu lihat. Jika kamu tidak melihat angka atau bentuk tertentu, pilih “Tidak melihat”.',
  'Berikutnya',
  'Sebelumnya',
  'Selesai',
  'Hasil Tes',
  'Tes telah selesai. Berikut ringkasan jawaban yang kamu berikan.',
  'Hasil ini merupakan informasi awal untuk edukasi dan bukan diagnosis medis. Kondisi penglihatan warna hanya dapat dipastikan melalui pemeriksaan oleh tenaga profesional.',
  'Ulangi Tes',
  'Pelajari Informasi Buta Warna',
  'Tentang VisionColor',
  'VisionColor merupakan proyek website interaktif yang dikembangkan untuk membantu pengguna mengenal persepsi warna melalui pola Ishihara dan materi edukasi visual. Proyek ini juga mengeksplorasi penggunaan metode komputasi untuk menganalisis pola jawaban, apabila tersedia data berlabel yang sesuai.',
  'Apakah hasil tes ini merupakan diagnosis?',
  'Tidak. VisionColor hanya memberikan informasi awal dan tidak menggantikan pemeriksaan profesional.',
  'Apakah hasil tes bisa dipengaruhi layar?',
  'Ya. Kecerahan, kualitas layar, dan kondisi pencahayaan dapat memengaruhi tampilan warna.',
  'Apa yang harus dilakukan jika hasilnya mengkhawatirkan?',
  'Konsultasikan dengan dokter mata atau tenaga profesional untuk pemeriksaan lebih lanjut.',
  'Website edukasi untuk eksplorasi persepsi warna.',
  'Hasil tes bukan diagnosis medis.'
];

const B = [
  'Informasi Buta Warna',
  'Pelajari lebih lanjut mengenai pengertian buta warna, jenis-jenisnya, penyebab, opsi penanganan umum, serta coba simulasi perbandingan penglihatan warna.',
  'Kembali ke Beranda',
  'Mulai Tes',
  'Apa Itu Buta Warna?',
  'Buta warna atau defisiensi penglihatan warna adalah kondisi ketika mata memiliki keterbatasan dalam membedakan warna tertentu akibat perbedaan fungsi sel kerucut (cone cells) pada retina. Kondisi ini tidak selalu berarti seseorang hanya melihat warna hitam dan putih.',
  'Simulasi Penglihatan: Normal vs. Buta Warna',
  'Pilih jenis kondisi di bawah ini untuk membandingkan bagaimana spektrum warna terlihat pada penglihatan normal dan simulasi defisiensi penglihatan warna.',
  'Catatan: Simulasi ini bersifat ilustrasi edukatif dan dapat dipengaruhi oleh pengaturan layar perangkat.',
  'Jenis-Jenis Buta Warna',
  '1. Defisiensi Merah-Hijau (Protanomali, Protanopia, Deuteranomali, Deuteranopia): Jenis yang paling umum, membuat penderitanya kesulitan membedakan gradasi warna merah, hijau, kuning, dan cokelat.',
  '2. Defisiensi Biru-Kuning (Tritanomali, Tritanopia): Kondisi yang lebih jarang terjadi, memengaruhi kemampuan membedakan biru dengan hijau serta kuning dengan merah muda atau ungu.',
  '3. Buta Warna Total (Monokromasi / Akromatopsia): Kondisi sangat langka ketika seseorang tidak dapat mengenali warna sama sekali dan melihat dunia dalam skala abu-abu.',
  'Penyebab Buta Warna',
  'Faktor Genetik (Bawaan): Sebagian besar kasus diturunkan melalui kromosom X sejak lahir akibat mutasi gen yang memengaruhi pigmen sel kerucut di retina.',
  'Kondisi Medis Tertentu: Penyakit seperti glaukoma, degenerasi makula, katarak, atau retinopati diabetik dapat memengaruhi persepsi warna.',
  'Efek Samping Obat atau Paparan Zat Kimia: Beberapa jenis obat tertentu atau paparan bahan kimia dapat mengganggu fungsi saraf optik atau retina.',
  'Faktor Penuaan atau Cedera: Perubahan lensa mata seiring bertambahnya usia maupun cedera pada mata atau otak bagian penglihatan.',
  'Penanganan dan Alat Bantu',
  'Saat ini, buta warna akibat faktor genetik belum dapat disembuhkan secara permanen. Namun, terdapat berbagai cara dan alat bantu untuk mendukung aktivitas sehari-hari:',
  'Konsultasi Dokter Mata: Pemeriksaan menyeluruh untuk mengetahui jenis serta penyebab pastinya, terutama jika perubahan penglihatan warna muncul secara tiba-tiba.',
  'Kacamata atau Lensa Kontak Khusus: Lensa dengan filter warna tertentu yang dapat membantu meningkatkan kontras antarwarna pada kondisi defisiensi tertentu.',
  'Teknologi dan Aplikasi Aksesibilitas: Penggunaan fitur filter warna pada ponsel/komputer serta aplikasi pengenal warna untuk membantu aktivitas harian.',
  'Informasi di halaman ini bersifat edukatif dan bukan pengganti konsultasi medis.'
];

const ids = {
  index: ['home', 'about', 'how-it-works', 'test', 'result', 'faq'],
  informasi: ['info-overview', 'color-simulator', 'color-types', 'color-causes', 'color-treatment']
};
const classes = [
  '.site-nav', '.hero', '.section', '.primary-button', '.secondary-button',
  '.test-progress', '.test-plate', '.answer-form', '.result-summary',
  '.simulator-container', '.simulator-controls', '.info-card'
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let failures = 0;

  for (const [pageName, expectedText] of [['index', A], ['informasi', B]]) {
    await page.goto(`http://localhost:8090/${pageName}.html`, { waitUntil: 'networkidle' });
    const text = await page.evaluate(() => document.body.textContent.replace(/\s+/g, ' '));
    const normalize = value => value.replace(/\s+/g, ' ');
    expectedText.forEach(value => {
      if (!text.includes(normalize(value))) {
        failures++;
        console.log('MISSING', pageName, value.slice(0, 70));
      }
    });

    const sectionPositions = await page.evaluate(sectionIds => sectionIds.map(id => {
      const element = document.getElementById(id);
      return element ? element.getBoundingClientRect().top + scrollY : -1;
    }), ids[pageName]);
    const ordered = sectionPositions.every((position, index) =>
      position >= 0 && (index === 0 || position >= sectionPositions[index - 1] || position === 0));
    console.log(ordered ? 'PASS' : 'FAIL', pageName, 'required sections in order', JSON.stringify(ids[pageName]));
  }

  const present = {};
  for (const pageName of ['index', 'informasi']) {
    await page.goto(`http://localhost:8090/${pageName}.html`);
    for (const selector of classes) {
      present[selector] = present[selector] || await page.evaluate(value => !!document.querySelector(value), selector);
    }
  }
  const missingClasses = classes.filter(selector => !present[selector]);
  console.log(missingClasses.length ? 'FAIL' : 'PASS', 'Required classes', JSON.stringify(missingClasses));
  console.log(failures ? 'FAIL' : 'PASS', 'Approved copy:', A.length + B.length - failures, '/', A.length + B.length);
  await browser.close();
})();
