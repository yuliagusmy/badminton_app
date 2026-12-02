# PRD: SmashQueue

Status: draft v0.1 (menunggu review)

## 1. Masalah

Koordinator komunitas badminton mengatur giliran main untuk sekitar 40 orang di 2-4 lapangan, biasanya dengan catatan manual atau grup chat. Akibatnya:

- Jatah main tidak merata. Ada yang main 1 kali, ada yang 5 kali.
- Pasangan sering timpang (3 Jago vs 1 Pemula), game cepat selesai dan tidak seru.
- Pemain yang ke toilet atau istirahat ikut terpanggil dan mengacaukan antrean.
- Sinyal di GOR buruk, jadi aplikasi berbasis server tidak bisa diandalkan.

## 2. Pengguna

Satu orang: Admin/Koordinator. Dia memegang 1 HP di pinggir lapangan, sering dengan satu tangan, kadang dalam cahaya GOR yang silau. Pemain tidak punya akun dan tidak membuka aplikasi.

## 3. Tujuan dan non-tujuan

Tujuan:
1. Admin bisa mengisi lapangan kosong dalam 2 ketukan.
2. Jatah main (`play_count`) antar pemain hadir selisihnya tidak lebih dari 1 selama antrean normal.
3. Aplikasi tetap jalan penuh tanpa internet setelah instalasi pertama.
4. Data sesi selamat dari refresh, tab tertutup, dan HP restart.

Non-tujuan (v1):
- Login, multi-admin, sinkronisasi antar perangkat.
- Skor pertandingan, ranking, statistik jangka panjang.
- Notifikasi ke pemain.
- Mode turnamen atau bagan gugur.

## 4. Persona dan kondisi pakai

| Kondisi | Konsekuensi desain |
|---|---|
| Satu tangan, berdiri | Target sentuh minimal 48px, aksi utama di zona jempol (bawah layar) |
| GOR terang dan silau | Kontras tinggi, teks tidak di bawah WCAG AA |
| Sinyal buruk | Offline-first, tanpa panggilan jaringan saat dipakai |
| Tergesa saat lapangan kosong | Tombol "Generate" dan "Selesai 1 Set" tidak boleh lebih dari 1 layar dari posisi mana pun |
| Salah ketuk | Aksi destruktif (hapus pemain, reset sesi, selesai set) wajib bisa dibatalkan (undo) atau dikonfirmasi |

## 5. Fitur dan kriteria penerimaan

### F1. Roster dan absensi
- CRUD pemain: nama, level (Pemula=1, Menengah=2, Jago=3).
- Toggle Hadir/Absen per pemain. Saat diset Hadir, admin memilih mode: Serius atau Have Fun (wajib, tanpa default tersembunyi).
- Status Rehat: pemain dilewati antrean, `play_count` dan posisi tunggu tidak berubah.
- Reset Sesi Harian: arsipkan sesi ke riwayat, semua pemain jadi Absen, `play_count` kembali 0. Roster tetap.
- Pencarian nama (40 nama, tanpa scroll panjang).

Penerimaan:
- Toggle Hadir menyimpan ke storage dalam waktu yang tidak terasa (di bawah 100 ms).
- Pemain Jago boleh memilih Have Fun.
- Pemain berstatus `playing` tidak bisa di-toggle Absen tanpa konfirmasi.

### F2. Dashboard lapangan
- Jumlah lapangan aktif 2 sampai 4, bisa diubah saat sesi berjalan (lapangan yang sedang dipakai tidak bisa dimatikan).
- Aturan per lapangan: Serius, Have Fun, atau Campur.
- Kartu lapangan: Tim A vs Tim B (2 vs 2), durasi berjalan, status kosong atau terisi.
- Tombol "Selesai 1 Set": kosongkan lapangan, `play_count` +1 untuk 4 pemain, 4 pemain kembali ke antrean paling bawah (`waiting_since` = sekarang).

Penerimaan:
- "Selesai 1 Set" punya undo selama 10 detik.
- Lapangan kosong menampilkan tombol "Generate Match" yang langsung terlihat.

### F3. Antrean dan Next Match
- Daftar pemain `waiting`, urut `play_count` naik lalu `waiting_since` naik.
- Kotak "Next Match": 4 pemain yang akan masuk lapangan berikutnya, dihitung dari mesin yang sama dengan Generate.
- Manual Swap: admin menukar satu atau lebih pemain di Next Match (atau di lapangan yang belum mulai) dengan pemain antrean.

Penerimaan:
- Hasil Manual Swap tidak ditimpa ulang otomatis sampai match dipakai atau dibatalkan.
- Swap yang melanggar guard (misal jadi 3 vs 1 di Have Fun) tetap boleh, tapi menampilkan peringatan. Keputusan akhir di admin.

### F4. Matchmaking engine
Aturan berurutan (detail di SDD):
1. Fair Play Guard: prioritas `play_count` terendah.
2. Mode Serius: 4 pemain Serius dengan level setara.
3. Mode Have Fun: tolak komposisi 3 Jago + 1 Pemula dan 1 Jago + 3 Pemula.
4. Carry Balancing: bagi 4 pemain menjadi 2 tim dengan selisih poin terkecil. Contoh 2 Jago + 2 Pemula menjadi (Jago+Pemula) vs (Jago+Pemula).

Penerimaan: aturan di atas punya unit test, termasuk kasus gagal (pemain kurang dari 4, semua Rehat).

### F5. PWA dan offline
- Bisa di-install ke layar utama.
- Setelah kunjungan pertama, semua fitur jalan tanpa jaringan.
- Data di perangkat saja. Ada Ekspor/Impor JSON sebagai cadangan manual.

## 6. Keputusan yang diasumsikan (butuh konfirmasi)

| # | Asumsi | Alasan |
|---|---|---|
| A1 | Satu "set" = satu pertandingan di lapangan, +1 `play_count` per set | Sesuai brief |
| A2 | Pemain Pemula yang memilih Serius boleh masuk, tapi mesin menghindari menyatukan Pemula dan Jago di lapangan Serius | Brief hanya menyebut Menengah/Jago untuk Serius |
| A3 | Pemain yang baru Hadir di tengah sesi masuk antrean dengan `play_count` = minimum antrean saat itu, bukan 0 | Mencegah dia memonopoli lapangan karena telat datang |
| A4 | Pemain yang kembali dari Rehat mempertahankan `waiting_since` lamanya | Jatah tunggu tidak hilang |
| A5 | Lapangan Campur mengambil kelompok mode milik pemain teratas di antrean, baru mengisi kekurangan dari mode lain | Menghindari mencampur Serius dan Have Fun tanpa perlu |
| A6 | Tidak ada fitur skor | Di luar cakupan v1 |

## 7. Risiko

| Risiko | Mitigasi |
|---|---|
| Data hilang karena browser membersihkan storage | Minta `navigator.storage.persist()`, sediakan ekspor JSON |
| Antrean macet saat pemain kurang dari 4 | Pesan jelas di UI, tombol Generate nonaktif dengan alasan |
| Algoritma menghasilkan hasil yang admin anggap tidak adil | Manual Swap, dan penjelasan singkat "kenapa 4 orang ini" per match |
| Salah ketuk saat tergesa | Undo, konfirmasi hanya untuk aksi yang tidak bisa di-undo |

## 8. Definisi selesai v1

- F1 sampai F5 lolos kriteria penerimaan.
- Unit test mesin matchmaking hijau.
- Diuji di HP nyata dalam mode pesawat.
- Build produksi dan deploy ke Vercel/Netlify.
