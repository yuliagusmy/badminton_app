import { useState } from 'react'
import { Calendar, Users, Trophy, Copy, Check, ChevronDown, ChevronUp, History, Trash2 } from 'lucide-react'
import type { SessionHistoryEntry } from '../../state/types'
import { ModalSheet } from './ModalSheet'
import { ConfirmSheet } from './ConfirmSheet'

interface ModalHistoryProps {
  open: boolean
  onClose: () => void
  history: SessionHistoryEntry[]
  onDelete?: (id: string) => void
}

export function ModalHistory({ open, onClose, history, onDelete }: ModalHistoryProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SessionHistoryEntry | null>(null)

  const reversed = [...history].reverse()

  const handleCopyRecap = async (entry: SessionHistoryEntry) => {
    const lines: string[] = []
    lines.push(`🏸 *REKAP SESI BADMINTON*`)
    lines.push(`📅 Tanggal: ${entry.date}`)
    lines.push(`👥 Kehadiran: ${entry.attendance.length} Pemain`)
    lines.push(`⚔️ Total Pertandingan: ${entry.matches.length} Match`)
    lines.push(``)
    lines.push(`*Daftar Kehadiran & Jatah Main:*`)

    // Urutkan pemain dari yang paling banyak main
    const sortedAttendance = [...entry.attendance].sort((a, b) => b.play_count - a.play_count)
    sortedAttendance.forEach((p, idx) => {
      const modeStr = p.mode === 'serious' ? ' (Serius)' : p.mode === 'fun' ? ' (Fun)' : ''
      lines.push(`${idx + 1}. ${p.name}${modeStr} - ${p.play_count}x main`)
    })

    lines.push(``)
    lines.push(`_Dicatat otomatis oleh SmashQueue_ 🏸🔥`)

    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(entry.id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      // Fallback jika permission browser dibatasi
    }
  }

  return (
    <ModalSheet open={open} onClose={onClose} title="Riwayat Sesi Komunitas">
      <div className="flex flex-col gap-4 pb-4">
        <p className="text-sm text-muted">
          Arsip otomatis dari setiap sesi yang telah selesai direset. Tersimpan aman di memori lokal HP Anda.
        </p>

        {reversed.length === 0 ? (
          <div className="p-8 text-center bg-surface border-2 border-line/20 rounded-xl flex flex-col items-center gap-2">
            <History size={36} className="text-muted/60" />
            <p className="font-semibold text-sm text-ink">Belum ada riwayat sesi.</p>
            <p className="text-xs text-muted max-w-xs">
              Saat Anda menekan tombol <strong>"Reset Sesi Harian"</strong> di akhir sesi bermain, seluruh statistik kehadiran & pertandingan akan otomatis diarsipkan ke sini.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {reversed.map((entry) => {
              const isExpanded = expandedId === entry.id
              const isCopied = copiedId === entry.id
              const sorted = [...entry.attendance].sort((a, b) => b.play_count - a.play_count)

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border-2 border-line bg-surface overflow-hidden shadow-xs"
                >
                  {/* Header Kartu Riwayat */}
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                    className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-paper/50 transition select-none"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-court" />
                        <span className="font-bold text-base text-ink">{entry.date}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted">
                        <span className="flex items-center gap-1">
                          <Users size={13} />
                          <strong>{entry.attendance.length}</strong> pemain
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Trophy size={13} />
                          <strong>{entry.matches.length}</strong> match
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleCopyRecap(entry)
                        }}
                        className={`h-9 px-3 rounded-lg border-2 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                          isCopied
                            ? 'bg-court text-on-court border-court'
                            : 'bg-paper border-line text-ink hover:bg-surface'
                        }`}
                        title="Salin ringkasan ke WhatsApp"
                      >
                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                        <span>{isCopied ? 'Tersalin!' : 'Salin Rekap'}</span>
                      </button>

                      {onDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteTarget(entry)
                          }}
                          className="w-10 h-10 rounded-lg border-2 border-danger/50 bg-danger-soft text-danger hover:bg-danger hover:text-white flex items-center justify-center active:scale-95 cursor-pointer"
                          title="Hapus arsip sesi ini"
                          aria-label={`Hapus riwayat sesi ${entry.date}`}
                        >
                          <Trash2 size={15} strokeWidth={2.5} />
                        </button>
                      )}

                      <div className="text-muted p-1">
                        {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                      </div>
                    </div>
                  </div>

                  {/* Rincian Pemain jika dibuka */}
                  {isExpanded && (
                    <div className="p-3.5 border-t border-line/20 bg-paper/60 flex flex-col gap-2.5 text-xs">
                      <div className="flex items-center justify-between font-bold text-ink">
                        <span>Statistik Kehadiran ({entry.attendance.length} orang)</span>
                        <span className="text-muted font-normal text-[11px]">Jatah Main</span>
                      </div>

                      <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 pr-1">
                        {sorted.map((p, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded bg-surface border border-line/30 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-muted font-mono w-4">{idx + 1}.</span>
                              <span className="font-semibold text-ink">{p.name}</span>
                              {p.mode && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-court/10 text-court font-bold">
                                  {p.mode}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-ink bg-paper px-2 py-0.5 rounded border border-line/20">
                              {p.play_count}x
                            </span>
                          </div>
                        ))}
                      </div>

                      <p className="text-[11px] text-muted text-center pt-1 border-t border-line/20">
                        Total {entry.matches.length} set selesai dipertandingkan pada sesi ini.
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ConfirmSheet
        open={deleteTarget !== null}
        title="Hapus Arsip Sesi?"
        message={
          deleteTarget
            ? `Yakin ingin menghapus arsip sesi tanggal ${deleteTarget.date} (${deleteTarget.matches.length} match)?`
            : ''
        }
        confirmLabel="Ya, Hapus Arsip"
        onConfirm={() => {
          if (deleteTarget && onDelete) onDelete(deleteTarget.id)
          setDeleteTarget(null)
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </ModalSheet>
  )
}
