import { describe, expect, it } from 'vitest'
import { planMatchForCourt } from './plan'
import { reducer, UNDO_MS, validatePlayerName, type Action } from './reducer'
import { createInitialState, validateState } from './schema'
import type { AppState, CourtId, Mode, Skill } from './types'

let t = 1_000_000
const tick = () => (t += 1000)

function run(state: AppState, ...actions: Action[]): AppState {
  return actions.reduce((s, a) => reducer(s, a), state)
}

function addPlayers(n: number, mode: Mode = 'fun', skills: Skill[] = [2]): { state: AppState; ids: string[] } {
  let s = createInitialState(3)
  const ids: string[] = []
  for (let i = 0; i < n; i++) {
    const id = `p${i}`
    ids.push(id)
    s = run(
      s,
      { type: 'PLAYER_ADD', id, name: `Pemain ${i}`, skill: skills[i % skills.length], now: tick() },
      { type: 'PLAYER_SET_PRESENT', id, present: true, mode, now: tick() },
    )
  }
  return { state: s, ids }
}

function start(s: AppState, court: CourtId): AppState {
  const plan = planMatchForCourt(s, court)
  if (!plan.ok) throw new Error(plan.message)
  return reducer(s, { type: 'MATCH_START', court_id: court, ...plan.match, now: tick() })
}

describe('roster', () => {
  it('menolak nama kosong, terlalu panjang, dan ganda', () => {
    const { state } = addPlayers(1)
    expect(validatePlayerName(state, '  ')).toMatch(/wajib/)
    expect(validatePlayerName(state, 'x'.repeat(41))).toMatch(/40/)
    expect(validatePlayerName(state, 'pemain 0')).toMatch(/dipakai/)
    expect(validatePlayerName(state, 'Pemain 0', 'p0')).toBeNull()
  })

  it('hadir butuh mode, tanpa mode tidak berubah', () => {
    let s = run(createInitialState(), { type: 'PLAYER_ADD', id: 'a', name: 'Ani', skill: 1, now: tick() })
    const before = s
    s = reducer(s, { type: 'PLAYER_SET_PRESENT', id: 'a', present: true, mode: null, now: tick() })
    expect(s).toBe(before)
  })

  it('pemain yang hadir terlambat masuk dengan play_count minimum antrean (A3)', () => {
    let { state: s } = addPlayers(5)
    s = start(s, 'c1')
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    s = run(
      s,
      { type: 'PLAYER_ADD', id: 'late', name: 'Telat', skill: 2, now: tick() },
      { type: 'PLAYER_SET_PRESENT', id: 'late', present: true, mode: 'fun', now: tick() },
    )
    const counts = s.players.filter((p) => p.id !== 'late' && p.status === 'waiting').map((p) => p.play_count)
    expect(s.players.find((p) => p.id === 'late')?.play_count).toBe(Math.min(...counts))
  })

  it('tidak bisa menghapus pemain yang sedang bermain', () => {
    let { state: s, ids } = addPlayers(4)
    s = start(s, 'c1')
    expect(reducer(s, { type: 'PLAYER_DELETE', id: ids[0] })).toBe(s)
  })

  it('Rehat dilewati antrean dan mempertahankan waiting_since (A4)', () => {
    let { state: s } = addPlayers(5)
    const since = s.players[0].waiting_since
    s = reducer(s, { type: 'PLAYER_SET_REST', id: 'p0', resting: true, now: tick() })
    expect(s.players[0].status).toBe('resting')
    s = start(s, 'c1')
    expect(s.players[0].status).toBe('resting')
    s = reducer(s, { type: 'PLAYER_SET_REST', id: 'p0', resting: false, now: tick() })
    expect(s.players[0].waiting_since).toBe(since)
  })

  it('absen saat bermain membatalkan match, 3 lainnya kembali menunggu tanpa +1', () => {
    let { state: s } = addPlayers(4)
    s = start(s, 'c1')
    s = reducer(s, { type: 'PLAYER_SET_PRESENT', id: 'p0', present: false, mode: null, now: tick() })
    expect(s.courts[0].match).toBeNull()
    expect(s.players.filter((p) => p.status === 'waiting')).toHaveLength(3)
    expect(s.players.every((p) => p.play_count === 0)).toBe(true)
    expect(validateState(s)).toEqual([])
  })

  it('PLAYERS_SET_PRESENT_BULK menandai banyak pemain hadir sekaligus dan bisa di-undo', () => {
    let s = createInitialState(3)
    for (let i = 0; i < 6; i++) {
      s = reducer(s, { type: 'PLAYER_ADD', id: `b${i}`, name: `Batch ${i}`, skill: 2, now: tick() })
    }
    const at = tick()
    s = reducer(s, {
      type: 'PLAYERS_SET_PRESENT_BULK',
      ids: s.players.map((p) => p.id),
      present: true,
      mode: 'fun',
      now: at,
    })
    expect(s.players.every((p) => p.present && p.mode === 'fun' && p.status === 'waiting')).toBe(true)
    expect(s.next_match).not.toBeNull()
    expect(validateState(s)).toEqual([])
    s = reducer(s, { type: 'UNDO', now: at + 500 })
    expect(s.players.every((p) => !p.present && p.status === 'absent')).toBe(true)
  })

  it('PLAYERS_IMPORT_BULK dengan markPresent langsung menghadirkan pemain baru dan lama yang cocok', () => {
    let s = reducer(createInitialState(3), {
      type: 'PLAYER_ADD',
      id: 'old1',
      name: 'Caca',
      skill: 1,
      now: tick(),
    })
    s = reducer(s, {
      type: 'PLAYERS_IMPORT_BULK',
      players: [
        { name: 'Caca', skill: 2, hintMode: 'serious' },
        { name: 'Dhika', skill: 2, hintMode: 'fun' },
        { name: 'Payyad', skill: 3, hintMode: 'serious' },
      ],
      now: tick(),
      markPresent: true,
    })
    expect(s.players).toHaveLength(3)
    expect(s.players.every((p) => p.present && p.status === 'waiting')).toBe(true)
    expect(s.players.find((p) => p.name === 'Caca')?.mode).toBe('serious')
    expect(s.players.find((p) => p.name === 'Dhika')?.mode).toBe('fun')
    expect(s.players.find((p) => p.name === 'Payyad')?.mode).toBe('serious')
    expect(validateState(s)).toEqual([])
  })
})

