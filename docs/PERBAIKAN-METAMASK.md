# Perbaikan koneksi MetaMask vs Phantom

Aplikasi kini memilih provider MetaMask dengan EIP-6963 (`rdns: io.metamask`), dengan fallback ke provider `isMetaMask` yang tidak bertanda `isPhantom`. Provider yang sama digunakan untuk login, tanda tangan, transaksi, perubahan akun, dan pemilihan jaringan.

## Update proyek di Windows

1. Tutup terminal frontend (Ctrl+C).
2. Salin isi folder `frontend/src/chain.js` dan `frontend/src/main.jsx` dari ZIP revisi ke lokasi proyek Anda (atau ekstrak seluruh ZIP).
3. Masuk folder frontend, jalankan `npm install`, lalu `npm run dev`.
4. Pastikan ekstensi MetaMask aktif pada browser, buka `http://localhost:5173/dashboard`, klik Hubungkan wallet.
5. Jika local blockchain diperlukan, jalankan node Hardhat dan deploy smart contract, kemudian atur `.env` frontend serta restart Vite.

Catatan: koneksi wallet bukan bukti smart contract sudah ter-deploy; server API dan blockchain harus berjalan terpisah. Jangan pernah memasukkan seed phrase MetaMask ke aplikasi atau chat.
