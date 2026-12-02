import { useState } from 'react'
import { Plus, Search, Pause, Play, Edit2, Trash2, ClipboardList, CheckCircle2 } from 'lucide-react'
import type { AppState, Mode, Player, Skill } from '../../state/types'
import type { Action } from '../../state/reducer'
import { validatePlayerName } from '../../state/reducer'
import { SkillBadge, ModeBadge } from '../components/Badges'
import { ModalSheet } from '../components/ModalSheet'
import { ModalPasteWhatsApp } from '../components/ModalPasteWhatsApp'

interface TabRosterProps {
  state: AppState
  dispatch: (action: Action) => void
}

export function TabRoster({ state, dispatch }: TabRosterProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'present' | 'absent'>('all')
  const [notice, setNotice] = useState<string | null>(null)

  // Sheet state: WhatsApp import
  const [waOpen, setWaOpen] = useState(false)

  // Sheet state: tambah/edit pemain
  const [addOpen, setAddOpen] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [skillInput, setSkillInput] = useState<Skill>(2)
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Sheet state: pilih mode saat check-in Hadir
  const [checkInPlayer, setCheckInPlayer] = useState<Player | null>(null)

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

  const handleSavePlayer = (e: React.FormEvent) => {
    e.preventDefault()
    const err = validatePlayerName(state, nameInput, editingPlayer?.id)
    if (err) {
      setFormError(err)
      return
    }

    if (editingPlayer) {
      dispatch({
        type: 'PLAYER_EDIT',
        id: editingPlayer.id,
        name: nameInput,
        skill: skillInput,
      })
    } else {
      const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      dispatch({
        type: 'PLAYER_ADD',
        id,
        name: nameInput,
        skill: skillInput,
        now: Date.now(),
      })
    }
    setAddOpen(false)
    setEditingPlayer(null)
    setNameInput('')
    setSkillInput(2)
    setFormError(null)
  }

  const openAdd = () => {
    setEditingPlayer(null)
    setNameInput('')
    setSkillInput(2)
    setFormError(null)
    setAddOpen(true)
  }

  const openEdit = (p: Player) => {
    setEditingPlayer(p)
    setNameInput(p.name)
    setSkillInput(p.skill)
    setFormError(null)
    setAddOpen(true)
  }

  const handleTogglePresent = (p: Player) => {
    if (p.present) {
      if (p.status === 'playing') {
        const ok = window.confirm(
          `${p.name} sedang bermain di lapangan. Jika diabsenkan sekarang, match akan dibatalkan. Lanjut?`
        )
        if (!ok) return
      }
      dispatch({
        type: 'PLAYER_SET_PRESENT',
        id: p.id,
        present: false,
        mode: null,
        now: Date.now(),
      })
    } else {
      // Wajib memilih mode saat Hadir (PRD & PDD)
      setCheckInPlayer(p)
    }
  }

  const handleConfirmMode = (mode: Mode) => {
    if (!checkInPlayer) return
    dispatch({
      type: 'PLAYER_SET_PRESENT',
      id: checkInPlayer.id,
      present: true,
      mode,
      now: Date.now(),
    })
    setCheckInPlayer(null)
  }

  return (
    <div className="flex flex-col gap-4 pb-28">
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

        {/* Filter buttons */}
        <div className="flex border-2 border-line rounded-lg p-1 bg-surface gap-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`flex-1 h-10 rounded font-semibold text-sm tracking-wide ${
              filter === 'all' ? 'bg-ink text-paper' : 'text-ink hover:bg-paper'
            }`}
          >
            Semua ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('present')}
            className={`flex-1 h-10 rounded font-semibold text-sm tracking-wide ${
              filter === 'present' ? 'bg-court text-on-court' : 'text-ink hover:bg-paper'
            }`}
          >
            Hadir ({presentCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('absent')}
            className={`flex-1 h-10 rounded font-semibold text-sm tracking-wide ${
              filter === 'absent' ? 'bg-muted text-paper' : 'text-ink hover:bg-paper'
            }`}
          >
            Absen ({absentCount})
          </button>
        </div>

        {/* Tombol Cepat: Tempel List WhatsApp */}
        <button
          type="button"
          onClick={() => setWaOpen(true)}
          className="w-full h-11 rounded-lg border-2 border-dashed border-court bg-court/10 hover:bg-court/15 text-court font-bold text-sm tracking-wide flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
        >
          <ClipboardList size={18} strokeWidth={2.5} />
          <span>Tempel List WhatsApp (H-4 / Hari H)</span>
        </button>

        {/* Notifikasi feedback impor */}
        {notice && (
          <div className="p-3 rounded-lg bg-court/15 border-2 border-court text-court flex items-center justify-between text-xs font-semibold gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}
      </div>

      {/* Roster List / Empty State */}
      {players.length === 0 ? (
        <div className="p-6 text-center bg-surface border-2 border-line/30 rounded-lg flex flex-col items-center gap-3">
          <p className="font-semibold text-base text-ink">Belum ada pemain di database.</p>
          <p className="text-sm text-muted">
            Sudah ada list pemain di WhatsApp grup dari H-4? Tempel langsung tanpa perlu input satu per satu.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-xs mt-2">
            <button
              type="button"
              onClick={() => setWaOpen(true)}
              className="flex-1 h-12 px-4 rounded-lg bg-court text-on-court font-bold tracking-wide border-2 border-line flex items-center justify-center gap-2 active:translate-y-0.5 cursor-pointer shadow-md"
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
            Tidak ada pemain yang cocok dengan filter atau kata kunci "{search}".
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
                className={`p-3.5 rounded-lg border-2 flex items-center justify-between gap-3 transition-colors ${
                  p.present
                    ? 'bg-surface border-line'
                    : 'bg-paper/80 border-line/30 opacity-75'
                }`}
              >
                {/* Info Pemain */}
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-base text-ink truncate">{p.name}</span>
                    <SkillBadge skill={p.skill} />
                    {p.present && <ModeBadge mode={p.mode} />}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-muted">
                    <span>Main: <strong className="text-ink">{p.play_count}x</strong></span>
                    {isPlaying && (
                      <span className="font-bold text-court flex items-center gap-1">
                        ● Di Lapangan
                      </span>
                    )}
                    {isResting && (
                      <span className="font-bold text-muted flex items-center gap-1">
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
                      className={`w-11 h-11 flex items-center justify-center rounded-lg border-2 ${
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
                    className="w-11 h-11 flex items-center justify-center rounded-lg border-2 border-line/30 bg-surface text-ink hover:border-line"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Edit2 size={16} strokeWidth={2.5} />
                  </button>

                  {/* Toggle Hadir / Absen */}
                  <button
                    type="button"
                    onClick={() => handleTogglePresent(p)}
                    className={`h-11 px-3.5 rounded-lg font-bold text-sm tracking-wide border-2 transition-transform active:translate-y-0.5 ${
                      p.present
                        ? 'bg-court text-on-court border-court'
                        : 'bg-surface text-muted border-line/40 hover:border-line'
                    }`}
                    aria-pressed={p.present}
                  >
                    {p.present ? 'HADIR' : 'ABSEN'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Floating Action Buttons: Tempel WA & Tambah Manual */}
      <div className="fixed bottom-20 right-4 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-40 max-w-md w-full px-4 pointer-events-none flex justify-end gap-2.5">
        <button
          type="button"
          onClick={() => setWaOpen(true)}
          className="pointer-events-auto h-13 px-4 rounded-xl bg-court text-on-court font-bold text-sm tracking-wide border-2 border-line shadow-lg flex items-center gap-2 active:translate-y-1 cursor-pointer"
        >
          <ClipboardList size={19} strokeWidth={2.5} />
          <span>Tempel WA</span>
        </button>
        <button
          type="button"
          onClick={openAdd}
          className="pointer-events-auto h-13 px-4 rounded-xl bg-kok text-on-kok font-extrabold text-sm tracking-wide border-2 border-line shadow-lg flex items-center gap-1.5 active:translate-y-1 cursor-pointer"
        >
          <Plus size={20} strokeWidth={3} />
          <span>+ Manual</span>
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
                  className={`h-12 rounded-lg border-2 font-bold text-xs sm:text-sm tracking-wide ${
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

          <div className="flex gap-2 pt-2">
            {editingPlayer && (
              <button
                type="button"
                onClick={() => {
                  if (editingPlayer.status === 'playing') {
                    alert('Tidak bisa menghapus pemain yang sedang bertanding.')
                    return
                  }
                  if (window.confirm(`Yakin ingin menghapus ${editingPlayer.name}?`)) {
                    dispatch({ type: 'PLAYER_DELETE', id: editingPlayer.id })
                    setAddOpen(false)
                  }
                }}
                className="h-12 px-4 rounded-lg border-2 border-danger text-danger font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-danger/10"
              >
                <Trash2 size={18} strokeWidth={2.5} />
                <span>Hapus</span>
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-12 rounded-lg bg-kok text-on-kok font-extrabold text-base tracking-wide border-2 border-line active:translate-y-0.5"
            >
              Simpan
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal Check-In: Pilih Mode (Wajib, no hidden default) */}
      <ModalSheet
        open={checkInPlayer !== null}
        onClose={() => setCheckInPlayer(null)}
        title="Pilih Mode Main Hari Ini"
      >
        {checkInPlayer && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink leading-relaxed">
              Tandai <strong className="text-base">{checkInPlayer.name}</strong> sebagai Hadir.
              Pilih preferensi bermainnya hari ini:
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmMode('fun')}
                className="p-4 rounded-xl border-2 border-line bg-surface hover:bg-paper text-left flex flex-col gap-1 active:translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-lg text-ink font-display uppercase tracking-wide">
                    Have Fun (Santai)
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-kok text-on-kok border border-line">
                    Direkomendasikan
                  </span>
                </div>
                <p className="text-xs text-muted">
                  Bermain santai, cocok untuk pemula dan pemain jago yang ingin mengimbangi permainan.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleConfirmMode('serious')}
                className="p-4 rounded-xl border-2 border-ink bg-ink text-paper text-left flex flex-col gap-1 active:translate-y-0.5"
              >
                <span className="font-extrabold text-lg font-display uppercase tracking-wide">
                  Serius (Kompetitif)
                </span>
                <p className="text-xs text-paper/80">
                  Reli panjang & tensi tinggi. Hanya dipasangkan dengan level setara (Menengah / Jago).
                </p>
              </button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Modal Tempel List WhatsApp */}
      <ModalPasteWhatsApp
        open={waOpen}
        onClose={() => setWaOpen(false)}
        state={state}
        dispatch={dispatch}
        onSuccess={(count) => {
          setFilter('absent')
          setNotice(`Berhasil mengimpor ${count} pemain dari WhatsApp. Status: Belum Hadir (Absen), siap diverifikasi di Hari-H.`)
        }}
      />
    </div>
  )
}
