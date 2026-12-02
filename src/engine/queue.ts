import type { Player } from '../state/types.js'

export function compareQueue(a: Player, b: Player): number {
  return (
    a.play_count - b.play_count ||
    (a.waiting_since ?? 0) - (b.waiting_since ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

/** Antrean turunan: pemain `waiting`, urut play_count, waktu tunggu, lalu id (deterministik). */
export function buildQueue(players: readonly Player[]): Player[] {
  return players.filter((p) => p.status === 'waiting').sort(compareQueue)
}
