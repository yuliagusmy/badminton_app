import { describe, expect, it } from 'vitest'
import type { CourtRule, Mode, Player, Skill } from '../state/types'
import { bestSplit, partnerKey } from './balance'
import { evaluateComposition, generateMatch, recentPartnerKeys } from './generate'
import { effectiveRule, guardViolations, is3v1 } from './guards'
import { buildQueue } from './queue'

let seq = 0
function mk(
  id: string,
  skill: Skill,
  mode: Mode,
  play_count = 0,
  waiting_since = 1000 + seq++,
  status: Player['status'] = 'waiting',
): Player {
  return {
    id,
    name: id,
    skill,
    present: status !== 'absent',
    mode,
    status,
    play_count,
    waiting_since: status === 'waiting' || status === 'resting' ? waiting_since : null,
    created_at: 1,
  }
}

const ids = (m: { team_a: string[]; team_b: string[] }) => [...m.team_a, ...m.team_b].sort()

function gen(players: Player[], rule: CourtRule, extra = {}) {
  const r = generateMatch(players, { rule, ...extra })
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`)
  return r.match
}

describe('buildQueue', () => {
  it('urut play_count, lalu waktu tunggu, lalu id; hanya waiting', () => {
    const q = buildQueue([
      mk('d', 2, 'fun', 1, 10),
      mk('c', 2, 'fun', 0, 30),
      mk('b', 2, 'fun', 0, 20),
      mk('a', 2, 'fun', 0, 20),
      mk('x', 2, 'fun', 0, 1, 'resting'),
      mk('y', 2, 'fun', 0, 1, 'playing'),
    ])
    expect(q.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('guards', () => {
  const P = (...s: Skill[]) => s.map((k, i) => mk(`g${i}`, k, 'fun'))

  it('is3v1 hanya untuk 3 Jago + 1 Pemula dan 1 Jago + 3 Pemula', () => {
    expect(is3v1(P(3, 3, 3, 1))).toBe(true)
    expect(is3v1(P(3, 1, 1, 1))).toBe(true)
    expect(is3v1(P(3, 3, 1, 1))).toBe(false)
    expect(is3v1(P(3, 3, 3, 2))).toBe(false)
    expect(is3v1(P(1, 1, 1, 2))).toBe(false)
    expect(is3v1(P(3, 2, 1, 1))).toBe(false)
  })

  it('Serius menolak selisih skill 2, boleh 1; relaxed boleh 2', () => {
    expect(guardViolations(P(3, 3, 2, 2), 'serious')).toEqual([])
    expect(guardViolations(P(3, 1, 2, 2), 'serious')).toEqual(['skill_spread'])
    expect(guardViolations(P(3, 1, 2, 2), 'serious', true)).toEqual([])
  })

  it('campur memakai mayoritas mode, seri jadi Have Fun', () => {
    const four = [mk('a', 2, 'serious'), mk('b', 2, 'serious'), mk('c', 2, 'fun'), mk('d', 2, 'fun')]
    expect(effectiveRule('mixed', four)).toBe('fun')
    four[2].mode = 'serious'
    expect(effectiveRule('mixed', four)).toBe('serious')
  })
})

describe('bestSplit (carry balancing)', () => {
  it('2 Jago + 2 Pemula menjadi (Jago+Pemula) vs (Jago+Pemula)', () => {
    const s = bestSplit([mk('a', 3, 'fun'), mk('b', 3, 'fun'), mk('c', 1, 'fun'), mk('d', 1, 'fun')])
    expect(s.diff).toBe(0)
    expect([s.points_a, s.points_b]).toEqual([4, 4])
    for (const team of [s.team_a, s.team_b]) {
      expect(team.some((id) => ['a', 'b'].includes(id))).toBe(true)
      expect(team.some((id) => ['c', 'd'].includes(id))).toBe(true)
    }
  })

  it('seri: hindari pasangan yang baru main bersama', () => {
    const four = [mk('a', 3, 'fun'), mk('b', 3, 'fun'), mk('c', 1, 'fun'), mk('d', 1, 'fun')]
    const s = bestSplit(four, new Set([partnerKey('a', 'c'), partnerKey('b', 'd')]))
    expect(s.repeats).toBe(0)
    expect([...s.team_a, ...s.team_b].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(s.team_a.includes('a') && s.team_a.includes('d')).toBe(true)
  })

  it('tanpa pasangan seimbang sempurna, ambil selisih terkecil', () => {
    const s = bestSplit([mk('a', 3, 'fun'), mk('b', 2, 'fun'), mk('c', 1, 'fun'), mk('d', 1, 'fun')])
    expect(s.diff).toBe(1)
  })
})

describe('generateMatch: Fair Play Guard', () => {
  it('pemain play_count 0 didahulukan atas play_count 2', () => {
    const players = [
      ...['a', 'b', 'c', 'd'].map((id) => mk(id, 2, 'fun', 2)),
      ...['e', 'f', 'g', 'h'].map((id) => mk(id, 2, 'fun', 0)),
    ]
    expect(ids(gen(players, 'fun'))).toEqual(['e', 'f', 'g', 'h'])
  })

  it('pemain yang menunggu paling lama (anchor) selalu ikut', () => {
    const players = [
      mk('a', 2, 'fun', 0, 1),
      mk('b', 3, 'fun', 0, 2),
      mk('c', 3, 'fun', 0, 3),
      mk('d', 3, 'fun', 0, 4),
      mk('e', 1, 'fun', 0, 5),
    ]
    expect(ids(gen(players, 'fun'))).toContain('a')
  })

  it('tidak mengambil play_count > min+1 selama pool masih cukup', () => {
    const players = [
      ...['a', 'b', 'c', 'd'].map((id) => mk(id, 2, 'fun', 0)),
      mk('z', 2, 'fun', 5),
    ]
    expect(ids(gen(players, 'fun'))).not.toContain('z')
  })

  it('pool kecil: pemain play_count tinggi boleh ikut dengan peringatan fair_longgar', () => {
    const players = [...['a', 'b', 'c'].map((id) => mk(id, 2, 'fun', 0)), mk('z', 2, 'fun', 5)]
    const m = gen(players, 'fun')
    expect(ids(m)).toContain('z')
    expect(m.warnings).toContain('fair_longgar')
  })

  it('Rehat, bermain, dan absen dilewati', () => {
    const players = [
      ...['a', 'b', 'c', 'd'].map((id) => mk(id, 2, 'fun', 3)),
      mk('r', 2, 'fun', 0, 1, 'resting'),
      mk('p', 2, 'fun', 0, 1, 'playing'),
      mk('x', 2, 'fun', 0, 1, 'absent'),
    ]
    expect(ids(gen(players, 'fun'))).toEqual(['a', 'b', 'c', 'd'])
  })

  it('excludeIds dihormati', () => {
    const players = ['a', 'b', 'c', 'd', 'e'].map((id) => mk(id, 2, 'fun'))
    expect(ids(gen(players, 'fun', { excludeIds: new Set(['a']) }))).toEqual(['b', 'c', 'd', 'e'])
  })
})

describe('generateMatch: mode Serius', () => {
  it('hanya pemain Serius, dan tidak menyatukan Pemula dengan Jago', () => {
    const players = [
      mk('j1', 3, 'serious', 0, 1),
      mk('p1', 1, 'serious', 0, 2),
      mk('m1', 2, 'serious', 0, 3),
      mk('m2', 2, 'serious', 0, 4),
      mk('j2', 3, 'serious', 0, 5),
      mk('f1', 2, 'fun', 0, 0),
    ]
    const m = gen(players, 'serious')
    const picked = players.filter((p) => ids(m).includes(p.id))
    expect(picked.every((p) => p.mode === 'serious')).toBe(true)
    const skills = picked.map((p) => p.skill)
    expect(Math.max(...skills) - Math.min(...skills)).toBeLessThanOrEqual(1)
  })

  it('melonggarkan selisih skill dengan peringatan jika tidak ada pilihan lain', () => {
    const players = [mk('j1', 3, 'serious'), mk('j2', 3, 'serious'), mk('p1', 1, 'serious'), mk('m1', 2, 'serious')]
    const m = gen(players, 'serious')
    expect(m.warnings).toContain('skill_longgar')
  })
})

describe('generateMatch: mode Have Fun (anti 3v1)', () => {
  it('menolak 3 Jago + 1 Pemula meski antrean menghasilkannya', () => {
    const players = [
      mk('j1', 3, 'fun', 0, 1),
      mk('j2', 3, 'fun', 0, 2),
      mk('j3', 3, 'fun', 0, 3),
      mk('p1', 1, 'fun', 0, 4),
      mk('m1', 2, 'fun', 0, 5),
    ]
    const m = gen(players, 'fun')
    const picked = players.filter((p) => ids(m).includes(p.id))
    expect(is3v1(picked)).toBe(false)
  })

  it('menolak 1 Jago + 3 Pemula', () => {
    const players = [
      mk('j1', 3, 'fun', 0, 1),
      mk('p1', 1, 'fun', 0, 2),
      mk('p2', 1, 'fun', 0, 3),
      mk('p3', 1, 'fun', 0, 4),
      mk('m1', 2, 'fun', 0, 5),
    ]
    const m = gen(players, 'fun')
    expect(ids(m)).toContain('m1')
  })

  it('error jika semua kombinasi pasti 3v1', () => {
    const players = [mk('j1', 3, 'fun'), mk('j2', 3, 'fun'), mk('j3', 3, 'fun'), mk('p1', 1, 'fun')]
    const r = generateMatch(players, { rule: 'fun' })
    expect(r).toMatchObject({ ok: false, code: 'TIDAK_ADA_KOMBINASI_SEIMBANG' })
  })

  it('2 Jago + 2 Pemula lolos dan dibagi (J+P) vs (J+P)', () => {
    const players = [mk('j1', 3, 'fun'), mk('j2', 3, 'fun'), mk('p1', 1, 'fun'), mk('p2', 1, 'fun')]
    const m = gen(players, 'fun')
    const byId = new Map(players.map((p) => [p.id, p]))
    for (const team of [m.team_a, m.team_b]) {
      expect(team.reduce((s, id) => s + (byId.get(id)?.skill ?? 0), 0)).toBe(4)
    }
  })
})

describe('generateMatch: Campur', () => {
  it('mengikuti mode pemain teratas bila cukup 4', () => {
    const players = [
      mk('s1', 2, 'serious', 0, 1),
      mk('f1', 2, 'fun', 0, 2),
      mk('s2', 2, 'serious', 0, 3),
      mk('s3', 2, 'serious', 0, 4),
      mk('f2', 2, 'fun', 0, 5),
      mk('s4', 2, 'serious', 0, 6),
    ]
    const m = gen(players, 'mixed')
    expect(ids(m)).toEqual(['s1', 's2', 's3', 's4'])
    expect(m.warnings).not.toContain('mode_campur')
  })

  it('mengisi kekurangan dari mode lain dengan peringatan mode_campur', () => {
    const players = [
      mk('s1', 2, 'serious', 0, 1),
      mk('s2', 2, 'serious', 0, 2),
      mk('f1', 2, 'fun', 0, 3),
      mk('f2', 2, 'fun', 0, 4),
    ]
    const m = gen(players, 'mixed')
    expect(ids(m)).toEqual(['f1', 'f2', 's1', 's2'])
    expect(m.warnings).toContain('mode_campur')
  })
})

describe('generateMatch: error', () => {
  it('pool kurang dari 4', () => {
    const players = ['a', 'b', 'c'].map((id) => mk(id, 2, 'fun'))
    expect(generateMatch(players, { rule: 'fun' })).toMatchObject({ ok: false, code: 'POOL_KURANG' })
  })

  it('semua Rehat atau Absen', () => {
    const players = [
      ...['a', 'b'].map((id) => mk(id, 2, 'fun', 0, 1, 'resting')),
      ...['c', 'd'].map((id) => mk(id, 2, 'fun', 0, 1, 'absent')),
    ]
    expect(generateMatch(players, { rule: 'mixed' })).toMatchObject({ ok: false, code: 'POOL_KURANG' })
  })

  it('lapangan Serius tanpa pemain Serius', () => {
    const players = ['a', 'b', 'c', 'd'].map((id) => mk(id, 2, 'fun'))
    expect(generateMatch(players, { rule: 'serious' })).toMatchObject({ ok: false, code: 'POOL_KURANG' })
  })
})

describe('evaluateComposition (Manual Swap)', () => {
  it('memberi peringatan 3v1 dan mode tidak sesuai', () => {
    const four = [mk('a', 3, 'fun'), mk('b', 3, 'fun'), mk('c', 3, 'serious'), mk('d', 1, 'fun')]
    const w = evaluateComposition(four, 'fun')
    expect(w).toContain('timpang_3v1')
    expect(w).toContain('mode_tidak_sesuai')
  })

  it('komposisi bersih tanpa peringatan', () => {
    const four = [mk('a', 3, 'fun'), mk('b', 3, 'fun'), mk('c', 1, 'fun'), mk('d', 1, 'fun')]
    expect(evaluateComposition(four, 'fun')).toEqual([])
  })
})

describe('recentPartnerKeys', () => {
  it('mengambil pasangan dari set terakhir saja', () => {
    const fm = (a: [string, string], b: [string, string]) => ({
      court_id: 'c1' as const,
      team_a: a,
      team_b: b,
      started_at: 1,
      ended_at: 2,
    })
    const keys = recentPartnerKeys([fm(['a', 'b'], ['c', 'd']), fm(['e', 'f'], ['g', 'h'])], 1)
    expect(keys.has(partnerKey('e', 'f'))).toBe(true)
    expect(keys.has(partnerKey('a', 'b'))).toBe(false)
  })
})

// PRNG berbiji agar tes properti bisa diulang persis.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('properti: 1000 antrean acak', () => {
  it('tidak ada pemain ganda, guard tidak dilanggar tanpa peringatan, hasil deterministik', () => {
    const rand = rng(42)
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
    const rules: CourtRule[] = ['serious', 'fun', 'mixed']
    let okCount = 0
    for (let n = 0; n < 1000; n++) {
      const size = 4 + Math.floor(rand() * 37)
      const players = Array.from({ length: size }, (_, i) =>
        mk(
          `p${i}`,
          pick([1, 2, 3] as const),
          pick(['serious', 'fun'] as const),
          Math.floor(rand() * 4),
          Math.floor(rand() * 5000),
          rand() < 0.1 ? 'resting' : 'waiting',
        ),
      )
      const rule = pick(rules)
      const a = generateMatch(players, { rule })
      const b = generateMatch(players, { rule })
      expect(b).toEqual(a)
      if (!a.ok) continue
      okCount++
      const picked = ids(a.match)
      expect(new Set(picked).size).toBe(4)
      const four = picked.map((id) => players.find((p) => p.id === id) as Player)
      expect(four.every((p) => p.status === 'waiting')).toBe(true)
      const violations = guardViolations(four, effectiveRule(rule, four))
      if (violations.includes('timpang_3v1')) throw new Error('3v1 lolos')
      if (violations.includes('skill_spread')) expect(a.match.warnings).toContain('skill_longgar')

      const queue = buildQueue(players)
      const poolOk = (p: Player) => rule === 'mixed' || p.mode === rule
      const eligible = queue.filter(poolOk)
      if (rule !== 'mixed' && eligible.length >= 4 && !a.match.warnings.includes('fair_longgar')) {
        const min = eligible[0].play_count
        expect(four.every((p) => p.play_count <= min + 1)).toBe(true)
      }
    }
    expect(okCount).toBeGreaterThan(500)
  })
})

describe('ganda campuran (xd)', () => {
  it('memilih 2 Putra + 2 Putri dan membagi tim menjadi (♂+♀) vs (♂+♀) yang seimbang', () => {
    const players: Player[] = [
      { ...mk('m1', 3, 'fun', 0, 100), gender: 'M' },
      { ...mk('m2', 1, 'fun', 0, 200), gender: 'M' },
      { ...mk('f1', 3, 'fun', 0, 300), gender: 'F' },
      { ...mk('f2', 1, 'fun', 0, 400), gender: 'F' },
      { ...mk('m3', 2, 'fun', 0, 500), gender: 'M' },
    ]
    const res = generateMatch(players, { rule: 'xd' })
    expect(res.ok).toBe(true)
    if (!res.ok) return

    const byId = new Map(players.map((p) => [p.id, p]))
    const teamA = res.match.team_a.map((id) => byId.get(id)!)
    const teamB = res.match.team_b.map((id) => byId.get(id)!)
    expect(new Set(teamA.map((p) => p.gender))).toEqual(new Set(['M', 'F']))
    expect(new Set(teamB.map((p) => p.gender))).toEqual(new Set(['M', 'F']))
    // Carry balancing: (3+1) vs (3+1) = 4 vs 4
    expect(teamA[0].skill + teamA[1].skill).toBe(4)
    expect(teamB[0].skill + teamB[1].skill).toBe(4)
  })

  it('mengembalikan POOL_KURANG jika Putra atau Putri kurang dari 2', () => {
    const players: Player[] = [
      { ...mk('m1', 2, 'fun', 0, 100), gender: 'M' },
      { ...mk('m2', 2, 'fun', 0, 200), gender: 'M' },
      { ...mk('m3', 2, 'fun', 0, 300), gender: 'M' },
      { ...mk('f1', 2, 'fun', 0, 400), gender: 'F' },
    ]
    const res = generateMatch(players, { rule: 'xd' })
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.code).toBe('POOL_KURANG')
      expect(res.message).toMatch(/Putra.*Putri/)
    }
  })
})
