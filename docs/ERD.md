# ERD / Skema State JSON: SmashQueue

Status: draft v0.1. Penyimpanan: satu dokumen JSON di `localStorage` key `smashqueue:v1`. Pindah ke IndexedDB hanya jika ukuran melewati batas wajar (lihat SDD).

## 1. Relasi

```mermaid
erDiagram
    SETTINGS ||--o{ COURT : "mengatur jumlah"
    PLAYER ||--o{ COURT_SLOT : "mengisi"
    COURT ||--o| MATCH : "menjalankan"
    MATCH ||--|{ COURT_SLOT : "terdiri dari 4"
    PLAYER ||--o{ QUEUE_ENTRY : "diturunkan menjadi"
    SESSION_HISTORY ||--o{ FINISHED_MATCH : "mencatat"
    PLAYER ||--o{ FINISHED_MATCH : "ikut"
```

`QUEUE_ENTRY` tidak disimpan. Antrean adalah hasil turunan dari `players` (lihat bagian 4).

## 2. Entitas

### Player
| Field | Tipe | Aturan |
|---|---|---|
| `id` | string | `p_` + id acak 8 karakter, tidak berubah |
| `name` | string | 1-40 karakter, unik tanpa memperhatikan huruf besar/kecil |
| `skill` | 1 \| 2 \| 3 | Pemula, Menengah, Jago |
| `present` | boolean | Hadir pada sesi ini |
| `mode` | `"serious"` \| `"fun"` \| null | null hanya jika `present = false` |
| `status` | `"absent"` \| `"waiting"` \| `"resting"` \| `"playing"` | Lihat state machine |
| `play_count` | integer >= 0 | Reset saat sesi baru |
| `waiting_since` | epoch ms \| null | Diisi saat masuk `waiting`, null saat `playing` atau `absent` |
| `created_at` | epoch ms | |

Invarian: `present = false` berarti `status = "absent"` dan `mode = null`.

### Court
| Field | Tipe | Aturan |
|---|---|---|
| `id` | `"c1"` .. `"c4"` | |
| `label` | string | Default "Lapangan 1" dst |
| `rule` | `"serious"` \| `"fun"` \| `"mixed"` | |
| `active` | boolean | Hanya c1..c(court_count) yang aktif |
| `match` | Match \| null | null berarti kosong |

### Match (di dalam Court.match, dan di `next_match`)
| Field | Tipe | Aturan |
|---|---|---|
| `team_a` | [playerId, playerId] | |
| `team_b` | [playerId, playerId] | |
| `started_at` | epoch ms \| null | null jika baru disiapkan (Next Match) |
| `reason` | string | Penjelasan singkat hasil generate, untuk ditampilkan ke admin |
| `warnings` | string[] | Mis. `"3v1"` jika swap manual melanggar guard |
| `manual` | boolean | true jika admin menukar pemain |

Invarian: 4 id berbeda, semua pemain berstatus `playing` jika match ada di Court, dan `waiting` jika ada di `next_match`.

### Settings
| Field | Tipe | Aturan |
|---|---|---|
| `court_count` | 2..4 | |
| `session_started_at` | epoch ms \| null | |
| `schema_version` | integer | Mulai dari 1, dipakai migrasi |

### SessionHistory (arsip saat Reset Sesi)
| Field | Tipe |
|---|---|
| `id` | string |
| `date` | `YYYY-MM-DD` |
| `started_at` / `ended_at` | epoch ms |
| `attendance` | `{ playerId, name, skill, mode, play_count }[]` (snapshot, nama disalin agar riwayat tetap utuh walau pemain dihapus) |
| `matches` | FinishedMatch[] |

### FinishedMatch
`{ court_id, team_a, team_b, started_at, ended_at }`, id pemain berupa snapshot.

## 3. Dokumen root

```json
{
  "schema_version": 1,
  "settings": { "court_count": 3, "session_started_at": null },
  "players": [],
  "courts": [
    { "id": "c1", "label": "Lapangan 1", "rule": "mixed", "active": true, "match": null }
  ],
  "next_match": null,
  "undo": null,
  "session_history": []
}
```

`undo` menyimpan satu snapshot sebelum aksi terakhir yang bisa dibatalkan (Selesai 1 Set, Reset Sesi) beserta `expires_at`. Tidak ikut diekspor.

## 4. Antrean (turunan)

```
queue = players
  .filter(status === "waiting")
  .sort(play_count asc, waiting_since asc, id asc)
```

`id` sebagai pemutus terakhir supaya urutan deterministik dan bisa dites.

## 5. State machine status pemain

```mermaid
stateDiagram-v2
    [*] --> absent
    absent --> waiting: Hadir (pilih mode)
    waiting --> resting: Rehat
    resting --> waiting: Lanjut
    waiting --> playing: Masuk lapangan
    playing --> waiting: Selesai 1 Set (play_count +1)
    waiting --> absent: Absen
    resting --> absent: Absen
    playing --> absent: Absen (konfirmasi, match dibatalkan)
```

Aturan:
- `waiting -> playing`: `waiting_since = null`.
- `playing -> waiting`: `play_count += 1`, `waiting_since = now`.
- `resting -> waiting`: `waiting_since` dipertahankan (asumsi A4 di PRD).
- Hadir di tengah sesi: `play_count = min(play_count semua waiting) atau 0 jika tidak ada` (asumsi A3).
- Absen saat `playing`: sisa 3 pemain kembali `waiting` tanpa +1, lapangan dikosongkan.

## 6. Aturan integritas

1. Satu pemain hanya muncul di satu tempat: satu Court.match, atau `next_match`, atau antrean.
2. Hapus pemain: ditolak jika `playing`. Jika ada di `next_match`, `next_match` dibatalkan.
3. `court_count` turun: ditolak jika lapangan yang akan dimatikan sedang terisi.
4. Impor JSON: validasi `schema_version` dan semua invarian sebelum menimpa data. Gagal validasi berarti data lama tidak disentuh.
