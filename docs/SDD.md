# SDD: SmashQueue

Status: draft v0.1

## 1. Arsitektur

Aplikasi SPA statis. Tidak ada backend.

```
UI (React)  ->  actions (reducer)  ->  state  ->  storage (localStorage)
                    |
                    +-> engine (fungsi murni: matchmaking, balancing)
```

Prinsip:
- `engine/` berisi fungsi murni tanpa React dan tanpa akses storage. Mudah dites.
- Semua perubahan state lewat satu reducer dengan action bertipe. Tidak ada mutasi langsung dari komponen.
- Storage hanya membaca saat start dan menulis setelah tiap action.

## 2. Stack

| Bagian | Pilihan | Catatan |
|---|---|---|
| Build | Vite | |
| UI | React + Tailwind CSS | |
| Ikon | Lucide React | Ditetapkan oleh brief. Pakai set ikon terbatas dan relevan (lihat PDD nanti) |
| State | `useReducer` + Context | Tanpa library tambahan. Skala kecil |
| Storage | `localStorage`, satu key | 40 pemain + riwayat jauh di bawah batas 5 MB |
| PWA | `vite-plugin-pwa` (Workbox) | Precache seluruh aset |
| Test | Vitest | Fokus ke `engine/` dan reducer |
| Hosting | Vercel atau Netlify | Statis |

Ambang pindah ke IndexedDB: jika JSON melewati sekitar 2 MB (hampir pasti hanya akibat riwayat panjang). Untuk v1, riwayat dipangkas ke 60 sesi terakhir.

## 3. Struktur folder

```
src/
  engine/
    queue.js          # urutan antrean
    candidates.js     # pemilihan 4 pemain
    guards.js         # aturan 3v1, selisih level
    balance.js        # pembagian tim
    generate.js       # orkestrasi + alasan
  state/
    schema.js         # bentuk awal, validasi, migrasi
    reducer.js
    actions.js
    selectors.js
  storage/
    useLocalStorage.js
    persist.js        # navigator.storage.persist, ekspor/impor
  ui/                 # Tahap 3
  test/
```

## 4. Custom hook penyimpanan (Tahap 1)

`useLocalStorageState(key, initial, { version, migrate, validate })`

- Baca sinkron saat inisialisasi. Jika JSON rusak atau gagal validasi: simpan salinan rusak ke `key + ":corrupt:" + timestamp`, lalu pakai state awal. Data tidak pernah dibuang diam-diam.
- Tulis dengan debounce 0 (langsung) setelah state berubah, dibungkus `try/catch` untuk `QuotaExceededError`. Error ditampilkan lewat state `storageError`, bukan dibungkam.
- Dengarkan event `storage` supaya dua tab tidak saling menimpa tanpa tahu. Tab kedua membaca ulang, atau menampilkan peringatan "sesi dibuka di tab lain".
- Mengembalikan `[state, setState, { error, exportJson, importJson }]`.

## 5. Mesin matchmaking (Tahap 2)

Masukan: `players`, `court.rule`, `now`. Keluaran: `{ team_a, team_b, reason, warnings }` atau `{ error, code }`.

### 5.1 Langkah

1. **Pool kelayakan.** Dari antrean (sudah terurut, bagian 4 ERD), ambil pemain `waiting` sesuai aturan lapangan:
   - `serious`: hanya `mode = serious`.
   - `fun`: hanya `mode = fun`.
   - `mixed`: mulai dari mode milik pemain urutan pertama (asumsi A5). Jika kurang dari 4, tambahkan dari mode lain dan beri peringatan `"mode_campur"`.
   - Jika pool kurang dari 4: kembalikan `{ error: "POOL_KURANG" }`.
2. **Jendela kandidat.** Ambil `W = min(8, pool.length)` pemain teratas. Pemain urutan pertama (anchor) wajib masuk.
3. **Fair Play Guard (keras).** Hitung `min_pc` = `play_count` terkecil di pool. Pemain dengan `play_count > min_pc + 1` tidak boleh dipilih selama masih ada kandidat valid tanpa mereka.
4. **Enumerasi.** Semua subset 4 dari jendela yang memuat anchor, C(7,3) = 35 kombinasi paling banyak. Murah, deterministik.
5. **Filter guard** per mode (5.2). Jika semua subset gugur, longgarkan bertahap (5.3).
6. **Skor** subset lolos (makin kecil makin baik), urutan prioritas:
   1. jumlah `play_count` pemain (utamakan yang paling sedikit main),
   2. jumlah indeks antrean (utamakan yang menunggu paling lama),
   3. selisih tim terbaik (bagian 5.4),
   4. urutan id (pemutus).
7. **Pilih subset terbaik**, bagi tim (5.4), tulis `reason`.

### 5.2 Guard per mode

