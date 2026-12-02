# Panduan Menjalankan Backend Sync SmashQueue di VPS (Tanpa Custom Domain)

Arsitektur **Hybrid Vercel + VPS** memanfaatkan:
- **Vercel (`https://smashqueue-alpha.vercel.app`)** untuk hosting PWA HTTPS (agar *Add to Home Screen*, *Wake Lock*, dan *Clipboard* tetap jalan penuh di HP tanpa perlu beli domain/SSL sendiri).
- **VPS Anda (bersamaan dengan Hermes)** sebagai server sinkronisasi Multi-Admin **tanpa batas kuota tulis bulanan**, dengan lock atomik per ruang dan penyimpanan permanen di disk VPS (`./data/rooms`).

Kebutuhan resource sangat ringan: **~35 MB RAM**, batas container **128 MB**, port default **8787** (tidak bentrok dengan Hermes).

---

## Langkah 1 — Jalankan di VPS

SSH ke VPS Anda lalu jalankan:

```bash
git clone https://github.com/yuliagusmy/badminton_app.git smashqueue
cd smashqueue

# Buat file .env dengan secret acak
SECRET=$(openssl rand -hex 24)
cat <<EOF > .env
VPS_PORT=8787
VPS_SYNC_SECRET=$SECRET
EOF
echo "SIMPAN SECRET INI: $SECRET"

# Jalankan container di background
docker compose up -d --build
```

> **Jika VPS belum memakai Docker (pakai Node.js + PM2 / systemd):**
> ```bash
> npm ci && npm run build:server
> VPS_SYNC_SECRET=$SECRET PORT=8787 pm2 start dist-server/server/index.js --name smashqueue-sync
> pm2 save
> ```

Pastikan port `8787` dibuka di firewall VPS (jika UFW aktif):
```bash
sudo ufw allow 8787/tcp
```

Cek apakah server sudah sehat:
```bash
curl http://127.0.0.1:8787/health
```
Output sukses: `{"ok":true,"backend":"vps","uptime_sec":...,"rooms_stored":0,...}`.

---

## Langkah 2 — Hubungkan ke Vercel

Tambahkan 2 Environment Variable di proyek Vercel **`smashqueue`** (atau cukup kirimkan **IP VPS** dan **secret** ke Antigravity untuk dipasangkan otomatis):

| Key | Contoh Nilai |
|---|---|
| `VPS_SYNC_URL` | `http://<IP-VPS-ANDA>:8787` |
| `VPS_SYNC_SECRET` | `<SECRET-YANG-SAMA-DARI-LANGKAH-1>` |

Setelah redeploy, seluruh trafik `/api/rooms` di `https://smashqueue-alpha.vercel.app` otomatis diteruskan ke VPS Anda, dan indikator di menu **Sync** akan berubah menjadi **`Server: VPS`**.

---

## Backup & Update di VPS

- **Data ruang tersimpan di:** `./data/rooms/*.json` (bisa di-backup via cron/rsync).
- **Update kode terbaru:**
  ```bash
  cd smashqueue && git pull && docker compose up -d --build
  ```
