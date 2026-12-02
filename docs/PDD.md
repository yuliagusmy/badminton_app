# PDD: SmashQueue (arah desain Tahap 3)

Status: draft v0.1, menunggu persetujuan sebelum dibangun.
Bahasa antarmuka: Indonesia. Tanpa em dash dan tanpa emoji di teks UI.

## 1. Design Read

> Reading this as: alat kerja satu tangan untuk admin badminton di GOR, dengan bahasa visual papan skor olahraga yang kontras tinggi, dial ENERGY 3 / RHYTHM 2 / MOTION 2.

Alasan dial:
- ENERGY 3: dipakai berdiri, sering terkena silau, harus terbaca dari jarak lengan. Visual harus tegas, bukan halus.
- RHYTHM 2: tiga layar punya pekerjaan berbeda, jadi komposisinya berbeda, tapi komponen dan jarak tetap konsisten supaya jempol hafal.
- MOTION 2: gerak hanya untuk perubahan state (pemain pindah, sheet muncul, toggle). Tanpa loop. Hormati `prefers-reduced-motion`.

Referensi: repo Awwwards-mcp adalah server MCP (butuh instalasi dan Playwright) dan tidak tersedia di sesi ini, jadi tidak saya pakai. ui-ux-pro-max juga berbasis CLI Python. Panduan keduanya saya terapkan sebagai prinsip (hierarki tegas, satu titik fokus per layar, micro-interaction yang punya fungsi), bukan dengan menjalankan alatnya.

## 2. Pekerjaan tiap layar dan satu keputusan utamanya

| Layar | Pekerjaan | Keputusan admin | Titik fokus |
|---|---|---|---|
| Lapangan (default) | Isi lapangan kosong, tutup set | "Lapangan mana kosong, dan siapa naik?" | Tombol Generate Match di lapangan kosong, atau Selesai 1 Set di lapangan terisi |
| Antrean | Siapkan pemain berikutnya, tukar manual | "Siapa 4 orang berikutnya, perlu ditukar?" | Kotak Next Match |
| Absensi | Catat siapa hadir dan mode mainnya | "Siapa yang hadir hari ini, mode apa?" | Daftar pemain dengan toggle |

Bukan dasbor generik: tidak ada deretan kartu statistik, tidak ada grafik, tidak ada feed aktivitas. Angka yang tampil hanya angka nyata dari state (jumlah hadir, `play_count`, lama tunggu).

## 3. Identitas visual

### Motif: garis lapangan
Setiap kartu lapangan berwujud lapangan: permukaan hijau, garis putih tipis sebagai tepi, dan garis net di tengah memisahkan Tim A dan Tim B. Ini satu-satunya motif dekoratif, dan ia membawa informasi (siapa melawan siapa). Tidak ada grid latar, gradien, glow, atau blob.

### Palet (2 inti + 1 aksen + 1 semantik)
| Peran | Nilai (terang) | Dipakai untuk |
|---|---|---|
| Inti 1: Tinta | `#0E1116` | Teks, tepi tegas, tombol sekunder |
| Inti 2: Hijau lapangan | `#0B5D3B` | Permukaan kartu lapangan, header |
| Aksen: Kok kuning-hijau | `#C8F31D` | Hanya aksi utama: Generate Match, Selesai 1 Set |
| Semantik: Merah | `#B3261E` | Hanya hapus, reset, dan galat |
| Netral: Kertas | `#F5F3EC` | Latar |
| Netral: Abu tinta | `#4A5560` | Teks sekunder |

Aksen hanya muncul di satu atau dua tombol per layar. Itu yang membuatnya terbaca sebagai "tekan ini sekarang".

Kontras terhitung (skrip `contrast-check.py`, WCAG):

| Pasangan | Rasio |
|---|---|
| Tinta di atas Kertas | 17.03 |
| Putih di atas Hijau lapangan | 7.95 |
| Tinta di atas Kok | 14.67 |
| Hijau lapangan di atas Kertas | 7.16 |
| Abu tinta di atas Kertas | 6.85 |
| Merah di atas Kertas | 5.89 |

Semua melewati 4.5:1. Token tema gelap dihitung ulang saat dibangun, karena hijau gelap tidak terbaca di atas latar gelap.

### Tema
Terang sebagai default (alasan: GOR terang dan layar kena silau, teks gelap di atas kertas paling tahan). Saya tetap membangun toggle terang/gelap yang berfungsi penuh di dua mode, karena tidak ada alasan produk yang memaksa satu tema (R-21, R-34). Pilihan disimpan di perangkat.

