import type { Pair, Player } from '../state/types.js'

export interface Split {
  team_a: Pair
  team_b: Pair
  /** Selisih jumlah skill antar tim. 0 berarti seimbang sempurna. */
  diff: number
  /** Berapa pasangan di split ini yang sudah pernah berpasangan baru-baru ini (0..2). */
  repeats: number
  points_a: number
  points_b: number
}

export function partnerKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/**
 * Dari 3 cara membagi 4 pemain menjadi 2 pasang, pilih selisih skill terkecil.
 * Jika `requireXd` bernilai true dan tersedia 2 Putra + 2 Putri, hanya memilih pasangan
 * Ganda Campuran: (Putra + Putri) vs (Putra + Putri).
 * Seri: hindari pasangan yang baru saja bermain bersama. Seri lagi: urutan id.
 */
export function bestSplit(
  four: readonly Player[],
  recentPartners: ReadonlySet<string> = new Set(),
  requireXd = false,
): Split {
  if (four.length !== 4) throw new Error('bestSplit butuh tepat 4 pemain')
  const s = [...four].sort((x, y) => (x.id < y.id ? -1 : 1))
  const allOptions: [number, number, number, number][] = [
    [0, 1, 2, 3],
    [0, 2, 1, 3],
    [0, 3, 1, 2],
  ]

  const xdOptions = requireXd
    ? allOptions.filter(([a1, a2, b1, b2]) => {
        const gA1 = s[a1].gender
        const gA2 = s[a2].gender
        const gB1 = s[b1].gender
        const gB2 = s[b2].gender
        return (
          (gA1 === 'M' || gA1 === 'F') &&
          (gA2 === 'M' || gA2 === 'F') &&
          gA1 !== gA2 &&
          (gB1 === 'M' || gB1 === 'F') &&
          (gB2 === 'M' || gB2 === 'F') &&
          gB1 !== gB2
        )
      })
    : []

  const options = xdOptions.length > 0 ? xdOptions : allOptions
  let best: Split | null = null
  for (const [a1, a2, b1, b2] of options) {
    const pa = s[a1].skill + s[a2].skill
    const pb = s[b1].skill + s[b2].skill
    const repeats =
      (recentPartners.has(partnerKey(s[a1].id, s[a2].id)) ? 1 : 0) +
      (recentPartners.has(partnerKey(s[b1].id, s[b2].id)) ? 1 : 0)
    const cand: Split = {
      team_a: [s[a1].id, s[a2].id],
      team_b: [s[b1].id, s[b2].id],
      diff: Math.abs(pa - pb),
      repeats,
      points_a: pa,
      points_b: pb,
    }
    if (!best || cand.diff < best.diff || (cand.diff === best.diff && cand.repeats < best.repeats)) {
      best = cand
    }
  }
  return best as Split
}
