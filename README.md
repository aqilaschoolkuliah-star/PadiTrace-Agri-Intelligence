# PadiTrace 2.0 — Revisi prototipe tugas AI & blockchain

**Studi kasus:** verifikasi asal-usul dan pemeriksaan beras lokal.

> **Status:** prototipe akademik, bukan sertifikasi beras. Kontrak dapat dijalankan di Hardhat lokal dan terhubung ke MetaMask, tetapi **belum diklaim telah ter-deploy ke testnet publik**. Analisis foto saat ini adalah **statistik citra, bukan model machine learning terlatih**. Aplikasi memerlukan pengisian data nyata dan pengesahan komunitas.

## Persyaratan

Node.js >= 20, npm, Python >=3.10, MetaMask. Terdiri dari frontend React/Vite, backend Express (persistensi JSON file), layanan analisis citra FastAPI/Pillow/Numpy, dan blockchain Hardhat/Ethers.js/Solidity.

## Mulai menjalankan (5 terminal)

Terminal 1 — backend:

```bash
cd backend
npm install
cp .env.example .env  # Windows: copy .env.example .env
# Ubah JWT_SECRET pada .env menjadi teks acak yang kuat
npm run dev
```

Terminal 2 — analisis citra:

```bash
cd ai-service
python -m venv .venv
# Windows: .venv\Scripts\activate ; Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Terminal 3 — jalankan blockchain lokal:

```bash
cd blockchain
npm install
npm run compile
npm run test
npm run node
```

Terminal 4 — deployment:

```bash
cd blockchain
npm run deploy:local
```

Terminal 5 — frontend:

```bash
cd frontend
npm install
# .env.local otomatis diisi oleh deploy:local
npm run dev
```

Buka `http://localhost:5173`. API health `http://localhost:4000/api/health`; analisis citra `http://localhost:8000/docs`.

### Menyiapkan MetaMask Hardhat lokal

1. Tambahkan jaringan RPC `http://127.0.0.1:8545`, chain ID `31337`, simbol `ETH`.
2. Impor **salah satu akun test lokal** yang dicetak oleh `hardhat node`. **Jangan gunakan akun ini di jaringan publik**; private key Hardhat adalah publik.
3. Akun pertama adalah admin kontrak, juga dapat mendaftarkan batch dan mencatat pemeriksaan. Akun kedua/ketiga dapat diberikan peran lewat `setRoles`.
4. Isi `blockchain/.env` dari `.env.example` bila ingin menetapkan role, mis. `PRODUCER_ADDRESSES`, `INSPECTOR_ADDRESSES`, `VALIDATOR_ADDRESSES`, lalu jalankan deploy ulang. Agar dua validator berbeda dapat menyetujui, tentukan dua wallet berbeda sebagai validator; akun admin otomatis validator.
5. **Restart frontend setelah deploy** supaya Vite membaca alamat kontrak terbaru. Reset Hardhat node menghapus state, sehingga harus deploy ulang.

### Alur demonstrasi

1. Hubungkan MetaMask → tanda tangani pesan login (tanpa gas).
2. Registrasi batch → data tersimpan di backend dengan hash asal.
3. Klik **Catat ke smart contract** → konfirmasi transaksi di MetaMask → tx hash diperoleh dari receipt.
4. Buka Analisis Foto → upload foto beras dan lihat metrik piksel (bukan klasifikasi keaslian).
5. Buka Verifikasi Komunitas → isi tujuh indikator, catat pemeriksaan dengan wallet inspector/admin.
6. Pilih wallet validator 1 dan setujui. Pindah ke wallet validator 2, hubungkan ulang dan setujui. Smart contract mengubah status menjadi `CommunityVerified` setelah ambang tercapai.
7. Buka `Lacak produk` → pindai/simpan QR → lihat hash asal, status on-chain, dan event blockchain.
8. Uji manipulasi: ubah metadata off-chain di `backend/data/db.json`, kemudian buka halaman lacak → hash asal tidak lagi cocok.

**Penting:** backend menyimpan informasi `chainTx` yang *dilaporkan* frontend tanpa verifikasi RPC server. Status definitif harus ditinjau pada halaman lacak yang membaca chain secara langsung. API berbasis berkas JSON ini untuk demonstrasi lokal, **bukan deployment produksi**. Untuk sistem nyata perlu database transaksional, audit penulis/penyetuju server-side, verifikasi transaksi on-chain di backend, role berbasis token+chain, rate-limit, CSRF/cookie strategy, file storage, deployment production dan pemantauan.

## Fitur

- Landing page & dashboard modern responsif, dark mode.
- Registrasi batch dan perhitungan hash origin yang deterministik.
- Login tanda tangan MetaMask, sesi backend HMAC (1 jam).
- Smart contract nyata: role produsen/pemeriksa/validator, voting 2 validator, sengketa, distribusi, event audit.
- Layanan analisis citra foto: brightness, variasi warna, indikator detail citra.
- Tujuh indikator pemeriksaan dan pengesahan oleh komunitas.
- Halaman publik traceability dan QR yang mengarah ke alamat halaman produk.
- Explorer chain menampilkan data dan transaksi chain (tidak mengarang tx hash).

## Batasan/hal penting

- **AI**: statistik citra bukan ML. Dataset keaslian beras, pelatihan, benchmark dan uji silang perlu dilakukan sebelum klaim AI keaslian.
- **Pengetahuan lokal**: tujuh indikator saat ini template; belum ada wawancara/observasi yang diverifikasi. Pastikan mendokumentasikan sumber nyata dengan persetujuan.
- **Blockchain**: tidak memverifikasi kebenaran data asal atau mutu. Dua suara validator menunjukkan pengesahan komunitas, bukan hasil laboratorium.
- **Keamanan**: otorisasi off-chain saat ini hanya mengautentikasi wallet; keputusan status sesungguhnya diamankan oleh smart contract. Server belum memvalidasi receipt dan role chain untuk penyimpanan log off-chain. Gunakan untuk prototipe saja.
- **Backend**: JSON file tidak aman untuk akses konkurensi tinggi; tidak ada upload dokumentasi/penyimpanan foto permanen.
- **Sistem QR**: URL lokal tidak dapat dibuka dari smartphone lain tanpa alamat IP yang dapat diakses.
- **Distribusi**: kontrak menyediakan fungsi dan event, backend menyimpan log, tetapi antarmuka pencatatan distribusi masih terbatas.

## Pengujian

```bash
cd blockchain && npm test
cd backend && npm test
cd frontend && npm run build
python -m pytest ai-service/test_main.py  # jika pytest terpasang
```

Hasil aktual pengujian di lingkungan pembuat tercatat dalam `docs/HASIL-PENGUJIAN.md`; jangan menganggap tes yang belum dijalankan sebagai bukti berhasil.

Dokumentasi lanjutan: `docs/arsitektur.md`, `docs/kesesuaian-rubrik.md`, `docs/laporan-proyek.md`, `docs/panduan-demo.md`.
