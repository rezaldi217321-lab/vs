# Gesture Filter Camera

Filter kamera berbasis gestur tangan (MediaPipe, jalan 100% di browser).

- 👎 Jempol ke bawah → efek hujan/glitch vertikal
- 🫶 Dua tangan membentuk hati → hati merah melayang
- Tombol: ganti kamera, foto (PNG), rekam (WebM)

## Jalankan lokal
    python3 -m http.server 8000   # buka http://localhost:8000 (localhost boleh pakai kamera)

## Deploy Cloudflare Pages
Opsi A (paling mudah): Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git → pilih repo ini.
Build command: kosong. Output directory: `/`.

Opsi B: GitHub Actions (`.github/workflows/deploy.yml`). Tambahkan secrets
`CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID` di repo, buat project Pages bernama `gesture-filter`.
