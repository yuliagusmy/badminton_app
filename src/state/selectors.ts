import { buildQueue } from '../engine/queue'
import type { AppState, Player } from './types'

export function playersById(state: AppState): Map<string, Player> {
  return new Map(state.players.map((p) => [p.id, p]))
}

export function presentCount(state: AppState): number {
  return state.players.filter((p) => p.present).length
}

export function queueOf(state: AppState): Player[] {
  return buildQueue(state.players)
}

export function restingOf(state: AppState): Player[] {
  return state.players
    .filter((p) => p.status === 'resting')
    .sort((a, b) => (a.waiting_since ?? 0) - (b.waiting_since ?? 0) || (a.id < b.id ? -1 : 1))
}

/** "baru saja", "7 menit", "1 jam 5 menit". */
export function formatDuration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000))
  if (min < 1) return 'baru saja'
  if (min < 60) return `${min} menit`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h} jam` : `${h} jam ${m} menit`
}

/** "00:05", "12:34", "1:05:10" untuk timer pertandingan berjalan. */
export function formatMatchTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
