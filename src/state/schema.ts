import type { AppState, Court, CourtId, Match } from './types.js'

export const SCHEMA_VERSION = 1
export const STORAGE_KEY = 'smashqueue:v1'
export const MAX_HISTORY = 60

const COURT_IDS: CourtId[] = ['c1', 'c2', 'c3', 'c4']

export function createInitialState(courtCount: 2 | 3 | 4 = 3): AppState {
  const courts: Court[] = COURT_IDS.map((id, i) => ({
    id,
    label: `Lapangan ${i + 1}`,
    rule: 'mixed',
    active: i < courtCount,
    match: null,
  }))
  return {
    schema_version: SCHEMA_VERSION,
    settings: { court_count: courtCount, session_started_at: null },
    players: [],
    courts,
    next_match: null,
    session_matches: [],
    undo: null,
    session_history: [],
  }
}

export type LoadResult<T> = { ok: true; value: T } | { ok: false; errors: string[] }

/**
 * Migrasi dari versi lama ke SCHEMA_VERSION. Saat ini hanya ada v1,
 * jadi hanya menolak versi dari masa depan agar data tidak rusak.
 */
export function migrateState(raw: unknown): LoadResult<unknown> {
  if (!isRecord(raw)) return { ok: false, errors: ['root bukan objek'] }
  const v = raw.schema_version
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    return { ok: false, errors: ['schema_version tidak valid'] }
  }
  if (v > SCHEMA_VERSION) {
    return { ok: false, errors: [`schema_version ${v} lebih baru dari aplikasi (${SCHEMA_VERSION})`] }
  }
  return { ok: true, value: raw }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isTs = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Mengembalikan daftar pelanggaran invarian ERD. Kosong berarti valid. */
