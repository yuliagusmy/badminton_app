# 🏸 SMASHQUEUE - PWA Badminton Session & Matchmaking App

Aplikasi Web Progressive Web App (PWA) Client-Side Offline-First (Serverless / Zero-Backend) untuk Koordinator/Admin Komunitas Badminton (±40 peserta, 2–4 lapangan).

Aplikasi ini dioperasikan menggunakan **1 HP Admin di pinggir lapangan (GOR)** dengan desain **Mobile-First (Thumb-Friendly)**, kontras tinggi, dan tanpa ketergantungan sinyal internet setelah pertama kali dibuka.

---

## 🚀 Fitur Unggulan

1. **Roster & Fast Attendance Check-in:**
   - Database anggota dengan level keahlian: Pemula (1), Menengah (2), dan Jago (3).
   - **Impor Massal dari List WhatsApp:** Tempel langsung list absen grup WA (H-4 / Hari-H), nama & hint mode otomatis diekstrak tanpa input satu per satu.
   - Toggle Hadir/Absen cepat dengan pilihan preferensi mode main: **Have Fun (Santai)** atau **Serius (Kompetitif)**.
   - Fitur **Rehat (Pause)** untuk pemain yang ke toilet atau istirahat sejenak agar dilewati otomatis oleh antrean.

2. **Multi-Court Dashboard (2–4 Lapangan):**
   - Visual lapangan badminton warna hijau dengan garis net, tim (Tim A vs Tim B), timer durasi berjalan live, dan alasan pembagian tim.
   - Aturan tiap lapangan: Khusus Serius, Khusus Have Fun, atau Campur Dinamis.
   - Tombol satu ketukan **"Generate Match"**, **"Selesai 1 Set"** (+1 `play_count` otomatis), **"Tukar Pemain"**, dan **"Batalkan Set"** — semuanya dilengkapi **Undo 10 detik**.

3. **Smart Auto-Matchmaking & Team Balancing Engine:**
   - **Fair Play Guard:** Memprioritaskan pemain dengan `play_count` terendah & waktu tunggu terlama.
   - **Mode Serius Guard:** Hanya memasangkan pemain dengan selisih skill level setara (reli panjang).
   - **Mode Have Fun (Anti-Timpang / 3-vs-1 Guard):** Mencegah 3 Jago + 1 Pemula atau 1 Jago + 3 Pemula dalam 1 lapangan.
   - **Carry Balancing System:** Otomatis menyeimbangkan pasangan (1 Jago + 1 Pemula) vs (1 Jago + 1 Pemula) agar poin tim seimbang 4 vs 4.

4. **Live Queue, Next Match & Riwayat Sesi:**
   - Kotak preview 4 pemain persiapan lengkap dengan alasan pembagian tim dan **Manual Swap (Tukar Pemain)**.
   - **Riwayat Sesi Komunitas** otomatis saat Reset Sesi Harian, lengkap dengan tombol **Salin Rekap** siap tempel ke grup WhatsApp.

5. **Multi-Admin Cloud Sync & Offline-First PWA:**
   - **Sync Multi-Admin (2+ HP):** Buat ruang sinkronisasi (kode 6 karakter / link `?room=XXXXXX`) sehingga beberapa HP admin dapat mengatur absensi, lapangan, dan antrean secara bersamaan dengan dukungan antrean offline otomatis.
   - Dilengkapi Service Worker & Web App Manifest via `vite-plugin-pwa` (ikon PNG & SVG untuk Android/iOS Home Screen).
   - Data tersimpan persisten di LocalStorage + Vercel Blob (private) & Runtime Cache, dengan proteksi karantina data korup & backup Ekspor/Impor JSON.
   - Layar otomatis dijaga tetap menyala (*Screen Wake Lock API*) dengan re-acquire otomatis saat kembali ke aplikasi.

---

## 🛠 Tech Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 + Font lokal Barlow & Barlow Condensed
- **Icons:** Lucide React
- **Backend Sync:** Vercel Functions (`api/rooms.ts`) + Vercel Blob (private) + Vercel Runtime Cache
- **PWA:** `vite-plugin-pwa` (Workbox precaching)
- **Testing:** Vitest (75 unit & property-based tests)

---

## 📦 Menjalankan Proyek

### 1. Jalankan Dev Server (Lokal)
```bash
npm install
npm run dev
```
Buka URL lokal (misal: `http://localhost:5173`) di browser atau HP Anda di jaringan Wi-Fi yang sama.

### 2. Menjalankan Pengujian (Testing)
```bash
npm test
```

### 3. Build Produksi & PWA Bundle
```bash
npm run build
```
File siap di-deploy akan berada di folder `dist/` lengkap dengan `sw.js` (Service Worker) dan `manifest.webmanifest`.

---

## 🌐 Panduan Deployment Gratis (Vercel)

Proyek ini sudah dilengkapi konfigurasi [vercel.json](file:///d:/Project/badminton_session/vercel.json) untuk SPA routing.

1. Hubungkan repository GitHub ini ke akun [Vercel](https://vercel.com).
2. Pilih framework preset **Vite**.
3. Klik **Deploy**.
4. Buka URL hasil deploy di browser HP Chrome/Safari, lalu pilih menu **"Add to Home Screen" (Tambahkan ke Layar Utama)** untuk menginstall SmashQueue sebagai PWA.