describe('lapangan', () => {
  it('Generate lalu Selesai 1 Set: +1 play_count, kembali ke antrean paling bawah', () => {
    let { state: s } = addPlayers(6)
    s = start(s, 'c1')
    const playing = s.players.filter((p) => p.status === 'playing').map((p) => p.id)
    expect(playing).toHaveLength(4)
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    for (const id of playing) {
      const p = s.players.find((x) => x.id === id)
      expect(p?.play_count).toBe(1)
      expect(p?.status).toBe('waiting')
    }
    expect(s.session_matches).toHaveLength(1)
    // yang belum main kini di depan antrean
    const next = s.next_match
    expect(next).not.toBeNull()
  })

  it('tidak bisa menonaktifkan lapangan yang sedang terisi', () => {
    let { state: s } = addPlayers(4)
    s = reducer(s, { type: 'COURTS_CONFIG', court_count: 4 })
    s = start(s, 'c4')
    const after = reducer(s, { type: 'COURTS_CONFIG', court_count: 2 })
    expect(after.settings.court_count).toBe(4)
  })

  it('aturan lapangan Serius hanya memakai pemain Serius', () => {
    let { state: s } = addPlayers(4, 'fun')
    s = reducer(s, { type: 'COURTS_CONFIG', rules: { c1: 'serious' } })
    const plan = planMatchForCourt(s, 'c1')
    expect(plan.ok).toBe(false)
    if (!plan.ok) expect(plan.code).toBe('POOL_KURANG')
  })

  it('Next Match berisi 4 pemain berikutnya dan berubah setelah lapangan terisi', () => {
    let { state: s } = addPlayers(8)
    const first = s.next_match
    expect(first).not.toBeNull()
    s = start(s, 'c1')
    const second = s.next_match
    const ids = (m: typeof first) => [...(m?.team_a ?? []), ...(m?.team_b ?? [])]
    expect(ids(second).some((id) => ids(first).includes(id))).toBe(false)
  })

  it('MATCH_CANCEL mengosongkan lapangan tanpa menambah play_count dan bisa di-undo', () => {
    let { state: s } = addPlayers(6)
    s = start(s, 'c1')
    const activeMatch = s.courts[0].match
    const cancelledAt = tick()
    s = reducer(s, { type: 'MATCH_CANCEL', court_id: 'c1', now: cancelledAt })
    expect(s.courts[0].match).toBeNull()
    expect(s.players.every((p) => p.status === 'waiting' && p.play_count === 0)).toBe(true)
    expect(s.session_matches).toHaveLength(0)
    expect(s.undo?.label).toBe('Match dibatalkan')
    expect(validateState(s)).toEqual([])
    s = reducer(s, { type: 'UNDO', now: cancelledAt + 500 })
    expect(s.courts[0].match).toEqual(activeMatch)
    expect(s.players.filter((p) => p.status === 'playing')).toHaveLength(4)
  })

  it('MATCH_SWAP_COURT menukar pemain di lapangan dengan pemain antrean dan bisa di-undo', () => {
    let { state: s } = addPlayers(6)
    s = start(s, 'c1')
    const outId = s.courts[0].match!.team_a[0]
    const inPlayer = s.players.find((p) => p.status === 'waiting')!
    const swappedAt = tick()
    s = reducer(s, {
      type: 'MATCH_SWAP_COURT',
      court_id: 'c1',
      out_player_id: outId,
      in_player_id: inPlayer.id,
      now: swappedAt,
    })
    expect(s.courts[0].match?.team_a[0]).toBe(inPlayer.id)
    expect(s.courts[0].match?.manual).toBe(true)
    expect(s.players.find((p) => p.id === outId)?.status).toBe('waiting')
    expect(s.players.find((p) => p.id === inPlayer.id)?.status).toBe('playing')
    expect(validateState(s)).toEqual([])
    s = reducer(s, { type: 'UNDO', now: swappedAt + 500 })
    expect(s.courts[0].match?.team_a[0]).toBe(outId)
    expect(s.players.find((p) => p.id === outId)?.status).toBe('playing')
    expect(s.players.find((p) => p.id === inPlayer.id)?.status).toBe('waiting')
  })
})

