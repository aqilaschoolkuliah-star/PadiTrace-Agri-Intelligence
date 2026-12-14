# Arsitektur PadiTrace

```mermaid
flowchart TD
  A[Produsen dan verifier] --> B[React UI]
  B --> C[Express API: data off-chain]
  B --> D[MetaMask dan Ethers.js]
  D --> E[Hardhat EVM: smart contract]
  B --> F[QR: laman traceability]
  F --> C
  F --> E
  C --> G[FastAPI: statistik citra]
```

Alur: produsen menyimpan metadata di API; hash asal dicatat lewat MetaMask di kontrak; pemeriksa mencatat hash pemeriksaan; dua validator berbeda menyetujui; pengguna QR mencocokkan hash asal dengan catatan on-chain. Blockchain **tidak memverifikasi kebenaran data awal**. Verifikasi mutu membutuhkan komunitas dan, pada sebagian indikator, pengujian laboratorium. Backend JSON dan analisis citra bukan sistem produksi.
