import type { CourtRule, Player } from '../state/types.js'

export type GuardRule = 'serious' | 'fun'

export type GuardViolation = 'timpang_3v1' | 'skill_spread'

/** Pola 3 Jago + 1 Pemula atau 1 Jago + 3 Pemula. Menengah netral. */
export function is3v1(four: readonly Player[]): boolean {
  const jago = four.filter((p) => p.skill === 3).length
  const pemula = four.filter((p) => p.skill === 1).length
  return (jago === 3 && pemula === 1) || (jago === 1 && pemula === 3)
}

export function skillSpread(four: readonly Player[]): number {
  const skills = four.map((p) => p.skill)
  return Math.max(...skills) - Math.min(...skills)
}

/** Lapangan campur memakai aturan mode mayoritas. Seri 2 lawan 2 memakai Have Fun (lebih longgar). */
export function effectiveRule(rule: CourtRule, four: readonly Player[]): GuardRule {
  if (rule !== 'mixed') return rule
  const serious = four.filter((p) => p.mode === 'serious').length
  return serious > four.length - serious ? 'serious' : 'fun'
}

/**
 * Pelanggaran guard untuk 4 pemain. Kosong berarti lolos.
 * `relaxed` hanya melonggarkan selisih skill Serius dari 1 menjadi 2.
 */
export function guardViolations(four: readonly Player[], rule: GuardRule, relaxed = false): GuardViolation[] {
  if (rule === 'serious') {
    return skillSpread(four) > (relaxed ? 2 : 1) ? ['skill_spread'] : []
  }
  return is3v1(four) ? ['timpang_3v1'] : []
}
