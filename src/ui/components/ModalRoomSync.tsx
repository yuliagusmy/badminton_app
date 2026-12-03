import { useState } from 'react'
import {
  Cloud,
  CloudOff,
  Copy,
  Check,
  Link2,
  LogOut,
  RefreshCw,
  Users,
  AlertTriangle,
  WifiOff,
} from 'lucide-react'
import { ModalSheet } from './ModalSheet'
import { ConfirmSheet } from './ConfirmSheet'
import { normalizeRoomCode } from '../../sync/types'
import type { RoomSyncControls } from '../../sync/useRoomSync'

interface ModalRoomSyncProps {
  open: boolean
  onClose: () => void
  sync: RoomSyncControls
}

export function ModalRoomSync({ open, onClose, sync }: ModalRoomSyncProps) {
  const [joinCode, setJoinCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)

  const shareUrl = sync.roomCode
    ? `${window.location.origin}/?room=${sync.roomCode}`
    : ''

  const handleCopy = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(kind)
      setTimeout(() => setCopiedType(null), 2000)
    } catch {
      // Abaikan jika permission clipboard dibatasi
    }
  }

  const handleCreate = async () => {
    setBusy(true)
    await sync.createRoom()
    setBusy(false)
  }

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!joinCode.trim()) return
    setBusy(true)
    const ok = await sync.joinRoom(joinCode)
    setBusy(false)
    if (ok) {
      setJoinCode('')
    }
  }

  const handleLeave = () => {
    setConfirmLeave(true)
  }

  return (
    <ModalSheet open={open} onClose={onClose} title="Sync Multi-Admin">
      <div className="flex flex-col gap-4 pb-4">
        {sync.syncError && (
          <div className="p-3 rounded-lg bg-danger/10 border-2 border-danger text-danger text-xs font-semibold flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="flex-1">{sync.syncError}</span>
            <button
              type="button"
              onClick={sync.clearSyncError}
              className="text-xs font-bold underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {sync.roomCode ? (
          /* STATE: SUDAH TERHUBUNG KE RUANG */
          <div className="flex flex-col gap-4">
            <div
              className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 text-center ${
                sync.status === 'offline' || sync.status === 'error'
                  ? 'border-danger bg-danger-soft'
                  : 'border-success bg-success-soft'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider ${
                  sync.status === 'offline' || sync.status === 'error'
                    ? 'text-danger'
                    : 'text-success'
                }`}
              >
                {sync.status === 'offline' ? (
                  <>
                    <WifiOff size={15} />
                    <span>✕ Offline — Menunggu Sinyal</span>
                  </>
                ) : sync.status === 'syncing' ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>Menyinkronkan...</span>
                  </>
                ) : (
                  <>
                    <Cloud size={15} />
                    <span>✓ Terhubung Live (Rev #{sync.revision})</span>
                  </>
                )}
              </div>

              <div className="font-mono font-black text-3xl tracking-[0.22em] text-ink bg-surface px-4 py-2 rounded-lg border-2 border-line select-all">
                {sync.roomCode}
              </div>

              {sync.backend && (
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-surface border border-line/40 text-muted">
                  Server: <strong className="text-ink">{sync.backend === 'vps' ? 'VPS Pribadi' : 'Vercel Cloud'}</strong>
                </span>
              )}

              <p className="text-xs text-muted leading-relaxed">
                Kirim kode atau link di bawah ke HP admin lain. Semua perubahan absensi, lapangan, dan antrean akan tersinkron otomatis tiap 3 detik.
              </p>

              {sync.pendingCount > 0 && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-kok text-on-kok border border-line">
                  {sync.pendingCount} perubahan lokal menunggu terkirim
                </span>
              )}
            </div>

            {/* Tombol Salin Link & Kode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCopy(shareUrl, 'link')}
                className="h-12 px-3 rounded-lg bg-kok text-on-kok border-2 border-line font-extrabold text-xs flex items-center justify-center gap-1.5 active:translate-y-0.5 cursor-pointer"
              >
                {copiedType === 'link' ? <Check size={16} /> : <Link2 size={16} />}
                <span>{copiedType === 'link' ? 'Link Tersalin!' : 'Salin Link Admin'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy(sync.roomCode!, 'code')}
                className="h-12 px-3 rounded-lg bg-surface text-ink border-2 border-line font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-paper active:translate-y-0.5 cursor-pointer"
              >
                {copiedType === 'code' ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedType === 'code' ? 'Kode Tersalin!' : 'Salin Kode'}</span>
              </button>
            </div>

            {/* Sinkronisasi Manual & Keluar */}
            <div className="flex gap-2 pt-2 border-t border-line/20">
              <button
                type="button"
                onClick={() => void sync.syncNow()}
                className="flex-1 h-11 rounded-lg border-2 border-line/40 bg-paper text-ink font-bold text-xs flex items-center justify-center gap-1.5 hover:border-line cursor-pointer"
              >
                <RefreshCw size={15} />
                <span>Refresh Sekarang</span>
              </button>
              <button
                type="button"
                onClick={handleLeave}
                className="h-11 px-4 rounded-lg border-2 border-danger/50 text-danger font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-danger/10 cursor-pointer"
              >
                <LogOut size={15} />
                <span>Putuskan</span>
              </button>
            </div>
          </div>
        ) : (
          /* STATE: MODE LOKAL (BELUM TERHUBUNG) */
          <div className="flex flex-col gap-5">
            <div className="p-3.5 rounded-xl bg-paper border-2 border-line/30 flex items-start gap-2.5">
              <CloudOff size={18} className="text-muted shrink-0 mt-0.5" />
              <p className="text-xs text-muted leading-relaxed">
                Saat ini aplikasi berjalan di <strong className="text-ink">Mode Lokal (1 HP)</strong>. Aktifkan ruang sinkronisasi agar 2 HP admin atau lebih bisa mengatur lapangan & absensi secara bersamaan.
              </p>
            </div>

            {/* Opsi 1: Buat Ruang Baru */}
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                1. Mulai Ruang Baru (Dari Data HP Ini)
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreate}
                className="w-full h-13 rounded-xl bg-court text-on-court font-extrabold text-sm tracking-wide border-2 border-line shadow flex items-center justify-center gap-2 disabled:opacity-50 active:translate-y-0.5 cursor-pointer"
              >
                <Users size={18} strokeWidth={2.5} />
                <span>{busy ? 'Membuat Ruang...' : 'Buat Ruang Multi-Admin'}</span>
              </button>
            </div>

            {/* Pemisah */}
            <div className="relative flex items-center justify-center">
              <div className="absolute inset-x-0 h-px bg-line/25" />
              <span className="relative px-3 bg-surface text-[11px] font-bold uppercase tracking-wider text-muted">
                Atau Gabung ke HP Admin Lain
              </span>
            </div>

            {/* Opsi 2: Gabung dengan Kode */}
            <form onSubmit={handleJoin} className="flex flex-col gap-2.5">
              <label htmlFor="room-code-input" className="text-xs font-extrabold uppercase tracking-wider text-ink">
                2. Masukkan Kode Ruang (6 Karakter)
              </label>
              <div className="flex gap-2">
                <input
                  id="room-code-input"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="Contoh: K7M4P9"
                  className="flex-1 h-12 px-3.5 rounded-lg border-2 border-line bg-paper text-ink font-mono font-bold text-base uppercase tracking-[0.2em]"
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={busy || joinCode.length < 6}
                  className="h-12 px-5 rounded-lg bg-kok text-on-kok font-extrabold text-sm border-2 border-line disabled:opacity-40 active:translate-y-0.5 cursor-pointer"
                >
                  Gabung
                </button>
              </div>
              <p className="text-[11px] text-muted">
                Catatan: Bergabung ke ruang akan menyamakan tampilan HP ini dengan data ruang tersebut.
              </p>
            </form>
          </div>
        )}
      </div>

      <ConfirmSheet
        open={confirmLeave}
        title="Putuskan Sinkronisasi?"
        message="Data terakhir tetap aman tersimpan di HP ini, tetapi perubahan selanjutnya tidak lagi tersinkron ke HP admin lain."
        confirmLabel="Ya, Putuskan"
        onConfirm={() => {
          sync.leaveRoom()
          setConfirmLeave(false)
        }}
        onCancel={() => setConfirmLeave(false)}
      />
    </ModalSheet>
  )
}