- **Serius:** selisih `skill` terbesar dalam 4 pemain maksimal 1. Artinya tidak ada Pemula bertemu Jago (asumsi A2). Kombinasi 2 dan 3, 1 dan 2, atau seragam lolos.
- **Have Fun (anti 3 vs 1):** tolak jika komposisi Jago/Pemula berpola (3 Jago + 1 Pemula) atau (1 Jago + 3 Pemula). Pemain Menengah netral dan tidak memicu guard. Komposisi lain, termasuk 2 Jago + 2 Pemula, lolos.
- **Campur:** pakai guard sesuai mode mayoritas di subset. Jika seri 2 lawan 2, pakai guard Have Fun (lebih longgar).

### 5.3 Pelonggaran (agar tidak macet)

Urutan, berhenti begitu ada subset valid:
1. Perbesar jendela ke seluruh pool.
2. Longgarkan guard skill (hanya Serius: selisih maksimal 2), beri `warnings: ["skill_longgar"]`.
3. Jika masih nol, kembalikan `{ error: "TIDAK_ADA_KOMBINASI_SEIMBANG" }`. Admin bisa pakai Manual Swap. Mesin tidak mengisi paksa komposisi yang melanggar aturan inti.

Fair Play Guard tidak ikut dilonggarkan kecuali langkah 1 (pool memang kecil).

### 5.4 Balancing tim

Tiga cara membagi 4 pemain menjadi 2 pasang. Hitung selisih `|jumlah_skill_A - jumlah_skill_B|` untuk tiap cara dan ambil yang terkecil.

Contoh: skill [3, 3, 1, 1]
- (3+3) vs (1+1) selisih 4
- (3+1) vs (3+1) selisih 0, terpilih

Pemutus jika seri: hindari memasangkan dua orang yang pasangan di set sebelumnya (disimpan dari `finished matches` sesi ini). Jika masih seri, urutan id.

### 5.5 Alasan yang ditampilkan

`reason` satu kalimat, dibuat dari data nyata, contoh: "Semua main 1 kali. Pasangan 1 Jago + 1 Pemula per tim." Tanpa klaim yang tidak bisa diverifikasi dari input.

## 6. Reducer: action utama

| Action | Efek |
|---|---|
| `PLAYER_ADD / EDIT / DELETE` | Tunduk pada aturan integritas ERD bagian 6 |
| `PLAYER_SET_PRESENT {id, present, mode}` | Transisi `absent <-> waiting`, terapkan asumsi A3 |
| `PLAYER_SET_REST {id, resting}` | `waiting <-> resting` |
| `COURTS_CONFIG {court_count, rules}` | Validasi lapangan terisi |
| `MATCH_GENERATE {court_id}` | Panggil engine, pasang ke Court, pemain jadi `playing` |
| `NEXT_MATCH_REFRESH` | Hitung ulang preview, kecuali `manual = true` |
| `MATCH_SWAP {slot, with_player_id}` | Tukar pemain, hitung ulang `warnings`, set `manual = true` |
| `MATCH_FINISH {court_id}` | +1 `play_count`, kembali antre, simpan `undo` |
| `UNDO` | Pulihkan snapshot jika belum kedaluwarsa |
| `SESSION_RESET` | Arsipkan, reset, simpan `undo` |

Reducer tidak memanggil `Date.now()` langsung. Waktu masuk lewat payload action supaya bisa dites.

## 7. PWA

- `registerType: "autoUpdate"`, tapi pembaruan baru berlaku saat aplikasi dibuka ulang, bukan di tengah sesi. Jangan memaksa reload saat admin sedang memegang match.
- Precache semua aset hasil build, `navigateFallback` ke `index.html`.
- Manifest: nama, ikon, `display: standalone`, `orientation: portrait`.
- Aset ikon aplikasi belum ada. Akan memakai placeholder bertuliskan nama produk sampai Anda memberi logo.

## 8. Strategi tes (acuan Tahap 2)

Tes unit `engine/`:
- Fair play: pemain `play_count` 0 selalu didahulukan atas `play_count` 2.
- Serius: tidak pernah menghasilkan Pemula bersama Jago.
- Have Fun: tolak 3 Jago + 1 Pemula, tolak 1 Jago + 3 Pemula.
- Balancing: [3,3,1,1] menghasilkan (3+1) vs (3+1).
- Pool kurang dari 4, semua Rehat, semua Absen: kembalikan error yang benar.
- Deterministik: masukan sama menghasilkan keluaran sama.
- Properti: untuk 1000 antrean acak, tidak ada pemain terpilih dua kali dan guard tidak pernah dilanggar tanpa `warnings`.

Tes reducer: invarian ERD bagian 2 dan 6 tidak pernah dilanggar setelah urutan action acak.

## 9. Pertanyaan terbuka

1. Pemain yang `play_count`-nya sama dan `waiting_since` sama: pakai `id` (acak) sebagai pemutus. Apakah admin lebih suka urutan alfabet agar terasa lebih "adil" secara visual?
2. Berapa lama jendela undo "Selesai 1 Set": 10 detik cukup?
3. Perlu mencatat skor per set? Saat ini di luar cakupan.
