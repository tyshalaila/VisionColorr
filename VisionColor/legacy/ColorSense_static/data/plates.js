/* VisionColor — data plate & kunci jawaban.
 *
 *  answer   : jawaban yang sesuai kunci.
 *  options  : distraktor. Versi lama menulis 'tak' lalu memetakannya ke '88';
 *             di sini langsung ditulis '88' (hasil tampilan identik).
 *  palette  : indeks ke PLATE_PALETTES untuk plate yang dibuat prosedural.
 *  src      : (opsional) path gambar plate, mis. 'assets/plates/plate-1.png'.
 *             Jika diisi, gambar dipakai sebagai stimulus menggantikan plate
 *             prosedural. Gambar ditampilkan 1:1 di kanvas 400×400 tanpa filter.
 */
window.PLATES = [
  { answer: '12', options: ['17', '13'], palette: 0, src: 'assets/plates/Ishihara_12.png' },
  { answer: '27',  options: ['25', '41'],   palette: 1, src: 'assets/plates/Ishihara_27.png' },
  { answer: '6', options: ['8', '5'], palette: 2, src: 'assets/plates/Ishihara_6.png' },
  { answer: '96',  options: ['98', '76'],   palette: 3, src: 'assets/plates/Ishihara_96.png' },
  { answer: '74', options: ['21', '71'], palette: 0, src: 'assets/plates/Ishihara_74.png' },
  { answer: '42', options: ['43', '29'], palette: 1, src: 'assets/plates/Ishihara_42.png' }
];

/* Warna stimulus. Terpisah dari token UI dan tidak boleh diubah demi estetika. */
window.PLATE_PALETTES = [
  { f: ['#d2824a', '#e0a060', '#c8703a'], b: ['#8aa65c', '#a3b36e', '#78995a'] },
  { f: ['#7fa05a', '#93b06a', '#6f9250'], b: ['#d98c5a', '#e2a273', '#c97a4a'] },
  { f: ['#c9786a', '#d68b7a', '#bb6a5c'], b: ['#8a9a6e', '#9fae80', '#7b8c62'] },
  { f: ['#5f9a8a', '#76ad9d', '#4f8a7a'], b: ['#c4885a', '#d19c70', '#b87a4e'] }
];
