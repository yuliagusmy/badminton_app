import { describe, expect, it } from 'vitest'
import { planMatchForCourt } from '../state/plan'
import { reducer, type Action } from '../state/reducer'
import { createInitialState, loadState, validateState } from '../state/schema'
import { normalizeRoomCode, ROOM_CODE_REGEX } from './types'

describe('sync helpers & multi-admin reducer composition', () => {
  it('normalizeRoomCode membersihkan spasi, tanda hubung, dan huruf kecil', () => {
    expect(normalizeRoomCode(' k7m-4p9 ')).toBe('K7M4P9')
    expect(ROOM_CODE_REGEX.test(normalizeRoomCode('k7m4p9'))).toBe(true)
    expect(ROOM_CODE_REGEX.test(normalizeRoomCode('0O1IAB'))).toBe(false)
    expect(ROOM_CODE_REGEX.test(normalizeRoomCode('ABC'))).toBe(false)
  })

  it('aksi paralel dari 2 admin dapat digabung tanpa saling menimpa', () => {
    let s = createInitialState(3)
    const now = 1_700_000_000_000
    for (let i = 0; i < 5; i++) {
      s = reducer(s, { type: 'PLAYER_ADD', id: `p${i}`, name: `Pemain ${i}`, skill: 2, now: now + i })
      if (i < 4) {
        s = reducer(s, { type: 'PLAYER_SET_PRESENT', id: `p${i}`, present: true, mode: 'fun', now: now + 10 + i })
      }
    }

    // Admin A memulai match di lapangan 1
    const plan = planMatchForCourt(s, 'c1')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return

    const actionAdminA: Action = {
      type: 'MATCH_START',
      court_id: 'c1',
      ...plan.match,
      now: now + 100,
    }
    // Admin B pada saat bersamaan mengabsenkan pemain p4 sebagai Hadir (Serius)
    const actionAdminB: Action = {
      type: 'PLAYER_SET_PRESENT',
      id: 'p4',
      present: true,
      mode: 'serious',
      now: now + 101,
    }

    // Server menerapkan keduanya berurutan pada state terbaru
    const merged = [actionAdminA, actionAdminB].reduce((acc, a) => reducer(acc, a), s)
    expect(validateState(merged)).toEqual([])
    expect(merged.courts[0].match).not.toBeNull()
    expect(merged.players.find((p) => p.id === 'p4')?.present).toBe(true)
    expect(merged.players.find((p) => p.id === 'p4')?.mode).toBe('serious')
  })

  it('PLAYERS_IMPORT_BULK dengan hintMode tetap lolos validasi ERD untuk sinkronisasi cloud', () => {
    const s = reducer(createInitialState(3), {
      type: 'PLAYERS_IMPORT_BULK',
      players: [
        { name: 'Amell', skill: 2, hintMode: 'fun' },
        { name: 'Payyad', skill: 3, hintMode: 'serious' },
      ],
      now: 1_700_000_000_000,
    })
    expect(validateState(s)).toEqual([])
    expect(loadState(s).ok).toBe(true)
  })
})
