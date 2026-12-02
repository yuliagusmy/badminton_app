import { describe, expect, it } from 'vitest'
import { createInitialState, loadState, serializeForExport, validateState } from './schema'
import type { AppState, Player } from './types'

function player(over: Partial<Player> & { id: string; name: string }): Player {
  return {
    skill: 2,
    present: true,
    mode: 'fun',
    status: 'waiting',
    play_count: 0,
    waiting_since: 1000,
    created_at: 1,
    ...over,
  }
}

function withPlayers(players: Player[]): AppState {
  return { ...createInitialState(), players }
}

describe('createInitialState', () => {
  it('valid dan punya 4 lapangan dengan jumlah aktif sesuai court_count', () => {
    for (const n of [2, 3, 4] as const) {
      const s = createInitialState(n)
      expect(validateState(s)).toEqual([])
      expect(s.courts.filter((c) => c.active)).toHaveLength(n)
    }
  })
})

describe('validateState: pemain', () => {
  it('menerima pemain absen, waiting, resting', () => {
    const s = withPlayers([
      player({ id: 'a', name: 'Ani', present: false, mode: null, status: 'absent', waiting_since: null }),
      player({ id: 'b', name: 'Budi' }),
      player({ id: 'c', name: 'Cici', status: 'resting' }),
    ])
    expect(validateState(s)).toEqual([])
  })

  it('menolak nama ganda tanpa memperhatikan huruf besar/kecil', () => {
    const s = withPlayers([player({ id: 'a', name: 'Ani' }), player({ id: 'b', name: ' ani ' })])
    expect(validateState(s).join()).toMatch(/ganda/)
  })

  it('menolak id ganda', () => {
    const s = withPlayers([player({ id: 'a', name: 'Ani' }), player({ id: 'a', name: 'Budi' })])
    expect(validateState(s).join()).toMatch(/id ganda/)
  })

  it('menolak skill di luar 1..3 dan play_count negatif atau pecahan', () => {
    const bad = withPlayers([
      player({ id: 'a', name: 'Ani', skill: 4 as never }),
      player({ id: 'b', name: 'Budi', play_count: -1 }),
      player({ id: 'c', name: 'Cici', play_count: 1.5 }),
    ])
    expect(validateState(bad)).toHaveLength(3)
  })

  it('menolak tidak hadir tapi status bukan absent, atau hadir tanpa mode', () => {
    const s = withPlayers([
      player({ id: 'a', name: 'Ani', present: false, mode: null, status: 'waiting' }),
      player({ id: 'b', name: 'Budi', mode: null }),
    ])
    const e = validateState(s).join()
    expect(e).toMatch(/tidak hadir tapi status/)
    expect(e).toMatch(/hadir tapi mode kosong/)
  })

  it('menolak waiting tanpa waiting_since', () => {
    const s = withPlayers([player({ id: 'a', name: 'Ani', waiting_since: null })])
    expect(validateState(s).join()).toMatch(/waiting_since kosong/)
  })
})

describe('validateState: match', () => {
  const four = ['a', 'b', 'c', 'd'].map((id) =>
    player({ id, name: id.toUpperCase(), status: 'playing', waiting_since: null }),
  )
  const match = {
    team_a: ['a', 'b'] as [string, string],
    team_b: ['c', 'd'] as [string, string],
    started_at: 5,
    reason: '',
    warnings: [],
    manual: false,
  }

  it('menerima match di lapangan aktif dengan 4 pemain playing', () => {
    const s = withPlayers(four)
    s.courts[0].match = match
    expect(validateState(s)).toEqual([])
  })

  it('menolak pemain playing yang tidak ada di lapangan', () => {
    const s = withPlayers(four)
    expect(validateState(s).join()).toMatch(/tidak ada di lapangan/)
  })

  it('menolak pemain yang sama di dua tempat', () => {
    const s = withPlayers([...four, player({ id: 'e', name: 'E', status: 'playing', waiting_since: null })])
    s.courts[0].match = match
    s.courts[1].match = { ...match, team_a: ['a', 'e'] }
    expect(validateState(s).join()).toMatch(/muncul di/)
  })

  it('menolak match di lapangan nonaktif', () => {
    const s = createInitialState(2)
    s.players = four
    s.courts[3].match = match
    expect(validateState(s).join()).toMatch(/nonaktif/)
  })

  it('next_match harus berisi pemain waiting', () => {
    const s = withPlayers(four.map((p) => ({ ...p, status: 'waiting' as const, waiting_since: 1 })))
    s.next_match = match
    expect(validateState(s)).toEqual([])
    s.players[0].status = 'resting'
    expect(validateState(s).join()).toMatch(/harus berstatus waiting/)
  })
})

describe('loadState', () => {
  it('menolak versi dari masa depan', () => {
    const r = loadState({ ...createInitialState(), schema_version: 99 })
    expect(r.ok).toBe(false)
  })

  it('menolak non-objek', () => {
    expect(loadState(null).ok).toBe(false)
    expect(loadState([]).ok).toBe(false)
    expect(loadState('x').ok).toBe(false)
  })

  it('round trip ekspor lalu muat menghasilkan data sama, tanpa undo', () => {
    const s = createInitialState()
    s.undo = { label: 'x', expires_at: 1, state: { ...s, undo: undefined } as never }
    const r = loadState(JSON.parse(serializeForExport(s)))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toEqual({ ...s, undo: null })
  })
})
