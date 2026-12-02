import { useState, useMemo } from 'react'
import { ClipboardList, Check, AlertCircle, Sparkles } from 'lucide-react'
import type { AppState, Skill } from '../../state/types'
import type { Action } from '../../state/reducer'
import { parseWhatsAppRoster, type ParsedWhatsAppPlayer } from '../../utils/whatsappParser'
import { ModalSheet } from './ModalSheet'

interface ModalPasteWhatsAppProps {
  open: boolean
  onClose: () => void
  state: AppState
  dispatch: (action: Action) => void
  onSuccess?: (result: { added: number; checkedIn: number; markedPresent: boolean }) => void
}

export function ModalPasteWhatsApp({
  open,
  onClose,
  state,
  dispatch,
  onSuccess,
}: ModalPasteWhatsAppProps) {
  const [rawText, setRawText] = useState('')
  const [defaultSkill, setDefaultSkill] = useState<Skill>(2)
  const [markPresent, setMarkPresent] = useState(true)

  // Parse secara real-time saat pengguna mengetik/menempel teks
  const { players: parsedPlayers } = useMemo<{ players: ParsedWhatsAppPlayer[] }>(() => {
    if (!rawText.trim()) return { players: [] }
    return parseWhatsAppRoster(rawText, defaultSkill)
  }, [rawText, defaultSkill])

  // Cek duplikasi terhadap pemain yang sudah ada di roster
  const existingByName = useMemo(() => {
    return new Map(state.players.map((p) => [p.name.trim().toLowerCase(), p]))
  }, [state.players])

  const { newPlayers, existingAbsentCount, alreadyPresentCount } = useMemo(() => {
    const fresh: ParsedWhatsAppPlayer[] = []
    let existingAbsent = 0
    let alreadyPresent = 0
    for (const p of parsedPlayers) {
      const existing = existingByName.get(p.cleanName.toLowerCase())
      if (!existing) {
        fresh.push(p)
      } else if (existing.present) {
        alreadyPresent++
      } else {
        existingAbsent++
      }
    }
    return {
      newPlayers: fresh,
      existingAbsentCount: existingAbsent,
      alreadyPresentCount: alreadyPresent,
    }
  }, [parsedPlayers, existingByName])

  const actionableCount = markPresent ? newPlayers.length + existingAbsentCount : newPlayers.length

  const handlePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const clip = await navigator.clipboard.readText()
        if (clip) setRawText(clip)
      }
    } catch {
      // Browser permissions mungkin membatasi, pengguna tetap bisa paste manual ke textarea
    }
  }

  const handleImport = () => {
    if (actionableCount === 0) return

    dispatch({
      type: 'PLAYERS_IMPORT_BULK',
      players: parsedPlayers.map((p) => ({
        name: p.cleanName,
        skill: p.skill,
        hintMode: p.hintMode,
      })),
      now: Date.now(),
      markPresent,
    })

    const added = newPlayers.length
    const checkedIn = markPresent ? newPlayers.length + existingAbsentCount : 0
    setRawText('')
    onClose()
    if (onSuccess) onSuccess({ added, checkedIn, markedPresent: markPresent })
  }

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Tempel List dari WhatsApp"
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Salin seluruh chat list dari grup WA (termasuk nomor, emoji ✅, judul, dll). Bisa dipakai untuk impor pemain baru sekaligus absen massal di Hari-H.
        </p>

        {/* Textarea Input */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="wa-input" className="text-xs font-bold uppercase tracking-wide text-ink">
              Teks Chat WhatsApp
            </label>
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="text-xs font-bold text-court hover:underline flex items-center gap-1 cursor-pointer"
            >
              <ClipboardList size={14} />
              <span>Tempel dari Clipboard</span>
            </button>
          </div>

          <textarea
            id="wa-input"
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Contoh:\nList bulutangkis Kamis (22/10)\n1. Caca✅\n2. Dhika✅\n3. Amell (fun)\n4. payyad (serius)\n5. aguss`}
            className="w-full p-3 rounded-lg border-2 border-line bg-paper text-ink font-mono text-sm leading-relaxed resize-none focus:border-line"
          />
        </div>

        {/* Toggle Langsung Hadir (Hari-H) */}
        <label className="p-3 rounded-lg border-2 border-court/50 bg-court/10 flex items-center justify-between gap-3 cursor-pointer select-none">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-extrabold uppercase tracking-wide text-ink">
              Langsung tandai Hadir (Hari-H)
            </span>
            <span className="text-[11px] text-muted">
              Default <strong className="text-ink">Have Fun</strong> (atau sesuai tulisan <code>(serius)</code> di list). Matikan jika baru H-4.
            </span>
          </div>
          <input
            type="checkbox"
            checked={markPresent}
            onChange={(e) => setMarkPresent(e.target.checked)}
            className="w-5 h-5 accent-court shrink-0 cursor-pointer"
          />
        </label>

        {/* Pilihan Level Default */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold uppercase tracking-wide text-ink">
            Level Default (untuk nama baru)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { level: 1, label: '1 - Pemula' },
              { level: 2, label: '2 - Menengah' },
              { level: 3, label: '3 - Jago' },
            ].map((opt) => (
              <button
                key={opt.level}
                type="button"
                onClick={() => setDefaultSkill(opt.level as Skill)}
                className={`h-11 rounded-lg border-2 font-bold text-xs tracking-wide transition cursor-pointer ${
                  defaultSkill === opt.level
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-surface text-ink border-line/40'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pratinjau Hasil Ekstraksi */}
        {parsedPlayers.length > 0 && (
          <div className="p-3 rounded-lg bg-surface border-2 border-line/40 flex flex-col gap-2">
            <div className="flex items-center justify-between flex-wrap gap-1 text-xs">
              <span className="font-bold text-ink flex items-center gap-1.5">
                <Sparkles size={14} className="text-court" />
                Terdeteksi: <strong>{parsedPlayers.length} nama</strong>
              </span>
              <span className="text-muted text-[11px]">
                {newPlayers.length > 0 && `${newPlayers.length} baru`}
                {newPlayers.length > 0 && existingAbsentCount > 0 && ' · '}
                {existingAbsentCount > 0 &&
                  (markPresent
                    ? `${existingAbsentCount} lama akan ditandai Hadir`
                    : `${existingAbsentCount} sudah ada di roster`)}
                {alreadyPresentCount > 0 && ` · ${alreadyPresentCount} sudah Hadir`}
              </span>
            </div>

            <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1.5 p-1 bg-paper/60 rounded border border-line/20">
              {parsedPlayers.map((p, idx) => {
                const existing = existingByName.get(p.cleanName.toLowerCase())
                const isAlreadyPresent = existing?.present === true
                return (
                  <span
                    key={idx}
                    className={`px-2 py-1 rounded border text-xs font-semibold flex items-center gap-1 ${
                      isAlreadyPresent
                        ? 'bg-paper border-line/20 text-muted line-through'
                        : 'bg-surface border-line/40 text-ink'
                    }`}
                  >
                    <span className="text-muted text-[10px]">{idx + 1}.</span>
                    {p.cleanName}
                    {p.hintMode && (
                      <span className="text-[10px] px-1 rounded bg-court/10 text-court font-bold">
                        {p.hintMode}
                      </span>
                    )}
                  </span>
                )
              })}
              {actionableCount === 0 && (
                <p className="text-xs text-muted p-2 text-center w-full flex items-center justify-center gap-1">
                  <AlertCircle size={13} />
                  <span>
                    {markPresent
                      ? 'Semua nama di list sudah berstatus Hadir.'
                      : 'Semua nama yang terdeteksi sudah terdaftar di roster.'}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Tombol Aksi */}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-12 rounded-lg border-2 border-line/40 bg-surface font-bold text-sm tracking-wide text-ink active:translate-y-0.5 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={actionableCount === 0}
            onClick={handleImport}
            className={`flex-1 h-12 rounded-lg border-2 border-line font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition active:translate-y-0.5 ${
              actionableCount > 0
                ? 'bg-court text-on-court shadow-md cursor-pointer'
                : 'bg-muted/30 text-muted border-line/20 cursor-not-allowed opacity-60'
            }`}
          >
            <Check size={18} strokeWidth={2.5} />
            <span>
              {markPresent
                ? `Hadir (${actionableCount})`
                : `Impor (${actionableCount})`}
            </span>
          </button>
        </div>
      </div>
    </ModalSheet>
  )
}
