import { useState, useRef } from 'react'
import {
  Sun,
  Moon,
  Download,
  Upload,
  RotateCcw,
  Sliders,
  History,
} from 'lucide-react'
import type { AppState, CourtId, CourtRule } from '../../state/types'
import type { Action } from '../../state/reducer'
import { ModalSheet } from '../components/ModalSheet'
import { ModalHistory } from './ModalHistory'
import { downloadText } from '../../storage/persist'
import { serializeForExport } from '../../state/schema'

interface SheetSettingsProps {
  open: boolean
  onClose: () => void
  state: AppState
  dispatch: (action: Action) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onImport: (json: string) => boolean
}

export function SheetSettings({
  open,
  onClose,
  state,
  dispatch,
  theme,
  onToggleTheme,
  onImport,
}: SheetSettingsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)

  const courtCount = state.settings.court_count

  const handleSetCourtCount = (count: 2 | 3 | 4) => {
    // Validasi apakah lapangan yang akan dinonaktifkan sedang terisi
    const willDisable = state.courts.slice(count)
    if (willDisable.some((c) => c.match)) {
      alert('Tidak bisa mengurangi lapangan yang sedang ada pertandingan berlangsung.')
      return
    }
    dispatch({
      type: 'COURTS_CONFIG',
      court_count: count,
    })
  }

  const handleRuleChange = (courtId: CourtId, rule: CourtRule) => {
    dispatch({
      type: 'COURTS_CONFIG',
      rules: { [courtId]: rule },
    })
  }

  const handleResetSession = () => {
    if (
      window.confirm(
        'Yakin ingin me-reset sesi harian? Semua pemain akan diset Absen dan jatah main (play_count) kembali ke 0. Data sesi akan diarsipkan.'
      )
    ) {
      const today = new Date().toISOString().slice(0, 10)
      dispatch({
        type: 'SESSION_RESET',
        id: `sess_${Date.now()}`,
        date: today,
        now: Date.now(),
      })
      onClose()
    }
  }

  const handleExport = () => {
    const json = serializeForExport(state)
    const today = new Date().toISOString().slice(0, 10)
    downloadText(`smashqueue_backup_${today}.json`, json)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result
      if (typeof text === 'string') {
        const ok = onImport(text)
        if (ok) {
          setImportStatus('Data berhasil diimpor!')
          setTimeout(() => {
            setImportStatus(null)
            onClose()
          }, 1200)
        } else {
          setImportStatus('Gagal: Format JSON tidak valid untuk SmashQueue.')
        }
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <ModalSheet open={open} onClose={onClose} title="Pengaturan Sesi">
      <div className="flex flex-col gap-5 pb-4">
        {/* Atur Jumlah Lapangan Aktif */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-bold uppercase tracking-wide flex items-center gap-1.5 text-ink">
            <Sliders size={16} />
            <span>Jumlah Lapangan Aktif</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([2, 3, 4] as const).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleSetCourtCount(num)}
                className={`h-12 rounded-lg border-2 font-bold text-sm tracking-wide ${
                  courtCount === num
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-surface text-ink border-line/40'
                }`}
              >
                {num} Lapangan
              </button>
            ))}
          </div>
        </div>

        {/* Aturan per Lapangan */}
        <div className="flex flex-col gap-2">
          <label className="text-sm font-bold uppercase tracking-wide text-ink">
            Aturan Lapangan
          </label>
          <div className="flex flex-col gap-2">
            {state.courts.filter((c) => c.active).map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-lg border border-line/30 bg-paper flex items-center justify-between gap-2"
              >
                <span className="font-bold text-sm text-ink">{c.label}</span>
                <select
                  value={c.rule}
                  onChange={(e) => handleRuleChange(c.id, e.target.value as CourtRule)}
                  className="h-9 px-2 rounded border border-line bg-surface text-ink text-xs font-semibold"
                >
                  <option value="mixed">Campur (Dinamis)</option>
                  <option value="xd">Ganda Campuran (XD)</option>
                  <option value="serious">Khusus Serius</option>
                  <option value="fun">Khusus Have Fun</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Tema Tampilan (Terang / Gelap) */}
        <div className="flex items-center justify-between p-3 rounded-lg border border-line/30 bg-paper">
          <div className="flex flex-col">
            <span className="font-bold text-sm text-ink">Tema Layar</span>
            <span className="text-xs text-muted">Ubah sesuai kondisi cahaya GOR</span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-10 px-3.5 rounded-lg border-2 border-line bg-surface font-bold text-xs flex items-center gap-2 active:translate-y-0.5"
          >
            {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
            <span>{theme === 'dark' ? 'Mode Gelap' : 'Mode Terang'}</span>
          </button>
        </div>

        {/* Backup: Ekspor & Impor */}
        <div className="flex flex-col gap-2 pt-2 border-t border-line/20">
          <label className="text-sm font-bold uppercase tracking-wide text-ink">
            Cadangan Data (Offline Backup)
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="h-11 px-3 rounded-lg border-2 border-line bg-surface font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-paper active:translate-y-0.5"
            >
              <Download size={16} />
              <span>Ekspor JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-11 px-3 rounded-lg border-2 border-line bg-surface font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-paper active:translate-y-0.5"
            >
              <Upload size={16} />
              <span>Impor JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
          {importStatus && (
            <p className="text-xs font-bold text-court">{importStatus}</p>
          )}
        </div>

        {/* Riwayat Sesi Komunitas */}
        <div className="flex flex-col gap-2 pt-2 border-t border-line/20">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-bold text-sm text-ink flex items-center gap-1.5">
                <History size={16} />
                <span>Riwayat Sesi Komunitas</span>
              </span>
              <span className="text-xs text-muted">
                {state.session_history.length > 0
                  ? `${state.session_history.length} sesi tersimpan di HP`
                  : 'Belum ada arsip sesi'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="h-9 px-3 rounded-lg border-2 border-line bg-surface hover:bg-paper font-bold text-xs text-ink active:translate-y-0.5 cursor-pointer"
            >
              Lihat Riwayat
            </button>
          </div>
        </div>

        {/* Ulang Hitungan Main (Tanpa Reset Kehadiran / Tanpa Arsip) */}
        <div className="pt-2 border-t border-line/20 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  'Yakin ingin mengulang semua hitungan main jadi 0x dan menghapus riwayat pertandingan sesi ini? Status Hadir pemain tetap dipertahankan.',
                )
              ) {
                return
              }
              dispatch({ type: 'SESSION_CLEAR_MATCHES', now: Date.now() })
              onClose()
            }}
            className="w-full h-11 rounded-lg border-2 border-line bg-paper text-ink font-bold text-xs flex items-center justify-center gap-2 hover:bg-surface active:translate-y-0.5 cursor-pointer"
          >
            <RotateCcw size={16} strokeWidth={2.5} />
            <span>Ulang Hitungan Main ke 0x (Hapus Tes)</span>
          </button>
          <p className="text-[11px] text-muted text-center">
            Mengosongkan riwayat match & jatah main jadi 0x tanpa menghapus absensi hadir dan tanpa menyimpan arsip.
          </p>
        </div>

        {/* Reset Sesi Harian */}
        <div className="pt-2 border-t border-line/20 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleResetSession}
            className="w-full h-12 rounded-lg border-2 border-danger text-danger font-bold text-sm flex items-center justify-center gap-2 hover:bg-danger/10 active:translate-y-0.5 cursor-pointer"
          >
            <RotateCcw size={18} strokeWidth={2.5} />
            <span>Reset Sesi Harian</span>
          </button>
          <p className="text-[11px] text-muted text-center">
            Pemain tetap ada di daftar, status kehadiran & jatah main kembali ke 0 (diarsipkan ke riwayat).
          </p>
        </div>
      </div>

      {/* Modal Detail Riwayat Sesi */}
      <ModalHistory
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={state.session_history}
        onDelete={(id) => dispatch({ type: 'HISTORY_DELETE', id, now: Date.now() })}
      />
    </ModalSheet>
  )
}
