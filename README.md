# Photobooth Bareng

Web photobooth: beberapa orang di perangkat berbeda masuk ke satu room, lalu foto serentak.
Hasil 4 jepretan semua orang digabung jadi satu strip (maksimal 4 orang per room) dan bisa diunduh.

## Jalankan di komputer
    npm install
    npm start
Buka http://localhost:3000 (kamera hanya jalan di localhost atau HTTPS).

## Coba dari HP (satu Wi-Fi)
Browser memblokir kamera di http://IP-lokal, jadi pakai tunnel HTTPS:
    npx cloudflared tunnel --url http://localhost:3000
Buka alamat https yang muncul di semua perangkat.

## Pasang online (gratis/murah)
Pakai layanan yang mendukung WebSocket dan HTTPS otomatis, misalnya Render, Railway, atau Fly.io:
1. Upload folder ini ke GitHub.
2. Buat Web Service baru dari repo itu. Build command: `npm install`, start command: `npm start`.
3. Bagikan alamat https yang diberikan. Peserta cukup buka link, isi nama, dan masukkan kode room.

Catatan: room dan foto disimpan di memori server dan hilang saat server restart.