export function validateState(raw: unknown): string[] {
  const errs: string[] = []
  if (!isRecord(raw)) return ['root bukan objek']
  if (raw.schema_version !== SCHEMA_VERSION) errs.push('schema_version tidak cocok')

  const settings = raw.settings
  if (!isRecord(settings)) errs.push('settings hilang')
  else {
    if (![2, 3, 4].includes(settings.court_count as number)) errs.push('court_count harus 2..4')
    if (settings.session_started_at !== null && !isTs(settings.session_started_at)) {
      errs.push('session_started_at tidak valid')
    }
  }

  if (!Array.isArray(raw.players)) errs.push('players bukan array')
  if (!Array.isArray(raw.courts)) errs.push('courts bukan array')
  if (!Array.isArray(raw.session_history)) errs.push('session_history bukan array')
  if (!Array.isArray(raw.session_matches)) errs.push('session_matches bukan array')
  if (errs.length) return errs

  const players = raw.players as unknown[]
  const ids = new Set<string>()
  const names = new Set<string>()
  const status = new Map<string, string>()

  players.forEach((p, i) => {
    const at = `players[${i}]`
    if (!isRecord(p)) return void errs.push(`${at} bukan objek`)
    if (typeof p.id !== 'string' || !p.id) errs.push(`${at}.id kosong`)
    else if (ids.has(p.id)) errs.push(`${at}.id ganda`)
    else {
      ids.add(p.id)
      status.set(p.id, String(p.status))
    }
    if (typeof p.name !== 'string' || p.name.trim().length < 1 || p.name.length > 40) {
      errs.push(`${at}.name harus 1-40 karakter`)
    } else {
      const key = p.name.trim().toLowerCase()
      if (names.has(key)) errs.push(`${at}.name ganda: ${p.name}`)
      names.add(key)
    }
    if (![1, 2, 3].includes(p.skill as number)) errs.push(`${at}.skill harus 1..3`)
    if (p.gender !== undefined && p.gender !== null && p.gender !== 'M' && p.gender !== 'F') {
      errs.push(`${at}.gender tidak valid`)
    }
    if (typeof p.present !== 'boolean') errs.push(`${at}.present bukan boolean`)
    if (!['absent', 'waiting', 'resting', 'playing'].includes(p.status as string)) {
      errs.push(`${at}.status tidak dikenal`)
    }
    if (p.mode !== null && p.mode !== 'serious' && p.mode !== 'fun') errs.push(`${at}.mode tidak valid`)
    if (!isInt(p.play_count) || p.play_count < 0) errs.push(`${at}.play_count harus integer >= 0`)
    if (p.waiting_since !== null && !isTs(p.waiting_since)) errs.push(`${at}.waiting_since tidak valid`)
    if (!isTs(p.created_at)) errs.push(`${at}.created_at tidak valid`)

    if (p.present === false) {
      if (p.status !== 'absent') errs.push(`${at}: tidak hadir tapi status ${String(p.status)}`)
      if (p.mode !== null) errs.push(`${at}: tidak hadir tapi mode terisi`)
    } else if (p.present === true) {
      if (p.status === 'absent') errs.push(`${at}: hadir tapi status absent`)
      if (p.mode === null) errs.push(`${at}: hadir tapi mode kosong`)
    }
    if (p.status === 'playing' && p.waiting_since !== null) errs.push(`${at}: playing tapi waiting_since terisi`)
    if (p.status === 'waiting' && p.waiting_since === null) errs.push(`${at}: waiting tapi waiting_since kosong`)
  })

  // Setiap pemain hanya boleh ada di satu tempat.
  const placed = new Map<string, string>()
  const checkMatch = (m: unknown, where: string, expected: 'playing' | 'waiting') => {
    if (!isRecord(m)) return void errs.push(`${where} bukan objek`)
    const a = m.team_a
    const b = m.team_b
    if (!Array.isArray(a) || a.length !== 2 || !Array.isArray(b) || b.length !== 2) {
      return void errs.push(`${where}: tiap tim harus 2 pemain`)
    }
    const four = [...a, ...b] as string[]
    if (new Set(four).size !== 4) errs.push(`${where}: pemain ganda dalam match`)
    for (const id of four) {
      if (!ids.has(id)) errs.push(`${where}: pemain ${id} tidak ada`)
      else if (status.get(id) !== expected) errs.push(`${where}: ${id} harus berstatus ${expected}`)
      const prev = placed.get(id)
      if (prev) errs.push(`${id} muncul di ${prev} dan ${where}`)
      else placed.set(id, where)
    }
    if (m.started_at !== null && !isTs(m.started_at)) errs.push(`${where}.started_at tidak valid`)
    if (!Array.isArray(m.warnings)) errs.push(`${where}.warnings bukan array`)
    if (typeof m.manual !== 'boolean') errs.push(`${where}.manual bukan boolean`)
  }

  const courts = raw.courts as unknown[]
  const count = (settings as Record<string, unknown>).court_count as number
  courts.forEach((c, i) => {
    const at = `courts[${i}]`
    if (!isRecord(c)) return void errs.push(`${at} bukan objek`)
    if (c.id !== COURT_IDS[i]) errs.push(`${at}.id harus ${COURT_IDS[i]}`)
    if (!['serious', 'fun', 'mixed', 'xd'].includes(c.rule as string)) errs.push(`${at}.rule tidak valid`)
    if (c.active !== i < count) errs.push(`${at}.active tidak sesuai court_count`)
    if (c.match !== null) {
      if (c.active !== true) errs.push(`${at}: lapangan nonaktif berisi match`)
      checkMatch(c.match as Match, `${at}.match`, 'playing')
    }
  })
  if (courts.length !== COURT_IDS.length) errs.push('courts harus berisi 4 entri (c1..c4)')

  if (raw.next_match !== null) checkMatch(raw.next_match, 'next_match', 'waiting')

  players.forEach((p, i) => {
    if (isRecord(p) && p.status === 'playing' && !placed.has(p.id as string)) {
      errs.push(`players[${i}]: playing tapi tidak ada di lapangan`)
    }
  })

  if (raw.undo !== null && !isRecord(raw.undo)) errs.push('undo tidak valid')

  return errs
}

/** Pintu masuk tunggal untuk data dari luar (storage atau impor). */
export function loadState(raw: unknown): LoadResult<AppState> {
  const migrated = migrateState(raw)
  if (!migrated.ok) return migrated
  const errors = validateState(migrated.value)
  if (errors.length) return { ok: false, errors }
  return { ok: true, value: migrated.value as AppState }
}

/** Salinan untuk ekspor: tanpa `undo`, riwayat dipangkas ke MAX_HISTORY. */
export function serializeForExport(state: AppState): string {
  const out: AppState = {
    ...state,
    undo: null,
    session_history: state.session_history.slice(-MAX_HISTORY),
  }
  return JSON.stringify(out, null, 2)
}
