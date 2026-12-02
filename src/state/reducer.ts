import { evaluateComposition, generateMatch, recentPartnerKeys } from '../engine/generate.js'
import { MAX_HISTORY } from './schema.js'
import type {
  AppState,
  AttendanceSnapshot,
  CourtId,
  CourtRule,
  Gender,
  Match,
  Mode,
  Pair,
  Player,
  Skill,
} from './types.js'

export const UNDO_MS = 10_000

export type Action =
  | { type: 'PLAYER_ADD'; id: string; name: string; skill: Skill; gender?: Gender | null; now: number }
  | { type: 'PLAYER_EDIT'; id: string; name: string; skill: Skill; gender?: Gender | null; play_count?: number }
  | { type: 'PLAYER_SET_GENDER'; id: string; gender: Gender | null }
  | { type: 'PLAYER_DELETE'; id: string }
  | { type: 'PLAYER_SET_PRESENT'; id: string; present: boolean; mode: Mode | null; now: number }
  | {
    type: 'PLAYERS_SET_PRESENT_BULK'
    ids: string[]
    present: boolean
    mode: Mode | null
    now: number
    modeOverrides?: Record<string, Mode>
  }
  | { type: 'PLAYER_SET_MODE'; id: string; mode: Mode }
  | { type: 'PLAYER_SET_REST'; id: string; resting: boolean; now: number }
  | {
    type: 'COURTS_CONFIG'
    court_count?: 2 | 3 | 4
    rules?: Partial<Record<CourtId, CourtRule>>
  }
  | {
    type: 'MATCH_START'
    court_id: CourtId
    team_a: Pair
    team_b: Pair
    reason: string
    warnings: string[]
    manual: boolean
    now: number
  }
  | { type: 'MATCH_FINISH'; court_id: CourtId; now: number }
  | { type: 'MATCH_CANCEL'; court_id: CourtId; now: number }
  | { type: 'MATCH_HISTORY_DELETE'; index: number; now: number }
  | { type: 'SESSION_CLEAR_MATCHES'; now: number }
  | { type: 'HISTORY_DELETE'; id: string; now: number }
  | {
    type: 'MATCH_SWAP_COURT'
    court_id: CourtId
    out_player_id: string
    in_player_id: string
    now: number
  }
  | { type: 'UNDO'; now: number }
  | { type: 'UNDO_CLEAR' }
  | { type: 'MATCH_SWAP_NEXT'; match: Match }
  | {
    type: 'PLAYERS_IMPORT_BULK'
    players: Array<{ name: string; skill: Skill; hintMode?: Mode }>
    now: number
    markPresent?: boolean
  }
  | { type: 'SESSION_RESET'; id: string; date: string; now: number }

/** Mengembalikan pesan galat, atau null jika nama boleh dipakai. */
export function validatePlayerName(state: AppState, name: string, excludeId?: string): string | null {
  const n = name.trim()
  if (n.length < 1) return 'Nama wajib diisi.'
  if (n.length > 40) return 'Nama maksimal 40 karakter.'
  const key = n.toLowerCase()
  if (state.players.some((p) => p.id !== excludeId && p.name.trim().toLowerCase() === key)) {
    return 'Nama sudah dipakai pemain lain.'
  }
  return null
}

function mapPlayer(state: AppState, id: string, fn: (p: Player) => Player): AppState {
  return { ...state, players: state.players.map((p) => (p.id === id ? fn(p) : p)) }
}

function snapshot(state: AppState): Omit<AppState, 'undo'> {
  const { undo, ...rest } = state
  void undo
  return rest
}

function computeNext(state: AppState): Match | null {
  const r = generateMatch(state.players, {
    rule: 'mixed',
    recentPartners: recentPartnerKeys(state.session_matches),
  })
  if (!r.ok) return null
  return {
    team_a: r.match.team_a,
    team_b: r.match.team_b,
    started_at: null,
    reason: r.match.reason,
    warnings: r.match.warnings,
    manual: false,
  }
}