### Tipografi
- Judul dan angka: **Barlow Condensed** (600/700/800). Alasan: huruf sempit dan tegas seperti papan skor, angka tetap terbaca besar di layar sempit.
- Isi: **Barlow** (400/500/600). Alasan: satu keluarga dengan judul, humanis, tidak mengecil jadi sulit dibaca.
- Dihosting lokal lewat `@fontsource` supaya jalan offline. Tidak memakai Inter atau Space Grotesk.
- Ukuran dasar isi 16px, nama pemain 18px, angka `play_count` 24px. Tanpa label huruf kapital berspasi lebar.

### Bentuk
- Radius: 8px untuk kartu dan tombol, 4px untuk chip, 0 untuk garis lapangan. Pil hanya pada toggle switch (fungsional).
- Bayangan: satu level saja, dipakai di sheet dan toast sebagai penanda ada di atas halaman. Selebihnya datar.
- Tepi 2px tinta untuk komponen interaktif, supaya batasnya jelas di bawah sinar (kontras non-teks 3:1).

### Ikon
Lucide (diminta di brief). Dibatasi sekitar 12 ikon fungsional, selalu berpasangan dengan label teks, stroke 2.25 agar tidak tipis. Tidak ada ikon percikan, bintang, atau petir. Daftar: `ClipboardCheck` (Absensi), `LayoutGrid` (Lapangan), `ListOrdered` (Antrean), `Plus`, `Search`, `Pause`, `ArrowLeftRight` (tukar), `Undo2`, `Trash2`, `Download`, `Upload`, `Sun`, `Moon`.

### Logo dan ikon aplikasi
Teks "SmashQueue" dengan Barlow Condensed 800 sebagai logo sementara. Ikon PWA berupa placeholder yang jelas bertanda `[LOGO]`, sampai Anda memberi logo asli.

## 4. Struktur dan navigasi

Tiga tujuan utama, semuanya nyata dan sudah dibangun: **Lapangan, Antrean, Absensi.** Tombol berlabel **Menu** di header membuka sheet berisi: jumlah lapangan (2 sampai 4), aturan tiap lapangan, tema, ekspor/impor cadangan, Reset Sesi Harian. Tidak ada link ke halaman yang belum ada (Riwayat sesi disimpan di data tapi belum punya layar, jadi tidak muncul di navigasi).

### Tiga keadaan lebar
| Lebar | Tata letak |
|---|---|
| Ponsel (di bawah 640px) | Satu kolom, navigasi bawah 3 tab berlabel (tinggi 64px plus safe area), konten diberi padding bawah agar tidak tertutup |
| Menengah (640 sampai 1024px) | Satu kolom lebar maksimum 640px di tengah, kartu lapangan dua kolom, navigasi bawah tetap |
| Lebar (1024px ke atas) | Tiga kolom berdampingan: Absensi, Lapangan, Antrean. Navigasi bawah hilang karena semuanya terlihat |

Breakpoint ditetapkan di titik konten mulai tidak muat, bukan daftar perangkat. Tidak ada `100vh`. Tidak ada overflow horizontal.

## 5. Rancangan layar

### 5.1 Lapangan
- Header ringkas (48px): logo teks, penghitung "Hadir 24 dari 40" (nyata dari state), tombol Menu.
- Strip satu baris: "Berikutnya: Ani, Budi, Cici, Doni" (dari Next Match), ketuk membuka layar Antrean.
- Kartu lapangan, ukurannya berbeda sesuai kondisi:
  - **Kosong:** kartu pendek, nama dan aturan lapangan ("Lapangan 2, Serius"), satu tombol besar kok **Generate Match** selebar kartu, tinggi 56px, di bagian bawah kartu (zona jempol).
  - **Terisi:** kartu tinggi bergaya lapangan. Tim A di atas, garis net, Tim B di bawah (di lebar sempit susunan vertikal, di lebar ruang cukup berdampingan). Tiap nama dengan titik level (satu sampai tiga titik terisi plus huruf P/M/J) dan penanda mode. Durasi berjalan. Tombol **Selesai 1 Set** kok selebar kartu. Tombol sekunder **Tukar** (ikon `ArrowLeftRight` plus label) di samping.
- Peringatan dari engine (mis. "Komposisi 3 Jago lawan 1 Pemula") tampil sebagai teks dengan ikon di dalam kartu, bukan hanya warna.

### 5.2 Antrean
- **Next Match** di atas: kotak tegas dengan 4 nama, alasan satu kalimat dari engine ("Semua main 1 kali. Poin tim 4 vs 4."), tombol **Tukar pemain** dan **Siapkan ulang**.
- Daftar antrean di bawahnya: nomor urut, nama, `play_count` besar (24px), lama menunggu ("14 menit"), tombol **Rehat**. Pemain Rehat dipisah di bagian bawah dengan label teks.
- Mode **Tukar**: pilih satu nama di Next Match lalu satu nama di antrean. Hasil dengan peringatan guard tetap bisa dikonfirmasi.

