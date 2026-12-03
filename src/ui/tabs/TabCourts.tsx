import { useState } from 'react'
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowLeftRight,
  XCircle,
  Volume2,
  History,
  Trash2,
  ArrowRight,
} from 'lucide-react'
import type { AppState, Court, CourtId, CourtRule, Player } from '../../state/types'
import type { Action } from '../../state/reducer'
import { planMatchForCourt } from '../../state/plan'
import { formatDuration, formatMatchTimer, queueOf } from '../../state/selectors'
import { announceMatch } from '../../utils/announce'
import { SkillBadge, GenderBadge } from '../components/Badges'
import { ModalSheet } from '../components/ModalSheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { useNow } from '../hooks/useNow'

interface TabCourtsProps {
  state: AppState
  dispatch: (action: Action) => void
  onNavigateToQueue: () => void
  onNavigateToRoster: () => void
  onNotify: (tone: 'success' | 'error', text: string) => void
}

export function TabCourts({
  state,
  dispatch,
  onNavigateToQueue,
  onNavigateToRoster,
  onNotify,
}: TabCourtsProps) {
  const activeCourts = state.courts.filter((c) => c.active)
  const hasRunningMatch = activeCourts.some((c) => c.match !== null)
  const now = useNow(1000, hasRunningMatch)
  const playersMap = new Map(state.players.map((p) => [p.id, p]))
  const waitingQueue = queueOf(state)

  // State modal tukar pemain di lapangan aktif
  const [swapCourtId, setSwapCourtId] = useState<CourtId | null>(null)
  const [swapOutId, setSwapOutId] = useState<string | null>(null)
  const [swapInId, setSwapInId] = useState<string | null>(null)

  // ConfirmSheet untuk hapus riwayat pertandingan
  const [deleteTarget, setDeleteTarget] = useState<{ index: number; courtLabel: string } | null>(null)

  const swapCourt = swapCourtId ? state.courts.find((c) => c.id === swapCourtId) ?? null : null
  const swapCourtPlayers = swapCourt?.match
    ? [...swapCourt.match.team_a, ...swapCourt.match.team_b]
        .map((id) => playersMap.get(id))
        .filter((p): p is Player => p !== undefined)
    : []

  const handleOpenSwap = (court: Court) => {
    if (!court.match) return
    setSwapCourtId(court.id)
    setSwapOutId(court.match.team_a[0])
    setSwapInId(null)
  }

  const handleCloseSwap = () => {
    setSwapCourtId(null)
    setSwapOutId(null)
    setSwapInId(null)
  }

  const handleConfirmSwap = () => {
    if (!swapCourtId || !swapOutId || !swapInId) return
    const inName = playersMap.get(swapInId)?.name ?? 'pemain'
    dispatch({
      type: 'MATCH_SWAP_COURT',
      court_id: swapCourtId,
      out_player_id: swapOutId,
      in_player_id: swapInId,
      now: Date.now(),
    })
    handleCloseSwap()
    onNotify('success', `Berhasil tukar masuk ${inName}.`)
  }

  const handleGenerate = (court: Court) => {
    const plan = planMatchForCourt(state, court.id)
    if (!plan.ok) {
      onNotify('error', plan.message)
      return
    }
    dispatch({
      type: 'MATCH_START',
      court_id: court.id,
      team_a: plan.match.team_a,
      team_b: plan.match.team_b,
      reason: plan.match.reason,
      warnings: plan.match.warnings,
      manual: plan.match.manual,
      now: Date.now(),
    })
    onNotify('success', `${court.label} dimulai!`)
  }

  const handleFinish = (court: Court) => {
    dispatch({
      type: 'MATCH_FINISH',
      court_id: court.id,
      now: Date.now(),
    })
    onNotify('success', `${court.label} selesai (+1 main tercatat).`)
  }

  const handleCancel = (court: Court) => {
    dispatch({
      type: 'MATCH_CANCEL',
      court_id: court.id,
      now: Date.now(),
    })
    onNotify('success', `Match di ${court.label} dibatalkan (tidak menambah hitungan).`)
  }

  const waitingCount = waitingQueue.length
  const courtsById = new Map(state.courts.map((c) => [c.id, c.label]))
  const finishedMatchesDesc = state.session_matches
    .map((m, index) => ({ match: m, index }))
    .reverse()

  const formatClock = (ts: number) => {
    const d = new Date(ts)
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }

  return (
    <div className="flex flex-col gap-4 pb-28">
      {/* Banner Preview 4 Orang Berikutnya jika ada */}
      {state.next_match ? (
        <button
          type="button"
          onClick={onNavigateToQueue}
          className="p-3 rounded-xl border-2 border-success/60 bg-success-soft flex items-center justify-between text-left hover:bg-surface active:translate-y-0.5 cursor-pointer"
        >
          <div className="flex flex-col gap-0.5 min-w-0 pr-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-success">
              ✓ Siap Masuk Berikutnya:
            </span>
            <span className="text-sm font-bold text-ink truncate">
              {[...state.next_match.team_a, ...state.next_match.team_b]
                .map((id) => playersMap.get(id)?.name ?? id)
                .join(', ')}
            </span>
          </div>
          <span className="text-xs font-extrabold px-2.5 py-1.5 rounded-lg bg-kok text-on-kok border border-line shrink-0">
            Antrean →
          </span>
        </button>
      ) : null}

      {/* Grid Lapangan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeCourts.map((court) => (
          <CourtCard
            key={court.id}
            court={court}
            state={state}
            now={now}
            playersMap={playersMap}
            waitingCount={waitingCount}
            onGenerate={() => handleGenerate(court)}
            onFinish={() => handleFinish(court)}
            onCancel={() => handleCancel(court)}
            onSwap={() => handleOpenSwap(court)}
            onNavigateToRoster={onNavigateToRoster}
            onNotify={onNotify}
            onRuleChange={(rule) =>
              dispatch({ type: 'COURTS_CONFIG', rules: { [court.id]: rule } })
            }
          />
        ))}
      </div>

      {/* RIWAYAT PERTANDINGAN SESI INI */}
      <section className="rounded-xl border-2 border-line bg-surface p-4 flex flex-col gap-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b-2 border-line/15 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <History size={18} strokeWidth={2.5} className="text-court shrink-0" />
            <h2 className="font-extrabold text-base font-display uppercase tracking-wide text-ink truncate">
              Riwayat Pertandingan ({state.session_matches.length} Set)
            </h2>
          </div>
        </div>

        {finishedMatchesDesc.length === 0 ? (
          <p className="text-xs text-muted text-center py-3">
            Belum ada pertandingan selesai di sesi ini. Setelah menekan <strong>Selesai Main (+1)</strong>, riwayat match akan tercatat di sini.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {finishedMatchesDesc.map(({ match: fm, index }) => {
              const durationMs = Math.max(0, fm.ended_at - fm.started_at)
              const courtLabel = courtsById.get(fm.court_id) ?? fm.court_id.toUpperCase()
              const renderPair = (pair: [string, string]) =>
                pair.map((id, idx) => {
                  const p = playersMap.get(id)
                  return (
                    <span key={id} className="inline-flex items-center gap-1">
                      <GenderBadge gender={p?.gender} />
                      <span className="font-bold text-ink">{p?.name ?? id}</span>
                      {idx === 0 && <span className="text-muted font-normal">&amp;</span>}
                    </span>
                  )
                })

              return (
                <div
                  key={`${fm.court_id}-${fm.ended_at}-${index}`}
                  className="p-3 rounded-lg border border-line/30 bg-paper flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-ink text-paper font-black text-[10px]">
                        #{index + 1}
                      </span>
                      <span className="font-bold text-ink uppercase">{courtLabel}</span>
                      <span>•</span>
                      <span>{formatClock(fm.ended_at)}</span>
                      <span>•</span>
                      <span>{formatDuration(durationMs)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ index, courtLabel })}
                      className="h-8 px-2.5 rounded-lg border border-danger/50 bg-danger-soft text-danger hover:bg-danger hover:text-white text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                      title="Hapus match ini & kurangi 1x jatah main keempat pemain"
                      aria-label={`Hapus riwayat pertandingan ke-${index + 1}`}
                    >
                      <Trash2 size={13} strokeWidth={2.5} />
                      <span>Hapus</span>
                    </button>
                  </div>

                  <div className="text-xs flex flex-wrap items-center gap-x-2 gap-y-1 leading-relaxed">
                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      {renderPair(fm.team_a)}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-court/15 text-court font-black text-[10px] uppercase">
                      VS
                    </span>
                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      {renderPair(fm.team_b)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Modal Tukar Pemain di Lapangan Aktif */}
      <ModalSheet
        open={swapCourt !== null && swapCourt.match !== null}
        onClose={handleCloseSwap}
        title={`Tukar Pemain — ${swapCourt?.label ?? ''}`}
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase text-muted">
              1. Pilih pemain di lapangan yang diganti:
            </span>
            <div className="grid grid-cols-2 gap-2">
              {swapCourtPlayers.map((p) => {
                const isSelected = swapOutId === p.id
                const isTeamA = swapCourt?.match?.team_a.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSwapOutId(p.id)}
                    className={`p-2.5 rounded-lg border-2 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line/30 bg-surface text-ink hover:border-line'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {isTeamA ? 'Tim A' : 'Tim B'}
                    </span>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <GenderBadge gender={p.gender} />
                        <span className="font-bold text-sm truncate">{p.name}</span>
                      </div>
                      <SkillBadge skill={p.skill} />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
            <span className="text-xs font-bold uppercase text-muted">
              2. Pilih pengganti dari antrean ({waitingQueue.length}):
            </span>
            {waitingQueue.length === 0 ? (
              <div className="p-4 rounded-lg bg-danger-soft border border-danger/40 text-center text-xs font-semibold text-danger">
                Tidak ada pemain yang sedang menunggu di antrean.
              </div>
            ) : (
              waitingQueue.map((p) => {
                const isSelected = swapInId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSwapInId(p.id)}
                    className={`p-3 rounded-lg border-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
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
              })
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={handleCloseSwap}
              className="flex-1 h-12 rounded-lg border-2 border-line text-ink font-bold text-sm hover:bg-paper cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!swapOutId || !swapInId}
              onClick={handleConfirmSwap}
              className="flex-1 h-12 rounded-lg bg-kok text-on-kok font-extrabold text-sm tracking-wide border-2 border-line disabled:opacity-40 active:translate-y-0.5 cursor-pointer"
            >
              Konfirmasi Tukar
            </button>
          </div>
        </div>
      </ModalSheet>

      {/* ConfirmSheet Hapus Riwayat Pertandingan */}
      <ConfirmSheet
        open={deleteTarget !== null}
        title="Hapus Riwayat Pertandingan?"
        message={
          deleteTarget
            ? `Hapus riwayat pertandingan #${deleteTarget.index + 1} (${deleteTarget.courtLabel})? Hitungan main keempat pemain akan dikurangi 1x.`
            : ''
        }
        confirmLabel="Ya, Hapus Match"
        onConfirm={() => {
          if (!deleteTarget) return
          dispatch({
            type: 'MATCH_HISTORY_DELETE',
            index: deleteTarget.index,
            now: Date.now(),
          })
          setDeleteTarget(null)
          onNotify('success', 'Riwayat pertandingan dihapus (-1x main).')
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

interface CourtCardProps {
  court: Court
  state: AppState
  now: number
  playersMap: Map<string, Player>
  waitingCount: number
  onGenerate: () => void
  onFinish: () => void
  onCancel: () => void
  onSwap: () => void
  onNavigateToRoster: () => void
  onNotify: (tone: 'success' | 'error', text: string) => void
  onRuleChange: (rule: CourtRule) => void
}

function CourtCard({
  court,
  state,
  now,
  playersMap,
  waitingCount,
  onGenerate,
  onFinish,
  onCancel,
  onSwap,
  onNavigateToRoster,
  onNotify,
  onRuleChange,
}: CourtCardProps) {
  const match = court.match
  const plan = !match ? planMatchForCourt(state, court.id) : null
  const elapsedMs = match?.started_at ? Math.max(0, now - match.started_at) : 0
  const isBlocked = !match && (waitingCount < 4 || (plan !== null && !plan.ok))

  return (
    <div
      className={`rounded-xl border-2 overflow-hidden flex flex-col bg-surface shadow-sm ${
        isBlocked ? 'border-danger/60' : 'border-line'
      }`}
    >
      {/* Court Header */}
      <div className="px-3.5 py-2.5 bg-paper border-b-2 border-line flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-3 h-3 rounded-full border border-line shrink-0 ${
              match ? 'bg-success' : isBlocked ? 'bg-danger' : 'bg-kok'
            }`}
          />
          <h3 className="font-extrabold text-base font-display uppercase tracking-wide text-ink truncate">
            {court.label}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {match && (
            <>
              <button
                type="button"
                onClick={() => {
                  const ok = announceMatch(
                    court.label,
                    match.team_a.map((id) => playersMap.get(id)?.name ?? id),
                    match.team_b.map((id) => playersMap.get(id)?.name ?? id),
                  )
                  if (!ok) {
                    onNotify('error', 'Browser ini tidak mendukung suara otomatis.')
                  }
                }}
                className="w-9 h-9 rounded-lg bg-success-soft border border-success/50 text-success flex items-center justify-center hover:bg-success hover:text-white active:scale-95 cursor-pointer"
                aria-label={`Panggil pemain ${court.label} lewat suara`}
                title="Panggil pemain lewat suara"
              >
                <Volume2 size={17} strokeWidth={2.5} />
              </button>
              <span
                className="text-xs font-mono font-bold px-2 py-1 rounded bg-ink text-paper flex items-center gap-1"
                title="Durasi set berjalan"
              >
                <Clock size={12} strokeWidth={2.5} />
                <span>{formatMatchTimer(elapsedMs)}</span>
              </span>
            </>
          )}
          {match ? (
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-1 rounded border border-line/40 bg-surface text-ink">
              {court.rule === 'serious'
                ? 'Serius'
                : court.rule === 'fun'
                ? 'Have Fun'
                : court.rule === 'xd'
                ? 'XD Campuran'
                : 'Bebas'}
            </span>
          ) : (
            <select
              value={court.rule}
              onChange={(e) => onRuleChange(e.target.value as CourtRule)}
              aria-label={`Aturan ${court.label}`}
              className="h-9 px-2 rounded-lg border-2 border-line/40 bg-surface text-ink text-xs font-bold uppercase tracking-wide cursor-pointer"
            >
              <option value="mixed">Bebas</option>
              <option value="xd">XD Campuran (♂+♀)</option>
              <option value="fun">Have Fun</option>
              <option value="serious">Serius</option>
            </select>
          )}
        </div>
      </div>

      {/* Court Body */}
      {match ? (
        /* Status: SEDANG BERTANDING */
        <div className="flex flex-col flex-1">
          <div className="p-3.5 bg-court text-on-court flex flex-col gap-2.5 relative">
            {/* Tim A */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-on-court/80">
                TIM A
              </span>
              <div className="grid grid-cols-2 gap-2">
                {match.team_a.map((id) => {
                  const p = playersMap.get(id)
                  return (
                    <div
                      key={id}
                      className="p-2 rounded bg-surface/10 border border-on-court/30 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GenderBadge gender={p?.gender} />
                        <span className="font-bold text-sm text-on-court truncate">
                          {p?.name ?? id}
                        </span>
                      </div>
                      {p && (
                        <div className="flex items-center gap-1">
                          <SkillBadge skill={p.skill} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Garis Net */}
            <div className="relative py-0.5 flex items-center justify-center">
              <div className="absolute inset-x-0 h-0.5 bg-on-court/60" />
              <span className="relative px-3 py-0.5 text-[10px] font-black uppercase tracking-widest bg-ink text-paper rounded border border-on-court">
                NET
              </span>
            </div>

            {/* Tim B */}
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-on-court/80">
                TIM B
              </span>
              <div className="grid grid-cols-2 gap-2">
                {match.team_b.map((id) => {
                  const p = playersMap.get(id)
                  return (
                    <div
                      key={id}
                      className="p-2 rounded bg-surface/10 border border-on-court/30 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GenderBadge gender={p?.gender} />
                        <span className="font-bold text-sm text-on-court truncate">
                          {p?.name ?? id}
                        </span>
                      </div>
                      {p && (
                        <div className="flex items-center gap-1">
                          <SkillBadge skill={p.skill} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Info & Aksi Selesai / Tukar / Batal */}
          <div className="p-3 bg-surface flex flex-col gap-2">
            {match.reason && (
              <p className="text-xs text-muted leading-snug">{match.reason}</p>
            )}

            {match.warnings && match.warnings.length > 0 && (
              <div className="p-2 rounded bg-danger-soft border border-danger/40 text-xs font-semibold text-danger flex items-center gap-1.5">
                <AlertTriangle size={15} className="shrink-0" />
                <span>Peringatan: {match.warnings.join(', ')}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onFinish}
              className="w-full h-13 rounded-xl bg-kok text-on-kok font-black text-base tracking-wide border-2 border-line shadow flex items-center justify-center gap-2 active:translate-y-1 cursor-pointer"
            >
              <CheckCircle2 size={21} strokeWidth={2.5} />
              <span>Selesai Main (+1)</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSwap}
                disabled={waitingCount === 0}
                className="h-11 rounded-lg border-2 border-line/40 bg-paper text-ink font-bold text-xs flex items-center justify-center gap-1.5 hover:border-line disabled:opacity-40 active:translate-y-0.5 cursor-pointer"
                title={waitingCount === 0 ? 'Tidak ada pemain di antrean' : 'Tukar pemain di lapangan'}
              >
                <ArrowLeftRight size={14} strokeWidth={2.5} />
                <span>Tukar Pemain</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="h-11 rounded-lg border-2 border-danger/50 bg-danger-soft text-danger font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-danger hover:text-white active:translate-y-0.5 cursor-pointer"
                title="Batalkan match tanpa menambah jatah main"
              >
                <XCircle size={14} strokeWidth={2.5} />
                <span>Batalkan</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Status: KOSONG */
        <div className="p-4 flex flex-col items-center justify-center gap-3 flex-1 min-h-[190px] bg-surface">
          {waitingCount < 4 ? (
            <div className="w-full p-3.5 rounded-xl bg-danger-soft border-2 border-danger/50 text-center flex flex-col items-center gap-2">
              <span className="text-xs font-extrabold uppercase text-danger flex items-center gap-1">
                <XCircle size={15} strokeWidth={2.5} />
                <span>Pemain Belum Cukup ({waitingCount}/4)</span>
              </span>
              <span className="text-xs text-ink">
                Butuh minimal 4 pemain berstatus Hadir untuk memulai permainan.
              </span>
              <button
                type="button"
                onClick={onNavigateToRoster}
                className="h-10 px-4 rounded-lg bg-danger text-white border-2 border-line font-bold text-xs flex items-center gap-1 active:translate-y-0.5 cursor-pointer"
              >
                <span>Buka Absensi</span>
                <ArrowRight size={14} strokeWidth={2.8} />
              </button>
            </div>
          ) : plan && !plan.ok ? (
            <div className="w-full p-3.5 rounded-xl bg-danger-soft border-2 border-danger/50 text-center flex flex-col items-center gap-2">
              <span className="text-xs font-extrabold uppercase text-danger flex items-center gap-1">
                <XCircle size={15} strokeWidth={2.5} />
                <span>Belum Bisa Mulai</span>
              </span>
              <span className="text-xs text-ink leading-relaxed">{plan.message}</span>
              <button
                type="button"
                onClick={onNavigateToRoster}
                className="h-10 px-4 rounded-lg bg-surface text-danger border-2 border-danger font-bold text-xs flex items-center gap-1 active:translate-y-0.5 cursor-pointer"
              >
                <span>Atur di Absensi</span>
                <ArrowRight size={14} strokeWidth={2.8} />
              </button>
            </div>
          ) : (
            <>
              <span className="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-success-soft text-success border border-success/50 flex items-center gap-1">
                <CheckCircle2 size={14} strokeWidth={2.6} />
                <span>Siap Mulai ({waitingCount} Menunggu)</span>
              </span>

              <button
                type="button"
                onClick={onGenerate}
                className="w-full h-14 rounded-xl bg-success text-white font-black text-base tracking-wide border-2 border-line shadow-md flex items-center justify-center gap-2 active:translate-y-1 cursor-pointer"
              >
                <Play size={20} strokeWidth={3} />
                <span>Mulai Main (Pilih 4 Pemain)</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
