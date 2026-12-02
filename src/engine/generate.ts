import type { CourtRule, FinishedMatch, Pair, Player } from '../state/types.js'
import { partnerKey } from './balance.js'
import { pickBest } from './candidates.js'
import { effectiveRule, guardViolations } from './guards.js'
import { buildQueue } from './queue.js'

export interface GenerateOptions {
  rule: CourtRule
  /** Pasangan "a|b" yang baru bermain bersama. Hanya pemutus seri saat balancing. */
  recentPartners?: ReadonlySet<string>
  /** Pemain yang tidak boleh dipilih, mis. sudah ada di Next Match. */
  excludeIds?: ReadonlySet<string>
}

export interface GeneratedMatch {
  team_a: Pair
  team_b: Pair
  reason: string
  warnings: string[]
}

export type GenerateErrorCode = 'POOL_KURANG' | 'TIDAK_ADA_KOMBINASI_SEIMBANG'

export type GenerateResult =
  | { ok: true; match: GeneratedMatch }
  | { ok: false; code: GenerateErrorCode; message: string }

const RULE_LABEL: Record<CourtRule, string> = {
  serious: 'Serius',
  fun: 'Have Fun',
  mixed: 'Campur',
  xd: 'Ganda Campuran (XD)',
}

/** Pool pemain layak untuk aturan lapangan, sudah urut antrean. */
function eligiblePool(queue: Player[], rule: CourtRule): { pool: Player[]; warnings: string[]; missingMessage?: string } {
  const warnings: string[] = []

  if (rule === 'xd') {
    const gendered = queue.filter((p) => p.gender === 'M' || p.gender === 'F')
    const men = gendered.filter((p) => p.gender === 'M')
    const women = gendered.filter((p) => p.gender === 'F')
    if (men.length < 2 || women.length < 2) {
      return {
        pool: [],
        warnings,
        missingMessage: `Ganda Campuran butuh minimal 2 Putra (♂) & 2 Putri (♀) siap main (saat ini: ${men.length}♂, ${women.length}♀). Tandai gender di tab Absensi.`,
      }
    }
    const min = gendered[0].play_count
    const fair = gendered.filter((p) => p.play_count <= min + 1)
    const fairMen = fair.filter((p) => p.gender === 'M').length
    const fairWomen = fair.filter((p) => p.gender === 'F').length
    if (fairMen >= 2 && fairWomen >= 2) {
      return { pool: fair, warnings }
    }
    warnings.push('fair_longgar')
    return { pool: gendered, warnings }
  }

  let pool: Player[]
  if (rule === 'mixed') {
    // Asumsi A5: ikuti mode pemain teratas, isi kekurangan dari mode lain.
    const lead = queue[0]?.mode
    const same = queue.filter((p) => p.mode === lead)
    pool = same.length >= 4 ? same : queue
  } else {
    pool = queue.filter((p) => p.mode === rule)
  }
  if (pool.length < 4) return { pool, warnings }

  // Fair Play Guard: pemain yang sudah main lebih dari min+1 tidak ikut selama pool masih cukup.
  const min = pool[0].play_count
  const fair = pool.filter((p) => p.play_count <= min + 1)
  if (fair.length >= 4) pool = fair
  else warnings.push('fair_longgar')
  return { pool, warnings }
}

function describe(four: Player[], points: [number, number], rule: CourtRule): string {
  const pcs = four.map((p) => p.play_count)
  const lo = Math.min(...pcs)
  const hi = Math.max(...pcs)
  const played = lo === hi ? `Semua main ${lo} kali` : `Main ${lo}-${hi} kali, yang paling sedikit didahulukan`
  const xdNote = rule === 'xd' ? ' Ganda Campuran (♂+♀ vs ♂+♀).' : ''
  return `${played}.${xdNote} Poin tim ${points[0]} vs ${points[1]}.`
}

export function generateMatch(players: readonly Player[], opts: GenerateOptions): GenerateResult {
  const { rule, recentPartners = new Set<string>(), excludeIds = new Set<string>() } = opts
  const queue = buildQueue(players).filter((p) => !excludeIds.has(p.id))
  const { pool, warnings: poolWarnings, missingMessage } = eligiblePool(queue, rule)

  if (pool.length < 4) {
    return {
      ok: false,
      code: 'POOL_KURANG',
      message: missingMessage ?? `Pemain siap untuk lapangan ${RULE_LABEL[rule]} kurang: ${pool.length} dari 4.`,
    }
  }

  const pick = pickBest(pool, rule, recentPartners)
  if (!pick) {
    return {
      ok: false,
      code: 'TIDAK_ADA_KOMBINASI_SEIMBANG',
      message: 'Tidak ada kombinasi 4 pemain yang memenuhi aturan. Pakai tukar pemain manual.',
    }
  }

  return {
    ok: true,
    match: {
      team_a: pick.split.team_a,
      team_b: pick.split.team_b,
      reason: describe(pick.four, [pick.split.points_a, pick.split.points_b], rule),
      warnings: [...poolWarnings, ...pick.warnings],
    },
  }
}

/** Peringatan untuk komposisi 4 pemain apa pun, dipakai setelah Manual Swap. */
export function evaluateComposition(four: readonly Player[], rule: CourtRule): string[] {
  const warnings: string[] = []
  warnings.push(...guardViolations(four, effectiveRule(rule, four)))
  if (rule === 'xd') {
    if (four.some((p) => p.mode !== four[0].mode)) warnings.push('mode_campur')
  } else if (rule === 'mixed') {
    if (four.some((p) => p.mode !== four[0].mode)) warnings.push('mode_campur')
  } else if (four.some((p) => p.mode !== rule)) {
    warnings.push('mode_tidak_sesuai')
  }
  return warnings
}

/** Pasangan dari beberapa set terakhir, sebagai pemutus seri balancing. */
export function recentPartnerKeys(matches: readonly FinishedMatch[], limit = 12): Set<string> {
  const keys = new Set<string>()
  for (const m of matches.slice(-limit)) {
    keys.add(partnerKey(m.team_a[0], m.team_a[1]))
    keys.add(partnerKey(m.team_b[0], m.team_b[1]))
  }
  return keys
}
