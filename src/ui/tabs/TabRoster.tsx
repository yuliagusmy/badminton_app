import { useState } from 'react'
import {
  Plus,
  Search,
  Pause,
  Play,
  Edit2,
  Trash2,
  ClipboardList,
  CheckCircle2,
  CheckCheck,
  XCircle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  X,
} from 'lucide-react'
import type { AppState, Gender, Player, Skill } from '../../state/types'
import type { Action } from '../../state/reducer'
import { validatePlayerName } from '../../state/reducer'
import { SkillBadge, GenderToggle } from '../components/Badges'
import { ModalSheet } from '../components/ModalSheet'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { ModalPasteWhatsApp } from '../components/ModalPasteWhatsApp'

interface TabRosterProps {
  state: AppState
  dispatch: (action: Action) => void
  onNavigateToCourts: () => void
  onNotify: (tone: 'success' | 'error', text: string) => void
}

export function TabRoster({ state, dispatch, onNavigateToCourts, onNotify }: TabRosterProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'present' | 'absent'>('all')

  // Sheet state: WhatsApp import
  const [waOpen, setWaOpen] = useState(false)

  // Sheet state: tambah/edit pemain
  const [addOpen, setAddOpen] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [skillInput, setSkillInput] = useState<Skill>(2)
  const [genderInput, setGenderInput] = useState<Gender | null>(null)
  const [playCountInput, setPlayCountInput] = useState(0)
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // ConfirmSheet state (pengganti window.confirm)
  const [confirmState, setConfirmState] = useState<{
    title: string
    message: string
    confirmLabel: string
    onConfirm: () => void
  } | null>(null)

  const players = state.players
  const filtered = players.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase())
    if (!matchSearch) return false
    if (filter === 'present') return p.present
    if (filter === 'absent') return !p.present
    return true
  })

  const presentCount = players.filter((p) => p.present).length
  const absentCount = players.length - presentCount
  const anyActiveCourt = state.courts.some((c) => c.match !== null)

  const filteredAbsentIds = filtered.filter((p) => !p.present).map((p) => p.id)
  const filteredPresentIdleIds = filtered
    .filter((p) => p.present && p.status !== 'playing')
    .map((p) => p.id)

  const handleSavePlayer = (e: React.FormEvent) => {
    e.preventDefault()
    const err = validatePlayerName(state, nameInput, editingPlayer?.id)
    if (err) {
      setFormError(err)
      onNotify('error', err)
      return
    }

    if (editingPlayer) {
      dispatch({
        type: 'PLAYER_EDIT',
        id: editingPlayer.id,
        name: nameInput,
        skill: skillInput,
        gender: genderInput,
        play_count: playCountInput,
      })
      onNotify('success', `Data ${nameInput.trim()} diperbarui.`)
    } else {
      const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      dispatch({
        type: 'PLAYER_ADD',
        id,
        name: nameInput,
        skill: skillInput,
        gender: genderInput,
        now: Date.now(),
      })
      onNotify('success', `${nameInput.trim()} ditambahkan ke daftar.`)
    }
    setAddOpen(false)
    setEditingPlayer(null)
    setNameInput('')
    setSkillInput(2)
    setGenderInput(null)
    setPlayCountInput(0)
    setFormError(null)
  }

  const openAdd = () => {
    setEditingPlayer(null)
    setNameInput('')
    setSkillInput(2)
    setGenderInput(null)
    setPlayCountInput(0)
    setFormError(null)
    setAddOpen(true)
  }

  const openEdit = (p: Player) => {
    setEditingPlayer(p)
    setNameInput(p.name)
    setSkillInput(p.skill)
    setGenderInput(p.gender ?? null)
    setPlayCountInput(p.play_count)
    setFormError(null)
    setAddOpen(true)
  }

  // 1-Tap Check-in: langsung Hadir (Hijau, default Have Fun), atau Belum Absen (Merah)
  const handleTogglePresent = (p: Player) => {
    if (p.present) {
      if (p.status === 'playing') {
        setConfirmState({
          title: 'Pemain Sedang Bermain',
          message: `${p.name} sedang bermain di lapangan. Jika diubah ke Belum Absen, pertandingan di lapangan tersebut akan dibatalkan.`,
          confirmLabel: 'Ya, Ubah Absen',
          onConfirm: () => {
            dispatch({
              type: 'PLAYER_SET_PRESENT',
              id: p.id,
              present: false,
              mode: null,
              now: Date.now(),
            })
            setConfirmState(null)
            onNotify('success', `${p.name} diubah ke Belum Absen.`)
          },
        })
        return
      }
      dispatch({
        type: 'PLAYER_SET_PRESENT',
        id: p.id,
        present: false,
        mode: null,
        now: Date.now(),
      })
    } else {
      dispatch({
        type: 'PLAYER_SET_PRESENT',
        id: p.id,
        present: true,
        mode: 'fun',
        now: Date.now(),
      })
    }
  }

  const handleToggleMode = (p: Player) => {
    if (!p.present) return
    const nextMode = p.mode === 'serious' ? 'fun' : 'serious'
    dispatch({
      type: 'PLAYER_SET_MODE',
      id: p.id,
      mode: nextMode,
    })
    onNotify('success', `${p.name} → mode ${nextMode === 'serious' ? 'Serius' : 'Have Fun'}.`)
  }

  const handleBulkPresent = () => {
    if (filteredAbsentIds.length === 0) return
    const count = filteredAbsentIds.length
    dispatch({
      type: 'PLAYERS_SET_PRESENT_BULK',
      ids: filteredAbsentIds,
      present: true,
      mode: 'fun',
      now: Date.now(),
    })
    onNotify('success', `${count} pemain berhasil ditandai Hadir!`)
  }

  const handleBulkAbsent = () => {
    if (filteredPresentIdleIds.length === 0) return
    const ids = filteredPresentIdleIds
    setConfirmState({
      title: 'Ubah ke Belum Absen?',
      message: `Yakin ingin mengubah ${ids.length} pemain menjadi Belum Absen? (Pemain yang sedang bermain di lapangan tidak ikut diubah.)`,
      confirmLabel: `Ya, Absenkan (${ids.length})`,
      onConfirm: () => {
        dispatch({
          type: 'PLAYERS_SET_PRESENT_BULK',
          ids,
          present: false,
          mode: null,
          now: Date.now(),
        })
        setConfirmState(null)
        onNotify('success', `${ids.length} pemain diubah ke Belum Absen.`)
      },
    })
  }

  return (
    <div className="flex flex-col gap-3.5 pb-36">
      {/* BANNER STATUS PANDUAN LANGKAH (HIJAU SIAP / MERAH BELUM CUKUP) */}
      {players.length > 0 && presentCount < 4 && (
        <div className="p-3 rounded-xl bg-danger-soft border-2 border-danger/60 flex items-center gap-2.5">
          <XCircle size={20} className="text-danger shrink-0" />
          <div className="flex flex-col text-xs leading-snug">
            <span className="font-extrabold text-danger uppercase tracking-wide">
              Belum Cukup Pemain ({presentCount}/4 Hadir)
            </span>
            <span className="text-ink">
              Ketuk tombol merah <strong>Belum</strong> pada pemain yang datang, atau tekan <strong>Hadir Semua</strong>.
            </span>
          </div>
        </div>
      )}

      {players.length > 0 && presentCount >= 4 && !anyActiveCourt && (
        <div className="p-3 rounded-xl bg-success-soft border-2 border-success/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={20} className="text-success shrink-0" />
            <div className="flex flex-col text-xs leading-snug">
              <span className="font-extrabold text-success uppercase tracking-wide">
                Siap Main ({presentCount} Orang Hadir)
              </span>
              <span className="text-ink">Lanjut buka Lapangan untuk mulai set.</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateToCourts}
            className="h-9 px-3 rounded-lg bg-success text-white border-2 border-line font-extrabold text-xs flex items-center gap-1 shrink-0 active:translate-y-0.5 cursor-pointer"
          >
            <span>Lapangan</span>
            <ArrowRight size={14} strokeWidth={2.8} />
          </button>
        </div>
      )}

      {/* Header Tools: Search & Filter Tabs */}
      <div className="flex flex-col gap-2">
        <div className="relative">
          <input
            type="text"
            placeholder="Cari nama pemain..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-12 pl-11 pr-4 rounded-lg border-2 border-line/40 bg-surface text-ink text-base focus:border-line"
            aria-label="Cari nama pemain"
          />
          <Search
            size={20}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
        </div>

        {/* Filter buttons dengan pembeda Hijau / Merah */}
        <div className="flex border-2 border-line rounded-lg p-1 bg-surface gap-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`flex-1 h-10 rounded font-bold text-xs sm:text-sm tracking-wide cursor-pointer ${
              filter === 'all' ? 'bg-ink text-paper' : 'text-ink hover:bg-paper'
            }`}
          >
            Semua ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('present')}
            className={`flex-1 h-10 rounded font-bold text-xs sm:text-sm tracking-wide cursor-pointer ${
              filter === 'present'
                ? 'bg-success text-white'
                : 'text-success hover:bg-success-soft'
            }`}
          >
            ✓ Hadir ({presentCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('absent')}
            className={`flex-1 h-10 rounded font-bold text-xs sm:text-sm tracking-wide cursor-pointer ${
              filter === 'absent'
                ? 'bg-danger text-white'
                : 'text-danger hover:bg-danger-soft'
            }`}
          >
            ✕ Belum ({absentCount})
          </button>
        </div>

        {/* Aksi Batch Cepat: Hadir Semua (Hijau) / Absen Semua (Merah) */}
        {players.length > 0 && (filteredAbsentIds.length > 0 || filteredPresentIdleIds.length > 0) && (
          <div className="flex gap-2">
            {filteredAbsentIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkPresent}
                className="flex-1 h-11 px-3 rounded-lg bg-success text-white border-2 border-line font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 active:translate-y-0.5 cursor-pointer"
              >
                <CheckCheck size={16} strokeWidth={2.6} />
                <span>Hadir Semua ({filteredAbsentIds.length})</span>
              </button>
            )}
            {filteredPresentIdleIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkAbsent}
                className="h-11 px-3 rounded-lg bg-danger-soft text-danger border-2 border-danger/60 hover:bg-danger hover:text-white font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 active:translate-y-0.5 cursor-pointer"
                title="Ubah semua pemain yang sedang tidak bertanding menjadi Belum Absen"
              >
                <XCircle size={15} strokeWidth={2.5} />
                <span>Absen Semua ({filteredPresentIdleIds.length})</span>
              </button>
            )}
          </div>
        )}

        {/* Tombol Cepat: Tempel List WhatsApp */}
        <button
          type="button"
          onClick={() => setWaOpen(true)}
          className="w-full h-11 rounded-lg border-2 border-dashed border-court bg-court/10 hover:bg-court/15 text-court font-bold text-sm tracking-wide flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
        >
          <ClipboardList size={18} strokeWidth={2.5} />
          <span>Tempel List WhatsApp (Impor / Absen Massal)</span>
        </button>
      </div>

      {/* Roster List / Empty State */}
      {players.length === 0 ? (
        <div className="p-6 text-center bg-surface border-2 border-line/30 rounded-lg flex flex-col items-center gap-3">
          <p className="font-semibold text-base text-ink">Belum ada pemain di daftar.</p>
          <p className="text-sm text-muted">
            Tempel list nama dari grup WhatsApp untuk langsung memasukkan & mengabsen semua pemain sekaligus.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-xs mt-2">
            <button
              type="button"
              onClick={() => setWaOpen(true)}
              className="flex-1 h-12 px-4 rounded-lg bg-success text-white font-bold tracking-wide border-2 border-line flex items-center justify-center gap-2 active:translate-y-0.5 cursor-pointer shadow-md"
            >
              <ClipboardList size={20} strokeWidth={2.5} />
              <span>Tempel List WA</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="flex-1 h-12 px-4 rounded-lg bg-surface text-ink font-bold tracking-wide border-2 border-line/40 hover:border-line flex items-center justify-center gap-2 active:translate-y-0.5 cursor-pointer"
            >
              <Plus size={20} strokeWidth={2.5} />
              <span>Manual</span>
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6 text-center bg-surface border-2 border-line/20 rounded-lg">
          <p className="text-sm text-muted">
            Tidak ada pemain yang cocok dengan filter atau pencarian "{search}".
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((p) => {
            const isResting = p.status === 'resting'
            const isPlaying = p.status === 'playing'

            return (
              <div
                key={p.id}
                className={`p-3 rounded-lg border-2 border-l-6 flex items-center justify-between gap-2.5 transition-colors ${
                  p.present
                    ? 'bg-surface border-line border-l-success'
                    : 'bg-danger-soft/35 border-danger/45 border-l-danger'
                }`}
              >
                {/* Info Pemain */}
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <GenderToggle
                      gender={p.gender}
                      playerName={p.name}
                      onChange={(gender) =>
                        dispatch({ type: 'PLAYER_SET_GENDER', id: p.id, gender })
                      }
                    />
                    <span className="font-bold text-base text-ink truncate">{p.name}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <SkillBadge skill={p.skill} />
                    {p.present && (
                      <button
                        type="button"
                        onClick={() => handleToggleMode(p)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider rounded border active:scale-95 transition cursor-pointer ${
                          p.mode === 'serious'
                            ? 'bg-ink text-paper border-ink'
                            : 'bg-surface text-ink border-line hover:bg-paper'
                        }`}
                        title="Ketuk untuk ganti mode Have Fun / Serius"
                        aria-label={`Ubah mode ${p.name}, saat ini ${p.mode === 'serious' ? 'Serius' : 'Have Fun'}`}
                      >
                        <span>{p.mode === 'serious' ? 'Serius' : 'Have Fun'}</span>
                        <ArrowLeftRight size={10} strokeWidth={2.8} />
                      </button>
                    )}
                    <span className="text-xs text-muted ml-0.5">
                      Main: <strong className="text-ink">{p.play_count}x</strong>
                    </span>
                    {isPlaying && (
                      <span className="text-xs font-bold text-success flex items-center gap-1">
                        ● Di Lapangan
                      </span>
                    )}
                    {isResting && (
                      <span className="text-xs font-bold text-muted flex items-center gap-1">
                        ⏸ Rehat
                      </span>
                    )}
                  </div>
                </div>

                {/* Aksi Baris */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {p.present && !isPlaying && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatch({
                          type: 'PLAYER_SET_REST',
                          id: p.id,
                          resting: !isResting,
                          now: Date.now(),
                        })
                      }
                      className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 cursor-pointer ${
                        isResting
                          ? 'bg-ink text-paper border-ink'
                          : 'bg-surface text-ink border-line/30 hover:border-line'
                      }`}
                      aria-label={isResting ? `Lanjut mainkan ${p.name}` : `Istirahatkan ${p.name}`}
                      title={isResting ? 'Lanjut main' : 'Istirahat/Rehat'}
                    >
                      {isResting ? <Play size={18} strokeWidth={2.5} /> : <Pause size={18} strokeWidth={2.5} />}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="w-11 h-11 flex items-center justify-center rounded-lg border-2 border-line/30 bg-surface text-ink hover:border-line cursor-pointer"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Edit2 size={16} strokeWidth={2.5} />
                  </button>

                  {/* Toggle Hadir (Hijau) / Belum Absen (Merah) — 1 Ketuk */}
                  <button
                    type="button"
                    onClick={() => handleTogglePresent(p)}
                    className={`h-11 min-w-[92px] px-3 rounded-lg font-extrabold text-xs tracking-wide border-2 transition-transform active:translate-y-0.5 flex items-center justify-center gap-1 cursor-pointer ${
                      p.present
                        ? 'bg-success text-white border-success'
                        : 'bg-danger-soft text-danger border-danger hover:bg-danger hover:text-white'
                    }`}
                    aria-pressed={p.present}
                  >
                    {p.present ? (
                      <>
                        <Check size={15} strokeWidth={3} />
                        <span>HADIR</span>
                      </>
                    ) : (
                      <>
                        <X size={15} strokeWidth={3} />
                        <span>BELUM</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Floating Action Button: Tambah Manual */}
      <div className="fixed bottom-20 right-4 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-40 max-w-2xl w-full px-4 pointer-events-none flex justify-end gap-2">
        <button
          type="button"
          onClick={openAdd}
          className="pointer-events-auto h-12 px-4 rounded-xl bg-kok text-on-kok font-extrabold text-sm tracking-wide border-2 border-line shadow-lg flex items-center gap-1.5 active:translate-y-1 cursor-pointer"
        >
          <Plus size={19} strokeWidth={3} />
          <span>+ Pemain</span>
        </button>
      </div>

      {/* Modal Form Tambah/Edit Pemain */}
      <ModalSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingPlayer ? 'Edit Pemain' : 'Tambah Pemain'}
      >
        <form onSubmit={handleSavePlayer} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="player-name" className="text-sm font-bold uppercase tracking-wide">
              Nama Lengkap / Panggilan
            </label>
            <input
              id="player-name"
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Contoh: Hendra Setiawan"
              className="h-12 px-3.5 rounded-lg border-2 border-line bg-paper text-ink font-semibold"
            />
            {formError && <span className="text-xs font-bold text-danger">{formError}</span>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-bold uppercase tracking-wide">Level Keahlian</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { level: 1, label: 'Pemula (1)' },
                { level: 2, label: 'Menengah (2)' },
                { level: 3, label: 'Jago (3)' },
              ].map((opt) => (
                <button
                  key={opt.level}
                  type="button"
                  onClick={() => setSkillInput(opt.level as Skill)}
                  className={`h-12 rounded-lg border-2 font-bold text-xs sm:text-sm tracking-wide cursor-pointer ${
                    skillInput === opt.level
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-surface text-ink border-line/40'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-bold uppercase tracking-wide">
              Gender (Opsional — untuk Ganda Campuran)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setGenderInput('M')}
                className={`h-11 rounded-lg border-2 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                  genderInput === 'M'
                    ? 'bg-male text-white border-male'
                    : 'bg-male-soft text-male border-male/40'
                }`}
              >
                <span className="text-base leading-none">♂</span>
                <span>Putra</span>
              </button>
              <button
                type="button"
                onClick={() => setGenderInput('F')}
                className={`h-11 rounded-lg border-2 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                  genderInput === 'F'
                    ? 'bg-female text-white border-female'
                    : 'bg-female-soft text-female border-female/40'
                }`}
              >
                <span className="text-base leading-none">♀</span>
                <span>Putri</span>
              </button>
              <button
                type="button"
                onClick={() => setGenderInput(null)}
                className={`h-11 rounded-lg border-2 font-bold text-xs cursor-pointer ${
                  genderInput === null
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-surface text-muted border-line/40'
                }`}
              >
                Belum Diatur
              </button>
            </div>
          </div>

          {editingPlayer && (
            <div className="flex flex-col gap-1.5 pt-1 border-t border-line/20">
              <label className="text-sm font-bold uppercase tracking-wide">
                Koreksi Jumlah Main Sesi Ini
              </label>
              <div className="flex items-center justify-between p-2.5 rounded-lg border-2 border-line/40 bg-paper">
                <span className="text-xs text-muted">
                  Ubah manual jika ada salah catat:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={playCountInput <= 0}
                    onClick={() => setPlayCountInput((c) => Math.max(0, c - 1))}
                    className="w-10 h-10 rounded-lg border-2 border-line bg-surface text-ink font-black text-lg leading-none disabled:opacity-35 active:scale-95 cursor-pointer"
                    aria-label="Kurangi jumlah main"
                  >
                    −
                  </button>
                  <span className="font-mono font-black text-base text-ink w-10 text-center">
                    {playCountInput}x
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlayCountInput((c) => c + 1)}
                    className="w-10 h-10 rounded-lg border-2 border-line bg-surface text-ink font-black text-lg leading-none active:scale-95 cursor-pointer"
                    aria-label="Tambah jumlah main"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            {editingPlayer && (
              <button
                type="button"
                onClick={() => {
                  if (editingPlayer.status === 'playing') {
                    onNotify('error', 'Tidak bisa menghapus pemain yang sedang bermain di lapangan.')
                    return
                  }
                  const target = editingPlayer
                  setAddOpen(false)
                  setConfirmState({
                    title: 'Hapus Pemain?',
                    message: `Yakin ingin menghapus ${target.name} dari daftar pemain?`,
                    confirmLabel: 'Ya, Hapus',
                    onConfirm: () => {
                      dispatch({ type: 'PLAYER_DELETE', id: target.id })
                      setConfirmState(null)
                      onNotify('success', `${target.name} dihapus dari daftar.`)
                    },
                  })
                }}
                className="h-12 px-4 rounded-lg border-2 border-danger bg-danger-soft text-danger font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-danger hover:text-white cursor-pointer"
              >
                <Trash2 size={18} strokeWidth={2.5} />
                <span>Hapus</span>
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-12 rounded-lg bg-kok text-on-kok font-extrabold text-base tracking-wide border-2 border-line active:translate-y-0.5 cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal Tempel List WhatsApp */}
      <ModalPasteWhatsApp
        open={waOpen}
        onClose={() => setWaOpen(false)}
        state={state}
        dispatch={dispatch}
        onSuccess={({ added, checkedIn, markedPresent }) => {
          if (markedPresent) {
            setFilter('present')
            const parts: string[] = []
            if (added > 0) parts.push(`${added} baru`)
            if (checkedIn > 0) parts.push(`${checkedIn} ditandai Hadir`)
            onNotify('success', `Berhasil: ${parts.join(' · ')}!`)
          } else {
            setFilter('absent')
            onNotify('success', `${added} pemain baru disimpan (status Belum Absen).`)
          }
        }}
      />

      {/* Bottom Sheet Konfirmasi Ramah Jempol */}
      <ConfirmSheet
        open={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
