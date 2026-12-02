import { generateMatch, evaluateComposition, recentPartnerKeys, type GeneratedMatch } from '../engine/generate'
import type { AppState, CourtId } from './types'

export type PlanResult =
  | { ok: true; match: GeneratedMatch & { manual: boolean }; fromNext: boolean }
  | { ok: false; code: string; message: string }

/**
 * Rencana match untuk satu lapangan, tanpa mengubah state.
 * Next Match dipakai langsung jika hasil tukar manual, atau jika komposisinya
 * cocok dengan aturan lapangan. Selain itu dihitung ulang dengan aturan lapangan.
 */
export function planMatchForCourt(state: AppState, courtId: CourtId): PlanResult {
  const court = state.courts.find((c) => c.id === courtId)
  if (!court || !court.active) return { ok: false, code: 'LAPANGAN_TIDAK_AKTIF', message: 'Lapangan tidak aktif.' }
  if (court.match) return { ok: false, code: 'LAPANGAN_TERISI', message: 'Lapangan sedang dipakai.' }

  const nm = state.next_match
  if (nm) {
    const ids = [...nm.team_a, ...nm.team_b]
    const four = ids.map((id) => state.players.find((p) => p.id === id))
    if (four.every((p) => p && p.status === 'waiting')) {
      const validFour = four as NonNullable<(typeof four)[number]>[]
      const warnings = evaluateComposition(validFour, court.rule)
      const isXdSplitOk =
        court.rule !== 'xd' ||
        (validFour[0].gender !== validFour[1].gender && validFour[2].gender !== validFour[3].gender)
      if (nm.manual || (warnings.length === 0 && isXdSplitOk)) {
        return {
          ok: true,
          fromNext: true,
          match: {
            team_a: nm.team_a,
            team_b: nm.team_b,
            reason: nm.reason,
            warnings: nm.manual ? warnings : nm.warnings,
            manual: nm.manual,
          },
        }
      }
    }
  }

  const r = generateMatch(state.players, {
    rule: court.rule,
    recentPartners: recentPartnerKeys(state.session_matches),
  })
  if (!r.ok) return { ok: false, code: r.code, message: r.message }
  return { ok: true, fromNext: false, match: { ...r.match, manual: false } }
}
