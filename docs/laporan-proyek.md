# Draft Laporan Proyek PadiTrace

## Judul
Prototipe Verifikasi Asal-Usul dan Mutu Beras Lokal Menggunakan Pengetahuan Lokal, Analisis Citra, dan Blockchain.

## Latar Belakang
Produk beras lokal menghadapi risiko pemalsuan identitas varietas, pencampuran, perubahan asal dan mutu. Label atau foto produk saja tidak cukup untuk membuktikan keaslian. Karena itu diperlukan kombinasi bukti sumber, tinjauan komunitas dan catatan yang dapat diaudit.

## Tujuan
Menyusun indikator komunitas, menghubungkan analisis awal dan pemeriksaan sumber, serta mencatat hash pemeriksaan dan suara validator pada blockchain.

## Metode
Prototyping dan pengujian skenario. **Belum dilakukan wawancara narasumber, pengujian laboratorium maupun validasi dataset berlabel.** Jangan menyajikan kegiatan tersebut seolah sudah dilakukan.

## Tabel indikator yang diusulkan (belum divalidasi)

| Pengetahuan lokal | Indikator | Metode pemeriksaan | Dukungan citra | Bukti blockchain |
|---|---|---|---|---|
| Ciri bulir | Bentuk dan keseragaman | Foto dan sampel | Visual indikatif | Hash inspeksi |
| Ciri warna | Warna/permukaan | Foto cahaya netral | Statistik warna | Hash inspeksi |
| Ciri aroma | Aroma beras | Indra penciuman | Tidak bisa dari foto | Hash observasi |
| Mutu air | Kadar air | Moisture meter | Tidak bisa dari foto | Hash bukti alat |
| Asal-usul | Varietas dan sawah | Dokumen petani | Tidak bisa dipastikan dari foto | Hash asal & dokumen |
| Pencampuran | Perbedaan komposisi | Sampling/uji lanjut | Petunjuk kasar saja | Hash pemeriksaan |
| Penyimpanan | Kondisi distribusi | Dokumen/observasi | Terbatas | Hash distribusi |

## Implementasi
React/Vite untuk UI; backend Express/JSON untuk batch dan audit prototipe; FastAPI untuk pemeriksaan statistik foto; Ethers/Hardhat/Solidity untuk pencatatan hash dan voting dua validator. Halaman publik QR menunjukkan batch, integritas hash serta event blockchain.

## Rencana pengujian
Registrasi baru, duplikat ditolak, pengesahan tanpa role ditolak, voting ganda ditolak, sengketa, QR publik, dan deteksi perubahan metadata off-chain. Masukkan output pengujian nyata setelah semua dijalankan.

## Etika dan keterbatasan
Pengetahuan komunitas harus diperoleh dengan persetujuan; data pribadi dan pengetahuan rahasia tidak dibuka tanpa izin. **Statistik foto bukan AI beras terlatih, pengesahan komunitas bukan sertifikat laboratorium, dan blockchain bukan bukti bahwa input benar.** Untuk aplikasi produksi perlu audit keamanan, otorisasi backend yang terhubung chain, database transaksional, dan model teruji.

## Kesimpulan sementara
Prototipe menjelaskan mekanisme ketertelusuran multi-pihak, namun validitas empiris dan akurasi klaim produk masih membutuhkan data lapangan dan pengujian.
