import { CheckCircle2, XCircle, Play, Users, Volume2 } from 'lucide-react'
import { ModalSheet } from './ModalSheet'

interface ModalHelpGuideProps {
  open: boolean
  onClose: () => void
}

/** Panduan 3 langkah super singkat untuk admin baru di pinggir lapangan. */
export function ModalHelpGuide({ open, onClose }: ModalHelpGuideProps) {
  return (
    <ModalSheet open={open} onClose={onClose} title="Cara Pakai Cepat (3 Langkah)">
      <div className="flex flex-col gap-4 pb-4">
        {/* Arti Warna */}
        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 rounded-xl bg-success-soft border-2 border-success/60 flex items-center gap-2">
            <CheckCircle2 size={18} className="text-success shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-extrabold uppercase text-success">Hijau</span>
              <span className="text-[11px] text-ink">Sudah Hadir / Berhasil / Siap</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-danger-soft border-2 border-danger/60 flex items-center gap-2">
            <XCircle size={18} className="text-danger shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-extrabold uppercase text-danger">Merah</span>
              <span className="text-[11px] text-ink">Belum Absen / Gagal / Kurang</span>
            </div>
          </div>
        </div>

        {/* 3 Langkah Utama */}
        <ol className="flex flex-col gap-2.5 text-sm">
          <li className="p-3 rounded-xl bg-paper border-2 border-line/30 flex gap-3">
            <span className="w-7 h-7 rounded-full bg-court text-on-court font-black text-xs flex items-center justify-center shrink-0">
              1
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-extrabold text-ink flex items-center gap-1.5">
                <Users size={15} className="text-court" />
                <span>Absen Pemain (Tab Absensi)</span>
              </span>
              <p className="text-xs text-muted leading-relaxed">
                Ketuk tombol merah <strong className="text-danger">Belum Absen</strong> sampai berubah hijau{' '}
                <strong className="text-success">✓ Hadir</strong> (atau tekan <strong>Hadir Semua</strong> / tempel list WA). Ketuk tombol biru <strong>♂</strong> / pink <strong>♀</strong> jika ingin pakai Ganda Campuran.
              </p>
            </div>
          </li>

          <li className="p-3 rounded-xl bg-paper border-2 border-line/30 flex gap-3">
            <span className="w-7 h-7 rounded-full bg-court text-on-court font-black text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-extrabold text-ink flex items-center gap-1.5">
                <Play size={15} className="text-court" />
                <span>Mulai Main (Tab Lapangan)</span>
              </span>
              <p className="text-xs text-muted leading-relaxed">
                Ketuk <strong>Mulai Main</strong> di lapangan yang kosong — sistem otomatis memilih 4 orang paling adil. Ketuk ikon{' '}
                <Volume2 size={13} className="inline text-court" /> untuk panggil nama pemain lewat suara.
              </p>
            </div>
          </li>

          <li className="p-3 rounded-xl bg-paper border-2 border-line/30 flex gap-3">
            <span className="w-7 h-7 rounded-full bg-court text-on-court font-black text-xs flex items-center justify-center shrink-0">
              3
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-extrabold text-ink flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-success" />
                <span>Selesai Main (+1)</span>
              </span>
              <p className="text-xs text-muted leading-relaxed">
                Saat 1 set selesai, ketuk <strong>Selesai Main (+1)</strong>. Keempat pemain otomatis tercatat main +1x dan antre lagi di urutan bawah. Salah pencet? Tekan tombol <strong>Batalkan (Undo)</strong> yang muncul di bawah selama 10 detik.
              </p>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-xl bg-court text-on-court font-extrabold text-sm border-2 border-line active:translate-y-0.5 cursor-pointer"
        >
          Siap, Mengerti!
        </button>
      </div>
    </ModalSheet>
  )
}