/** Next Match selalu dihitung ulang, kecuali hasil tukar manual yang masih sah. */
function withNext(state: AppState): AppState {
  const nm = state.next_match
  if (nm?.manual) {
    const ok = [...nm.team_a, ...nm.team_b].every((id) => state.players.find((p) => p.id === id)?.status === 'waiting')
    if (ok) return state
  }
  return { ...state, next_match: computeNext(state) }
}

function reduceCore(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'PLAYER_ADD': {
      if (validatePlayerName(state, action.name)) return state
      const p: Player = {
        id: action.id,
        name: action.name.trim(),
        skill: action.skill,
        gender: action.gender ?? null,
        present: false,
        mode: null,
        status: 'absent',
        play_count: 0,
        waiting_since: null,
        created_at: action.now,
      }
      return { ...state, players: [...state.players, p] }
    }

    case 'PLAYERS_IMPORT_BULK': {
      const existingByName = new Map(state.players.map((p) => [p.name.trim().toLowerCase(), p]))
      const waiting = state.players.filter((x) => x.status === 'waiting')
      const minWaiting = waiting.length ? Math.min(...waiting.map((x) => x.play_count)) : 0
      const markPresent = action.markPresent === true

      const newPlayers: Player[] = []
      const existingToCheckIn = new Map<string, Mode>()
      let counter = 0

      for (const item of action.players) {
        const trimmed = item.name.trim()
        const lower = trimmed.toLowerCase()
        if (!trimmed || trimmed.length > 40) continue

        const existing = existingByName.get(lower)
        if (existing) {
          if (markPresent && !existing.present) {
            existingToCheckIn.set(existing.id, item.hintMode ?? 'fun')
          }
          continue
        }

        counter++
        const id = `p_${action.now.toString(36)}_${counter}`
        const mode: Mode | null = markPresent ? (item.hintMode ?? 'fun') : null
        const created: Player = {
          id,
          name: trimmed,
          skill: item.skill,
          present: markPresent,
          mode,
          status: markPresent ? 'waiting' : 'absent',
          play_count: markPresent ? minWaiting : 0,
          waiting_since: markPresent ? action.now + counter : null,
          created_at: action.now,
        }
        existingByName.set(lower, created)
        newPlayers.push(created)
      }

      if (newPlayers.length === 0 && existingToCheckIn.size === 0) return state

      let checkInOffset = 0
      const updatedExisting = state.players.map((p) => {
        const mode = existingToCheckIn.get(p.id)
        if (!mode) return p
        checkInOffset++
        return {
          ...p,
          present: true,
          mode,
          status: 'waiting' as const,
          play_count: Math.max(p.play_count, minWaiting),
          waiting_since: action.now + newPlayers.length + checkInOffset,
        }
      })

      const anyMarkedPresent = markPresent && (newPlayers.length > 0 || existingToCheckIn.size > 0)
      return {
        ...state,
        players: [...updatedExisting, ...newPlayers],
        settings: anyMarkedPresent
          ? { ...state.settings, session_started_at: state.settings.session_started_at ?? action.now }
          : state.settings,
        undo: anyMarkedPresent
          ? { label: 'Absen massal dari WA', expires_at: action.now + UNDO_MS, state: snapshot(state) }
          : state.undo,
      }
    }

    case 'PLAYER_EDIT': {
      if (validatePlayerName(state, action.name, action.id)) return state
      const validPlayCount =
        typeof action.play_count === 'number' && Number.isInteger(action.play_count) && action.play_count >= 0
          ? action.play_count
          : undefined
      return mapPlayer(state, action.id, (p) => ({
        ...p,
        name: action.name.trim(),
        skill: action.skill,
        gender: action.gender !== undefined ? action.gender : p.gender ?? null,
        play_count: validPlayCount !== undefined ? validPlayCount : p.play_count,
      }))
    }

    case 'PLAYER_SET_GENDER': {
      return mapPlayer(state, action.id, (p) => ({ ...p, gender: action.gender }))
    }

    case 'PLAYER_DELETE': {
      const p = state.players.find((x) => x.id === action.id)
      if (!p || p.status === 'playing') return state
      return { ...state, players: state.players.filter((x) => x.id !== action.id) }
    }

    case 'PLAYER_SET_PRESENT': {
      const p = state.players.find((x) => x.id === action.id)
      if (!p) return state

      if (action.present) {
        if (p.present || action.mode === null) return state
        const mode = action.mode
        const waiting = state.players.filter((x) => x.status === 'waiting')
        const minWaiting = waiting.length ? Math.min(...waiting.map((x) => x.play_count)) : 0
        const next = mapPlayer(state, p.id, (x) => ({
          ...x,
          present: true,
          mode,
          status: 'waiting',
          play_count: Math.max(x.play_count, minWaiting),
          waiting_since: action.now,
        }))
        return {
          ...next,
          settings: { ...next.settings, session_started_at: next.settings.session_started_at ?? action.now },
        }
      }

      if (!p.present) return state
      let next = state
      if (p.status === 'playing') {
        const court = state.courts.find((c) => c.match && [...c.match.team_a, ...c.match.team_b].includes(p.id))
        if (court?.match) {
          const others = [...court.match.team_a, ...court.match.team_b].filter((id) => id !== p.id)
          next = {
            ...next,
            courts: next.courts.map((c) => (c.id === court.id ? { ...c, match: null } : c)),
            players: next.players.map((x) =>
              others.includes(x.id) ? { ...x, status: 'waiting', waiting_since: action.now } : x,
            ),
          }
        }
      }
      return mapPlayer(next, p.id, (x) => ({
        ...x,
        present: false,
        mode: null,
        status: 'absent',
        waiting_since: null,
      }))
    }

    case 'PLAYER_SET_MODE': {
      return mapPlayer(state, action.id, (p) => (p.present ? { ...p, mode: action.mode } : p))
    }

    case 'PLAYERS_SET_PRESENT_BULK': {
      const idSet = new Set(action.ids)
      if (idSet.size === 0) return state

      if (action.present) {
        const defaultMode: Mode = action.mode ?? 'fun'
        const waiting = state.players.filter((x) => x.status === 'waiting')
        const minWaiting = waiting.length ? Math.min(...waiting.map((x) => x.play_count)) : 0
        let changed = 0
        const players = state.players.map((p) => {
          if (!idSet.has(p.id) || p.present) return p
          changed++
          const mode = action.modeOverrides?.[p.id] ?? defaultMode
          return {
            ...p,
            present: true,
            mode,
            status: 'waiting' as const,
            play_count: Math.max(p.play_count, minWaiting),
            waiting_since: action.now + changed,
          }
        })
        if (changed === 0) return state
        return {
          ...state,
          players,
          settings: { ...state.settings, session_started_at: state.settings.session_started_at ?? action.now },
          undo: { label: `${changed} pemain ditandai Hadir`, expires_at: action.now + UNDO_MS, state: snapshot(state) },
        }
      }

      // Batch absen: lewati pemain yang sedang bertanding di lapangan agar match tidak rusak
      let changed = 0
      const players = state.players.map((p) => {
        if (!idSet.has(p.id) || !p.present || p.status === 'playing') return p
        changed++
        return {
          ...p,
          present: false,
          mode: null,
          status: 'absent' as const,
          waiting_since: null,
        }
      })
      if (changed === 0) return state
      return {
        ...state,
        players,
        undo: { label: `${changed} pemain diset Absen`, expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'PLAYER_SET_REST': {
      return mapPlayer(state, action.id, (p) => {
        if (action.resting && p.status === 'waiting') return { ...p, status: 'resting' }
        if (!action.resting && p.status === 'resting') {
          return { ...p, status: 'waiting', waiting_since: p.waiting_since ?? action.now }
        }
        return p
      })
    }

    case 'COURTS_CONFIG': {
      let courts = state.courts
      let settings = state.settings
      const count = action.court_count
      if (count && count !== settings.court_count) {
        const blocked = courts.some((c, i) => i >= count && c.match)
        if (!blocked) {
          courts = courts.map((c, i) => ({ ...c, active: i < count }))
          settings = { ...settings, court_count: count }
        }
      }
      if (action.rules) {
        const rules = action.rules
        courts = courts.map((c) => (rules[c.id] ? { ...c, rule: rules[c.id] as CourtRule } : c))
      }
      return { ...state, courts, settings }
    }

    case 'MATCH_START': {
      const court = state.courts.find((c) => c.id === action.court_id)
      if (!court || !court.active || court.match) return state
      const ids = [...action.team_a, ...action.team_b]
      if (new Set(ids).size !== 4) return state
      if (!ids.every((id) => state.players.find((p) => p.id === id)?.status === 'waiting')) return state
      const match: Match = {
        team_a: action.team_a,
        team_b: action.team_b,
        started_at: action.now,
        reason: action.reason,
        warnings: action.warnings,
        manual: action.manual,
      }
      return {
        ...state,
        courts: state.courts.map((c) => (c.id === court.id ? { ...c, match } : c)),
        players: state.players.map((p) => (ids.includes(p.id) ? { ...p, status: 'playing', waiting_since: null } : p)),
      }
    }

    case 'MATCH_FINISH': {
      const court = state.courts.find((c) => c.id === action.court_id)
      const m = court?.match
      if (!court || !m) return state
      const ids = [...m.team_a, ...m.team_b]
      return {
        ...state,
        courts: state.courts.map((c) => (c.id === court.id ? { ...c, match: null } : c)),
        players: state.players.map((p) =>
          ids.includes(p.id)
            ? { ...p, status: 'waiting', play_count: p.play_count + 1, waiting_since: action.now }
            : p,
        ),
        session_matches: [
          ...state.session_matches,
          {
            court_id: court.id,
            team_a: m.team_a,
            team_b: m.team_b,
            started_at: m.started_at ?? action.now,
            ended_at: action.now,
          },
        ],
        undo: { label: 'Set selesai', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'MATCH_CANCEL': {
      const court = state.courts.find((c) => c.id === action.court_id)
      const m = court?.match
      if (!court || !m) return state
      const ids = [...m.team_a, ...m.team_b]
      return {
        ...state,
        courts: state.courts.map((c) => (c.id === court.id ? { ...c, match: null } : c)),
        players: state.players.map((p) =>
          ids.includes(p.id) ? { ...p, status: 'waiting', waiting_since: action.now } : p,
        ),
        undo: { label: 'Match dibatalkan', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'MATCH_HISTORY_DELETE': {
      const target = state.session_matches[action.index]
      if (!target) return state
      const ids = new Set([...target.team_a, ...target.team_b])
      const nextMatches = state.session_matches.filter((_, i) => i !== action.index)
      return {
        ...state,
        players: state.players.map((p) =>
          ids.has(p.id) ? { ...p, play_count: Math.max(0, p.play_count - 1) } : p,
        ),
        session_matches: nextMatches,
        undo: { label: 'Riwayat match dihapus', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'SESSION_CLEAR_MATCHES': {
      const hasAnything =
        state.session_matches.length > 0 ||
        state.courts.some((c) => c.match !== null) ||
        state.players.some((p) => p.play_count > 0)
      if (!hasAnything) return state
      return {
        ...state,
        courts: state.courts.map((c) => ({ ...c, match: null })),
        players: state.players.map((p) => {
          if (p.status === 'playing') {
            return { ...p, status: 'waiting' as const, play_count: 0, waiting_since: action.now }
          }
          return { ...p, play_count: 0 }
        }),
        session_matches: [],
        undo: { label: 'Hitungan main direset ke 0x', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'HISTORY_DELETE': {
      const exists = state.session_history.some((h) => h.id === action.id)
      if (!exists) return state
      return {
        ...state,
        session_history: state.session_history.filter((h) => h.id !== action.id),
        undo: { label: 'Arsip sesi dihapus', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'MATCH_SWAP_COURT': {
      const court = state.courts.find((c) => c.id === action.court_id)
      const m = court?.match
      if (!court || !m) return state
      const ids = [...m.team_a, ...m.team_b]
      if (!ids.includes(action.out_player_id)) return state
      const incoming = state.players.find((p) => p.id === action.in_player_id)
      if (!incoming || incoming.status !== 'waiting') return state

      const replaceInPair = (pair: Pair): Pair => [
        pair[0] === action.out_player_id ? action.in_player_id : pair[0],
        pair[1] === action.out_player_id ? action.in_player_id : pair[1],
      ]
      const newTeamA = replaceInPair(m.team_a)
      const newTeamB = replaceInPair(m.team_b)
      const swappedFour = [...newTeamA, ...newTeamB]
        .map((id) => state.players.find((p) => p.id === id))
        .filter((p): p is Player => p !== undefined)
      if (swappedFour.length !== 4) return state

      const warnings = evaluateComposition(swappedFour, court.rule)
      const nextMatch: Match = {
        ...m,
        team_a: newTeamA,
        team_b: newTeamB,
        reason: 'Hasil tukar pemain di lapangan oleh Admin.',
        warnings,
        manual: true,
      }
      return {
        ...state,
        courts: state.courts.map((c) => (c.id === court.id ? { ...c, match: nextMatch } : c)),
        players: state.players.map((p) => {
          if (p.id === action.out_player_id) {
            return { ...p, status: 'waiting', waiting_since: action.now }
          }
          if (p.id === action.in_player_id) {
            return { ...p, status: 'playing', waiting_since: null }
          }
          return p
        }),
        undo: { label: 'Pemain ditukar', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }

    case 'UNDO': {
      const u = state.undo
      if (!u) return state
      if (action.now > u.expires_at) return { ...state, undo: null }
      return { ...u.state, undo: null }
    }

    case 'UNDO_CLEAR':
      return state.undo ? { ...state, undo: null } : state

    case 'MATCH_SWAP_NEXT':
      return { ...state, next_match: action.match }

    case 'SESSION_RESET': {
      const attendance: AttendanceSnapshot[] = state.players
        .filter((p) => p.present)
        .map((p) => ({ player_id: p.id, name: p.name, skill: p.skill, mode: p.mode, play_count: p.play_count }))
      const archive = attendance.length > 0 || state.session_matches.length > 0
      const history = archive
        ? [
          ...state.session_history,
          {
            id: action.id,
            date: action.date,
            started_at: state.settings.session_started_at ?? action.now,
            ended_at: action.now,
            attendance,
            matches: state.session_matches,
          },
        ].slice(-MAX_HISTORY)
        : state.session_history
      return {
        ...state,
        settings: { ...state.settings, session_started_at: null },
        players: state.players.map((p) => ({
          ...p,
          present: false,
          mode: null,
          status: 'absent',
          play_count: 0,
          waiting_since: null,
        })),
        courts: state.courts.map((c) => ({ ...c, match: null })),
        next_match: null,
        session_matches: [],
        session_history: history,
        undo: { label: 'Sesi direset', expires_at: action.now + UNDO_MS, state: snapshot(state) },
      }
    }
  }
}

export function reducer(state: AppState, action: Action): AppState {
  const next = reduceCore(state, action)
  if (next === state) return state
  // Undo mengembalikan snapshot apa adanya, hanya Next Match yang disegarkan.
  return withNext(next)
}
