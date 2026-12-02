export type Skill = 1 | 2 | 3
export type Mode = 'serious' | 'fun'
export type Gender = 'M' | 'F'
export type PlayerStatus = 'absent' | 'waiting' | 'resting' | 'playing'
export type CourtRule = 'serious' | 'fun' | 'mixed' | 'xd'
export type CourtId = 'c1' | 'c2' | 'c3' | 'c4'

export interface Player {
  id: string
  name: string
  skill: Skill
  gender?: Gender | null
  present: boolean
  mode: Mode | null
  status: PlayerStatus
  play_count: number
  waiting_since: number | null
  created_at: number
}

export type Pair = [string, string]

export interface Match {
  team_a: Pair
  team_b: Pair
  started_at: number | null
  reason: string
  warnings: string[]
  manual: boolean
}

export interface Court {
  id: CourtId
  label: string
  rule: CourtRule
  active: boolean
  match: Match | null
}

export interface Settings {
  court_count: 2 | 3 | 4
  session_started_at: number | null
}

export interface FinishedMatch {
  court_id: CourtId
  team_a: Pair
  team_b: Pair
  started_at: number
  ended_at: number
}

export interface AttendanceSnapshot {
  player_id: string
  name: string
  skill: Skill
  mode: Mode | null
  play_count: number
}

export interface SessionHistoryEntry {
  id: string
  date: string
  started_at: number
  ended_at: number
  attendance: AttendanceSnapshot[]
  matches: FinishedMatch[]
}

/** Snapshot satu langkah ke belakang. Tidak ikut diekspor. */
export interface UndoSnapshot {
  label: string
  expires_at: number
  state: Omit<AppState, 'undo'>
}

export interface AppState {
  schema_version: number
  settings: Settings
  players: Player[]
  courts: Court[]
  next_match: Match | null
  /** Set yang sudah selesai pada sesi berjalan. Diarsipkan ke session_history saat reset. */
  session_matches: FinishedMatch[]
  undo: UndoSnapshot | null
  session_history: SessionHistoryEntry[]
}