### 5.3 Absensi
- Kolom pencarian nama (tinggi 48px) dan tiga filter: Semua, Hadir, Absen, masing-masing dengan jumlah nyata.
- Baris pemain 64px: nama, titik level, **toggle Hadir/Absen** di kanan (area sentuh 48x48 minimum). Saat diset Hadir muncul sheet bawah dengan dua tombol besar: **Serius** dan **Have Fun**. Wajib memilih, tidak ada default tersembunyi.
- Tombol **Tambah pemain** di bawah (zona jempol), membuka sheet isian nama dan level.
- Mengetuk nama membuka sheet edit: ubah nama, level, atau hapus (hapus meminta konfirmasi, ditolak jika sedang bermain).

## 6. State wajib (R-27)

| Layar | Kosong | Memuat | Galat |
|---|---|---|---|
| Absensi | "Belum ada pemain. Tambah pemain satu per satu, atau impor cadangan JSON dari Menu." | Impor file: tombol berubah "Membaca file..." dan dinonaktifkan | Impor ditolak: pesan alasan dari validator, data lama tidak berubah |
| Antrean | "Belum ada yang hadir. Tandai pemain hadir di tab Absensi." | Tidak ada proses asinkron, jadi tidak ada layar muat palsu | "Pemain siap kurang: 3 dari 4." dengan penyebab dan langkah berikut |
| Lapangan | "Lapangan kosong, belum ada antrean. Tandai pemain hadir dulu." | Splash saat aplikasi pertama dibuka dari penyimpanan | Banner penyimpanan: "Penyimpanan penuh. Ekspor data lalu hapus riwayat." atau "Data rusak, salinan disimpan." |

Setiap pesan galat menyebut penyebab dan aksi berikutnya. Tidak ada "Tidak ada data".

## 7. Interaksi mikro dan umpan balik

| Interaksi | Perilaku | Alasan |
|---|---|---|
| Ketuk tombol utama | Tekan turun 2px, getar singkat 15 ms jika didukung | Konfirmasi taktil saat tergesa |
| Generate Match | Empat nama masuk kartu dengan sorotan sekejap (200 ms) | Mata admin langsung tahu siapa yang baru masuk |
| Selesai 1 Set | Kartu kosong, muncul toast **Batalkan** dengan batang hitung mundur 10 detik | Jendela undo dari PRD, batang menunjukkan sisa waktu nyata |
| Toggle Hadir | Geser 150 ms lalu sheet mode naik | Satu alur: hadir lalu mode |
| Layar tetap menyala | Meminta `Screen Wake Lock` selama aplikasi terbuka | HP tidak mati saat diletakkan di pinggir lapangan |

Tidak ada animasi berulang. Semua gerak mati bila `prefers-reduced-motion` aktif.

## 8. Aksesibilitas

- Target sentuh minimal 48x48px, jarak antar target minimal 8px.
- Fokus terlihat: cincin 3px tinta berselang kertas, 3:1 di kedua tema.
- Semua kontrol bisa dioperasikan keyboard. Sheet dan dialog tertutup dengan Escape, fokus terkunci di dalamnya.
- Status tidak hanya warna: mode ditandai teks (SERIUS / HAVE FUN) dan bentuk chip (isi penuh vs bergaris), level ditandai jumlah titik plus huruf, peringatan memakai ikon plus teks.
- Teks bisa diperbesar 200% tanpa terpotong. Input yang fokus tidak tertutup keyboard layar.

## 9. Keputusan yang saya ambil, mohon dicek

1. Palet hijau lapangan + kok kuning-hijau, dengan tinta dan kertas sebagai netral. Mau warna lain?
2. Terang sebagai default, gelap tersedia lewat toggle.
3. Barlow Condensed + Barlow.
4. Layar Lapangan sebagai halaman awal, bukan Absensi. Di awal sesi admin mungkin mulai dari Absensi. Kalau begitu, halaman awal saya ubah menjadi Absensi saat belum ada pemain hadir, dan Lapangan setelahnya (otomatis).
5. Layar tetap menyala (wake lock) aktif otomatis tanpa pengaturan.

Setelah disetujui, urutan bangun: token dan tema, komponen dasar (tombol, toggle, sheet, toast), tiga layar dengan state-nya, lalu uji di lebar ponsel, menengah, dan lebar.