describe('undo dan reset', () => {
  it('Undo mengembalikan set yang baru selesai', () => {
    let { state: s } = addPlayers(4)
    s = start(s, 'c1')
    const mid = s
    const finishedAt = tick()
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: finishedAt })
    expect(s.undo?.expires_at).toBe(finishedAt + UNDO_MS)
    s = reducer(s, { type: 'UNDO', now: finishedAt + 500 })
    expect(s.courts[0].match).toEqual(mid.courts[0].match)
    expect(s.players.every((p) => p.play_count === 0)).toBe(true)
    expect(s.undo).toBeNull()
  })

  it('Undo kedaluwarsa tidak mengembalikan apa pun', () => {
    let { state: s } = addPlayers(4)
    s = start(s, 'c1')
    const finishedAt = tick()
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: finishedAt })
    s = reducer(s, { type: 'UNDO', now: finishedAt + UNDO_MS + 1 })
    expect(s.courts[0].match).toBeNull()
    expect(s.undo).toBeNull()
  })

  it('Reset sesi mengarsipkan, mengosongkan, dan bisa di-undo', () => {
    let { state: s } = addPlayers(4)
    s = start(s, 'c1')
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    const now = tick()
    s = reducer(s, { type: 'SESSION_RESET', id: 's1', date: '2026-10-23', now })
    expect(s.session_history).toHaveLength(1)
    expect(s.session_history[0].attendance).toHaveLength(4)
    expect(s.session_history[0].matches).toHaveLength(1)
    expect(s.players.every((p) => !p.present && p.play_count === 0)).toBe(true)
    expect(s.session_matches).toEqual([])
    s = reducer(s, { type: 'UNDO', now: now + 100 })
    expect(s.players.every((p) => p.present)).toBe(true)
    expect(s.session_history).toHaveLength(0)
  })

  it('Reset sesi kosong tidak menambah riwayat', () => {
    const s = reducer(createInitialState(), { type: 'SESSION_RESET', id: 's', date: 'x', now: tick() })
    expect(s.session_history).toHaveLength(0)
  })

  it('MATCH_HISTORY_DELETE menghapus 1 match dan mengurangi play_count 4 pemain (bisa undo)', () => {
    let { state: s } = addPlayers(6)
    s = start(s, 'c1')
    const playedIds = [...s.courts[0].match!.team_a, ...s.courts[0].match!.team_b]
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    expect(s.session_matches).toHaveLength(1)
    const delAt = tick()
    s = reducer(s, { type: 'MATCH_HISTORY_DELETE', index: 0, now: delAt })
    expect(s.session_matches).toHaveLength(0)
    for (const id of playedIds) {
      expect(s.players.find((p) => p.id === id)?.play_count).toBe(0)
    }
    expect(validateState(s)).toEqual([])
    s = reducer(s, { type: 'UNDO', now: delAt + 500 })
    expect(s.session_matches).toHaveLength(1)
    for (const id of playedIds) {
      expect(s.players.find((p) => p.id === id)?.play_count).toBe(1)
    }
  })

  it('SESSION_CLEAR_MATCHES mereset play_count ke 0 tanpa mengubah kehadiran dan tanpa mengarsip', () => {
    let { state: s } = addPlayers(6)
    s = start(s, 'c1')
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    s = start(s, 'c2')
    const clearAt = tick()
    s = reducer(s, { type: 'SESSION_CLEAR_MATCHES', now: clearAt })
    expect(s.session_matches).toHaveLength(0)
    expect(s.session_history).toHaveLength(0)
    expect(s.courts.every((c) => c.match === null)).toBe(true)
    expect(s.players.every((p) => p.present && p.status === 'waiting' && p.play_count === 0)).toBe(true)
    expect(validateState(s)).toEqual([])
  })

  it('HISTORY_DELETE menghapus arsip sesi dan bisa di-undo', () => {
    let { state: s } = addPlayers(4)
    s = start(s, 'c1')
    s = reducer(s, { type: 'MATCH_FINISH', court_id: 'c1', now: tick() })
    s = reducer(s, { type: 'SESSION_RESET', id: 'sess_test', date: '2026-12-02', now: tick() })
    expect(s.session_history).toHaveLength(1)
    const delAt = tick()
    s = reducer(s, { type: 'HISTORY_DELETE', id: 'sess_test', now: delAt })
    expect(s.session_history).toHaveLength(0)
    s = reducer(s, { type: 'UNDO', now: delAt + 500 })
    expect(s.session_history).toHaveLength(1)
  })

  it('PLAYER_EDIT dapat mengoreksi play_count secara manual dengan aman', () => {
    let { state: s } = addPlayers(4)
    s = reducer(s, { type: 'PLAYER_EDIT', id: 'p0', name: 'Pemain 0', skill: 2, play_count: 3 })
    expect(s.players.find((p) => p.id === 'p0')?.play_count).toBe(3)
    // Nilai negatif diabaikan
    s = reducer(s, { type: 'PLAYER_EDIT', id: 'p0', name: 'Pemain 0', skill: 2, play_count: -1 })
    expect(s.players.find((p) => p.id === 'p0')?.play_count).toBe(3)
    expect(validateState(s)).toEqual([])
  })
})

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

