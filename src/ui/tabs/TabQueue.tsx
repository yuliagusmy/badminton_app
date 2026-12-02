import { useState } from 'react'
import { ArrowLeftRight, Clock, Pause, Play, AlertTriangle, Users } from 'lucide-react'
import type { AppState, Player } from '../../state/types'
import type { Action } from '../../state/reducer'
import { queueOf, restingOf, formatDuration } from '../../state/selectors'
import { SkillBadge, ModeBadge, GenderBadge } from '../components/Badges'
import { ModalSheet } from '../components/ModalSheet'
import { evaluateComposition } from '../../engine/generate'
import { useNow } from '../hooks/useNow'

interface TabQueueProps {
  state: AppState
  dispatch: (action: Action) => void
}

export function TabQueue({ state, dispatch }: TabQueueProps) {
  const queue = queueOf(state)
  const resting = restingOf(state)
  const now = useNow(15_000, queue.length > 0)
  const playersMap = new Map(state.players.map((p) => [p.id, p]))

  // State Manual Swap
  const [swapModalOpen, setSwapModalOpen] = useState(false)
  const [selectedNextSlot, setSelectedNextSlot] = useState<string | null>(null)
  const [selectedQueuePlayerId, setSelectedQueuePlayerId] = useState<string | null>(null)

  const nextMatch = state.next_match
  const nextPlayers = nextMatch
    ? [...nextMatch.team_a, ...nextMatch.team_b]
        .map((id) => playersMap.get(id))
        .filter((p): p is Player => p !== undefined)
    : []

  const handleStartSwap = (playerId: string) => {
    setSelectedNextSlot(playerId)
    setSelectedQueuePlayerId(null)
    setSwapModalOpen(true)
  }

  const handleExecuteSwap = () => {
    if (!nextMatch || !selectedNextSlot || !selectedQueuePlayerId) return

    const replaceInPair = (pair: [string, string], target: string, replacement: string): [string, string] => {
      if (pair[0] === target) return [replacement, pair[1]]
      if (pair[1] === target) return [pair[0], replacement]
      return pair
    }

    const newTeamA = replaceInPair(nextMatch.team_a, selectedNextSlot, selectedQueuePlayerId)
    const newTeamB = replaceInPair(nextMatch.team_b, selectedNextSlot, selectedQueuePlayerId)

    const swappedFourIds = [...newTeamA, ...newTeamB]
    const swappedFour = swappedFourIds
      .map((id) => playersMap.get(id))
      .filter((p): p is Player => p !== undefined)

    const warnings = evaluateComposition(swappedFour, 'mixed')

    dispatch({
      type: 'MATCH_SWAP_NEXT',
      match: {
        team_a: newTeamA,
        team_b: newTeamB,
        started_at: null,
        reason: 'Hasil tukar pemain manual oleh Admin.',
        warnings,
        manual: true,
      },
    })
    setSwapModalOpen(false)
    setSelectedNextSlot(null)
    setSelectedQueuePlayerId(null)
  }

  return (
    <div className="flex flex-col gap-5 pb-28">
      {/* KOTAK NEXT MATCH (PREVIEW PERSIAPAN) */}
      <div className="rounded-xl border-2 border-line bg-surface p-4 flex flex-col gap-3 shadow-sm">
        <div className="flex items-center justify-between border-b-2 border-line/20 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-kok border border-line" />
            <h2 className="font-extrabold text-base font-display uppercase tracking-wide text-ink">
              Next Match (Persiapan Lapangan)
            </h2>
          </div>
          {nextMatch?.manual && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-ink text-paper">
              Tukar Manual
            </span>
          )}
        </div>

        {nextMatch ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted leading-relaxed">
              {nextMatch.reason}
            </p>

            {nextMatch.warnings && nextMatch.warnings.length > 0 && (
              <div className="p-2 rounded bg-danger/10 border border-danger/30 text-xs font-semibold text-danger flex items-center gap-1.5">
                <AlertTriangle size={15} className="shrink-0" />
                <span>Peringatan: {nextMatch.warnings.join(', ')}</span>
              </div>
            )}

            {/* Daftar 4 Pemain Terpilih */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {nextPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg border-2 border-line/40 bg-paper flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-ink text-paper font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <GenderBadge gender={p.gender} />
                    <span className="font-bold text-sm text-ink truncate">{p.name}</span>
                    <SkillBadge skill={p.skill} />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartSwap(p.id)}
                    className="h-8 px-2 rounded border border-line/40 bg-surface text-ink text-xs font-bold hover:border-line flex items-center gap-1 shrink-0"
                    title={`Tukar ${p.name}`}
                  >
                    <ArrowLeftRight size={13} />
                    <span>Tukar</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center bg-paper rounded-lg border border-line/30 flex flex-col items-center gap-1">
            <span className="text-xs font-bold text-muted uppercase">Belum Ada Preview</span>
            <span className="text-xs text-ink">
              Minimal butuh 4 pemain berstatus Hadir untuk membuat preview antrean berikutnya.
            </span>
          </div>
        )}
      </div>

      {/* DAFTAR LIVE QUEUE (ANTREAN MENUNGGU) */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-extrabold text-base font-display uppercase tracking-wide text-ink flex items-center gap-1.5">
            <Users size={18} />
            <span>Pemain Menunggu ({queue.length})</span>
          </h3>
          <span className="text-xs text-muted font-medium">Urutan prioritas main</span>
        </div>

        {queue.length === 0 ? (
          <div className="p-8 text-center bg-surface border-2 border-line/30 rounded-lg">
            <p className="text-sm text-muted">
              Tidak ada pemain yang sedang mengantre saat ini.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {queue.map((p, index) => {
              const waitDuration = p.waiting_since ? now - p.waiting_since : 0

              return (
                <div
                  key={p.id}
                  className="p-3 rounded-lg border-2 border-line bg-surface flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-paper border border-line/40 font-extrabold text-sm text-ink flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <GenderBadge gender={p.gender} />
                        <span className="font-bold text-base text-ink truncate">{p.name}</span>
                        <SkillBadge skill={p.skill} />
                        <ModeBadge mode={p.mode} />
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted">
                        <span>Main: <strong className="text-ink">{p.play_count}x</strong></span>
                        <span className="flex items-center gap-1">
                          <Clock size={12} />
                          <span>{formatDuration(waitDuration)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: 'PLAYER_SET_REST',
                        id: p.id,
                        resting: true,
                        now: Date.now(),
                      })
                    }
                    className="h-10 px-3 rounded-lg border-2 border-line/30 bg-paper text-ink text-xs font-bold hover:border-line flex items-center gap-1.5 shrink-0"
                    title="Istirahatkan pemain ini"
                  >
                    <Pause size={14} strokeWidth={2.5} />
                    <span>Rehat</span>
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* DAFTAR SEDANG REHAT / ISTIRAHAT */}
      {resting.length > 0 && (
        <div className="flex flex-col gap-2.5 mt-2 pt-4 border-t-2 border-line/20">
          <h3 className="font-extrabold text-sm font-display uppercase tracking-wide text-muted px-1">
            Sedang Rehat / Istirahat ({resting.length})
          </h3>
          <div className="flex flex-col gap-2">
            {resting.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-lg border-2 border-line/30 bg-paper/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GenderBadge gender={p.gender} />
                  <span className="font-bold text-sm text-muted truncate">{p.name}</span>
                  <SkillBadge skill={p.skill} />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'PLAYER_SET_REST',
                      id: p.id,
                      resting: false,
                      now: Date.now(),
                    })
                  }
                  className="h-9 px-3 rounded-lg border-2 border-line bg-surface text-ink text-xs font-bold hover:bg-paper flex items-center gap-1.5 shrink-0"
                >
                  <Play size={14} strokeWidth={2.5} />
                  <span>Lanjut Main</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL MANUAL SWAP */}
      <ModalSheet
        open={swapModalOpen}
        onClose={() => setSwapModalOpen(false)}
        title="Tukar Pemain Next Match"
      >
        <div className="flex flex-col gap-4">
          <p className="text-xs text-muted leading-relaxed">
            Pilih satu pemain dari daftar antrean untuk menggantikan pemain terpilih:
          </p>

          <div className="p-3 rounded-lg bg-paper border border-line">
            <span className="text-xs font-bold uppercase text-muted block mb-1">
              Pemain yang akan diganti:
            </span>
            <span className="font-bold text-base text-ink">
              {playersMap.get(selectedNextSlot ?? '')?.name}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto">
            <span className="text-xs font-bold uppercase text-muted">
              Pilih Pengganti dari Antrean:
            </span>
            {queue
              .filter((p) => !nextPlayers.some((np) => np.id === p.id))
              .map((p) => {
                const isSelected = selectedQueuePlayerId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedQueuePlayerId(p.id)}
                    className={`p-3 rounded-lg border-2 text-left flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line/30 bg-surface text-ink hover:border-line'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <GenderBadge gender={p.gender} />
                      <span className="font-bold text-sm truncate">{p.name}</span>
                      <SkillBadge skill={p.skill} />
                    </div>
                    <span className="text-xs opacity-80 shrink-0">
                      Main {p.play_count}x
                    </span>
                  </button>
                )
              })}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSwapModalOpen(false)}
              className="flex-1 h-12 rounded-lg border-2 border-line text-ink font-bold text-sm hover:bg-paper"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!selectedQueuePlayerId}
              onClick={handleExecuteSwap}
              className="flex-1 h-12 rounded-lg bg-kok text-on-kok font-extrabold text-sm tracking-wide border-2 border-line disabled:opacity-40 active:translate-y-0.5"
            >
              Konfirmasi Tukar
            </button>
          </div>
        </div>
      </ModalSheet>
    </div>
  )
}
