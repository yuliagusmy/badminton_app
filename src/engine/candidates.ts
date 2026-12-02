import type { CourtRule, Player } from '../state/types.js'
import { bestSplit, type Split } from './balance.js'
import { effectiveRule, guardViolations } from './guards.js'

export interface Pick {
  four: Player[]
  split: Split
  warnings: string[]
}

interface Scored extends Pick {
  pcSum: number
  idxSum: number
  idKey: string
}

function better(a: Scored, b: Scored): boolean {
  if (a.pcSum !== b.pcSum) return a.pcSum < b.pcSum
  if (a.idxSum !== b.idxSum) return a.idxSum < b.idxSum
  if (a.split.diff !== b.split.diff) return a.split.diff < b.split.diff
  if (a.split.repeats !== b.split.repeats) return a.split.repeats < b.split.repeats
  return a.idKey < b.idKey
}

const WINDOW = 8

/**
 * Cari 4 pemain terbaik dari `pool` (sudah urut antrean, pemain pertama = anchor yang wajib main).
 * Tiga putaran, berhenti di putaran pertama yang punya subset valid:
 *   1. jendela 8 teratas, guard ketat
 *   2. seluruh pool, guard ketat
 *   3. seluruh pool, guard Serius dilonggarkan (peringatan `skill_longgar`)
 */
export function pickBest(pool: readonly Player[], rule: CourtRule, recent: ReadonlySet<string>): Pick | null {
  if (pool.length < 4) return null
  const passes = [
    { limit: WINDOW, relaxed: false },
    { limit: pool.length, relaxed: false },
    { limit: pool.length, relaxed: true },
  ].filter((p, i, all) => i === 0 || p.limit !== all[i - 1].limit || p.relaxed !== all[i - 1].relaxed)

  for (const { limit, relaxed } of passes) {
    const window = pool.slice(0, Math.min(limit, pool.length))
    let best: Scored | null = null
    const n = window.length
    for (let i = 1; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        for (let k = j + 1; k < n; k++) {
          const four = [window[0], window[i], window[j], window[k]]
          if (guardViolations(four, effectiveRule(rule, four), relaxed).length > 0) continue
          const split = bestSplit(four, recent, rule === 'xd')
          const cand: Scored = {
            four,
            split,
            warnings: [],
            pcSum: four.reduce((s, p) => s + p.play_count, 0),
            idxSum: i + j + k,
            idKey: four
              .map((p) => p.id)
              .sort()
              .join('|'),
          }
          if (!best || better(cand, best)) best = cand
        }
      }
    }
    if (best) {
      const warnings: string[] = []
      if (relaxed) warnings.push('skill_longgar')
      if (best.four.some((p) => p.mode !== best.four[0].mode)) warnings.push('mode_campur')
      return { four: best.four, split: best.split, warnings }
    }
  }
  return null
}