describe('properti: urutan aksi acak tidak pernah melanggar invarian ERD', () => {
  it('3000 aksi acak', () => {
    const rand = rng(7)
    const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]
    let s = createInitialState(4)
    const ids = Array.from({ length: 14 }, (_, i) => `p${i}`)
    let now = 5_000_000
    for (let i = 0; i < 14; i++) {
      s = reducer(s, { type: 'PLAYER_ADD', id: ids[i], name: `N${i}`, skill: pick([1, 2, 3] as const), now })
    }
    for (let step = 0; step < 3000; step++) {
      now += Math.floor(rand() * 60_000)
      const id = pick(ids)
      const r = rand()
      let a: Action
      if (r < 0.25) a = { type: 'PLAYER_SET_PRESENT', id, present: rand() < 0.7, mode: pick(['serious', 'fun'] as const), now }
      else if (r < 0.35) a = { type: 'PLAYER_SET_REST', id, resting: rand() < 0.5, now }
      else if (r < 0.45) a = { type: 'PLAYER_SET_MODE', id, mode: pick(['serious', 'fun'] as const) }
      else if (r < 0.5) a = { type: 'PLAYER_EDIT', id, name: `E${id}${step % 3}`, skill: pick([1, 2, 3] as const) }
      else if (r < 0.55) a = { type: 'COURTS_CONFIG', court_count: pick([2, 3, 4] as const), rules: { [pick(['c1', 'c2', 'c3', 'c4'] as const)]: pick(['serious', 'fun', 'mixed'] as const) } }
      else if (r < 0.75) {
        const court = pick(['c1', 'c2', 'c3', 'c4'] as const)
        const plan = planMatchForCourt(s, court)
        a = plan.ok
          ? { type: 'MATCH_START', court_id: court, ...plan.match, now }
          : { type: 'UNDO_CLEAR' }
      } else if (r < 0.86) a = { type: 'MATCH_FINISH', court_id: pick(['c1', 'c2', 'c3', 'c4'] as const), now }
      else if (r < 0.89) a = { type: 'MATCH_CANCEL', court_id: pick(['c1', 'c2', 'c3', 'c4'] as const), now }
      else if (r < 0.92) {
        const court = s.courts.find((c) => c.match !== null)
        const waiting = s.players.find((p) => p.status === 'waiting')
        a =
          court?.match && waiting
            ? {
                type: 'MATCH_SWAP_COURT',
                court_id: court.id,
                out_player_id: pick([...court.match.team_a, ...court.match.team_b]),
                in_player_id: waiting.id,
                now,
              }
            : { type: 'UNDO_CLEAR' }
      } else if (r < 0.96) a = { type: 'UNDO', now }
      else if (r < 0.97) a = { type: 'SESSION_RESET', id: `s${step}`, date: '2026-10-23', now }
      else if (r < 0.985) a = { type: 'PLAYER_DELETE', id }
      else a = { type: 'PLAYER_ADD', id: `x${step}`, name: `Baru${step}`, skill: 2, now }
      s = reducer(s, a)
      const errs = validateState(s)
      if (errs.length) throw new Error(`langkah ${step} ${a.type}: ${errs.slice(0, 3).join('; ')}`)
    }
  })
})
