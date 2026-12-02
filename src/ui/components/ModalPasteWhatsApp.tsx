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
  onSuccess?: (count: number) => void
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

  // Parse secara real-time saat pengguna mengetik/menempel teks
  const { players: parsedPlayers } = useMemo<{ players: ParsedWhatsAppPlayer[] }>(() => {
    if (!rawText.trim()) return { players: [] }
    return parseWhatsAppRoster(rawText, defaultSkill)
  }, [rawText, defaultSkill])

  // Cek duplikasi terhadap pemain yang sudah ada di roster
  const existingNames = useMemo(() => {
    return new Set(state.players.map((p) => p.name.trim().toLowerCase()))
  }, [state.players])

  const { newPlayers, duplicateCount } = useMemo(() => {
    const fresh: ParsedWhatsAppPlayer[] = []
    let dupes = 0
    for (const p of parsedPlayers) {
      if (existingNames.has(p.cleanName.toLowerCase())) {
        dupes++
      } else {
        fresh.push(p)
      }
    }
    return { newPlayers: fresh, duplicateCount: dupes }
  }, [parsedPlayers, existingNames])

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
    if (newPlayers.length === 0) return

    dispatch({
      type: 'PLAYERS_IMPORT_BULK',
      players: newPlayers.map((p) => ({
        name: p.cleanName,
        skill: p.skill,
        hintMode: p.hintMode,
      })),
      now: Date.now(),
    })

    const count = newPlayers.length
    setRawText('')
    onClose()
    if (onSuccess) onSuccess(count)
  }

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Tempel List dari WhatsApp"
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Salin seluruh chat list dari grup WA (termasuk nomor, emoji ✅, judul, dll). Sistem akan mengekstrak nama pemain secara otomatis.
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
              className="text-xs font-bold text-court hover:underline flex items-center gap-1"
            >
              <ClipboardList size={14} />
              <span>Tempel dari Clipboard</span>
            </button>
          </div>

          <textarea
            id="wa-input"
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Contoh:\nList bulutangkis Kamis (22/10)\n1. Caca✅\n2. Dhika✅\n3. Amell (fun)\n4. payyad (serius)\n5. aguss`}
            className="w-full p-3 rounded-lg border-2 border-line bg-paper text-ink font-mono text-sm leading-relaxed resize-none focus:border-line"
          />
        </div>

        {/* Pilihan Level Default */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold uppercase tracking-wide text-ink">
            Level Default (jika tidak tertulis di list)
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
                className={`h-11 rounded-lg border-2 font-bold text-xs tracking-wide transition ${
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
          <div className="p-3 rounded-lg bg-surface border-2 border-line/40 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ink flex items-center gap-1.5">
                <Sparkles size={14} className="text-court" />
                Terdeteksi: <strong>{parsedPlayers.length} nama</strong>
              </span>
              {duplicateCount > 0 && (
                <span className="text-muted flex items-center gap-1">
                  <AlertCircle size={13} className="text-danger" />
                  {duplicateCount} sudah ada di roster (dilewati)
                </span>
              )}
            </div>

            {/* List nama yang siap diimpor */}
            <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 p-1 bg-paper/60 rounded border border-line/20">
              {newPlayers.map((p, idx) => (
                <span
                  key={idx}
                  className="px-2 py-1 rounded bg-surface border border-line/40 text-xs font-semibold text-ink flex items-center gap-1"
                >
                  <span className="text-muted text-[10px]">{idx + 1}.</span>
                  {p.cleanName}
                  {p.hintMode && (
                    <span className="text-[10px] px-1 rounded bg-court/10 text-court font-bold">
                      {p.hintMode}
                    </span>
                  )}
                </span>
              ))}
              {newPlayers.length === 0 && (
                <p className="text-xs text-muted p-2 text-center w-full">
                  Semua nama yang terdeteksi sudah terdaftar di roster.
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
            className="flex-1 h-12 rounded-lg border-2 border-line/40 bg-surface font-bold text-sm tracking-wide text-ink active:translate-y-0.5"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={newPlayers.length === 0}
            onClick={handleImport}
            className={`flex-1 h-12 rounded-lg border-2 border-line font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition active:translate-y-0.5 ${
              newPlayers.length > 0
                ? 'bg-court text-on-court shadow-md cursor-pointer'
                : 'bg-muted/30 text-muted border-line/20 cursor-not-allowed opacity-60'
            }`}
          >
            <Check size={18} strokeWidth={2.5} />
            <span>Impor {newPlayers.length > 0 ? `${newPlayers.length} Pemain` : ''}</span>
          </button>
        </div>
      </div>
    </ModalSheet>
  )
}
