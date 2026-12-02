import { randomBytes } from 'node:crypto'
import { get, put } from '@vercel/blob'
import { getCache, metric } from '@vercel/functions'
import { reducer, type Action } from '../src/state/reducer.js'
import { createInitialState, loadState, MAX_HISTORY, validateState } from '../src/state/schema.js'
import type { AppState } from '../src/state/types.js'
import { normalizeRoomCode, ROOM_CODE_REGEX, type SyncRoomRecord } from '../src/sync/types.js'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CACHE_TTL_SECONDS = 3600
const MAX_ACTIONS_PER_BATCH = 50

const roomCache = getCache({ namespace: 'smashqueue-rooms' })

function roomPath(code: string): string {
  return `rooms/${code}.json`
}

function cacheKey(code: string): string {
  return `room:${code}`
}

function generateRoomCode(): string {
  const bytes = randomBytes(6)
  let out = ''
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return out
}

function sanitizeForCloud(state: AppState): AppState {
  return {
    ...state,
    session_history: state.session_history.slice(-MAX_HISTORY),
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  })
}

async function readRoomFromBlob(code: string): Promise<SyncRoomRecord | null> {
  const res = await get(roomPath(code), {
    access: 'private',
    useCache: false,
  })
  if (!res || res.statusCode !== 200) return null
  const parsed = (await new Response(res.stream).json()) as SyncRoomRecord
  if (!parsed || typeof parsed.revision !== 'number') return null
  const loaded = loadState(parsed.state)
  if (!loaded.ok) return null
  return {
    code: parsed.code,
    revision: parsed.revision,
    updated_at: parsed.updated_at,
    state: loaded.value,
  }
}

async function readRoomCached(code: string): Promise<{ record: SyncRoomRecord | null; cacheHit: boolean }> {
  try {
    const cached = (await roomCache.get(cacheKey(code))) as SyncRoomRecord | null
    if (cached && typeof cached.revision === 'number' && cached.code === code) {
      return { record: cached, cacheHit: true }
    }
  } catch (err) {
    console.error('[smashqueue-sync] cache get failed, falling back to blob', err)
  }

  const record = await readRoomFromBlob(code)
  if (record) {
    try {
      await roomCache.set(cacheKey(code), record, {
        ttl: CACHE_TTL_SECONDS,
        tags: [`room:${code}`],
        name: 'smashqueue-room',
      })
    } catch (err) {
      console.error('[smashqueue-sync] cache set after miss failed', err)
    }
  }
  return { record, cacheHit: false }
}

async function writeRoom(record: SyncRoomRecord): Promise<void> {
  await put(roomPath(record.code), JSON.stringify(record), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  })
  try {
    await roomCache.set(cacheKey(record.code), record, {
      ttl: CACHE_TTL_SECONDS,
      tags: [`room:${record.code}`],
      name: 'smashqueue-room',
    })
  } catch (err) {
    console.error('[smashqueue-sync] cache set after write failed', err)
  }
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now()
  try {
    const url = new URL(request.url)
    const rawCode = url.searchParams.get('code') ?? ''
    const code = normalizeRoomCode(rawCode)
    if (!ROOM_CODE_REGEX.test(code)) {
      metric('sync.room.get', 1, { outcome: 'invalid_code' })
      return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang harus 6 karakter huruf/angka.' }, 400)
    }

    const { record, cacheHit } = await readRoomCached(code)
    if (!record) {
      metric('sync.room.get', 1, { outcome: 'not_found', cache: cacheHit ? 'hit' : 'miss' })
      return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
    }

    const sinceRaw = url.searchParams.get('since')
    const since = sinceRaw !== null ? Number.parseInt(sinceRaw, 10) : NaN
    if (Number.isFinite(since) && since === record.revision) {
      metric('sync.room.get', 1, { outcome: 'unchanged', cache: cacheHit ? 'hit' : 'miss' })
      return jsonResponse({
        unchanged: true,
        code: record.code,
        revision: record.revision,
        updated_at: record.updated_at,
      })
    }

    metric('sync.room.get', 1, { outcome: 'updated', cache: cacheHit ? 'hit' : 'miss' })
    return jsonResponse({
      unchanged: false,
      ...record,
    })
  } catch (err) {
    console.error('[smashqueue-sync] GET /api/rooms failed', err)
    metric('sync.room.get', 1, { outcome: 'error' })
    return jsonResponse({ error: 'INTERNAL_ERROR', message: 'Gagal membaca ruang sinkronisasi.' }, 500)
  } finally {
    metric('sync.room.duration_ms', performance.now() - startedAt, { method: 'GET' })
  }
}

interface CreateBody {
  op: 'create'
  state?: unknown
}

interface ActionBody {
  op: 'action'
  code: string
  actions: Action[]
}

interface ReplaceBody {
  op: 'replace'
  code: string
  state: unknown
}

type PostBody = CreateBody | ActionBody | ReplaceBody

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now()
  let opTag = 'unknown'

  try {
    const body = (await request.json()) as Partial<PostBody> | null
    if (!body || typeof body !== 'object' || typeof body.op !== 'string') {
      metric('sync.room.write', 1, { op: opTag, outcome: 'bad_request' })
      return jsonResponse({ error: 'BAD_REQUEST', message: 'Payload tidak valid.' }, 400)
    }
    opTag = body.op

    if (body.op === 'create') {
      let initialState: AppState
      if (body.state !== undefined) {
        const loaded = loadState(body.state)
        if (!loaded.ok) {
          metric('sync.room.write', 1, { op: 'create', outcome: 'invalid_state' })
          return jsonResponse(
            { error: 'INVALID_STATE', message: `State awal tidak valid: ${loaded.errors[0]}` },
            400,
          )
        }
        initialState = sanitizeForCloud({ ...loaded.value, undo: null })
      } else {
        initialState = createInitialState()
      }

      // Pastikan kode belum terpakai (maksimal 5 percobaan)
      let code = generateRoomCode()
      for (let attempt = 0; attempt < 5; attempt++) {
        const existing = await readRoomFromBlob(code)
        if (!existing) break
        code = generateRoomCode()
      }

      const record: SyncRoomRecord = {
        code,
        revision: 1,
        updated_at: Date.now(),
        state: initialState,
      }
      await writeRoom(record)
      metric('sync.room.write', 1, { op: 'create', outcome: 'success' })
      return jsonResponse(record, 201)
    }

    if (body.op === 'action') {
      const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
      if (!ROOM_CODE_REGEX.test(code)) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'invalid_code' })
        return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' }, 400)
      }
      if (!Array.isArray(body.actions) || body.actions.length === 0 || body.actions.length > MAX_ACTIONS_PER_BATCH) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'invalid_actions' })
        return jsonResponse({ error: 'INVALID_ACTIONS', message: 'Daftar aksi tidak valid.' }, 400)
      }

      const existing = await readRoomFromBlob(code)
      if (!existing) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'not_found' })
        return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
      }

      let nextState = existing.state
      for (const action of body.actions) {
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') continue
        nextState = reducer(nextState, action)
      }

      if (nextState === existing.state) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'noop' })
        return jsonResponse(existing, 200)
      }

      const errs = validateState(nextState)
      if (errs.length > 0) {
        console.error('[smashqueue-sync] reducer produced invalid state', errs)
        metric('sync.room.write', 1, { op: 'action', outcome: 'invariant_error' })
        return jsonResponse({ error: 'INVALID_RESULT', message: errs[0] }, 400)
      }

      const updated: SyncRoomRecord = {
        code: existing.code,
        revision: existing.revision + 1,
        updated_at: Date.now(),
        state: sanitizeForCloud(nextState),
      }
      await writeRoom(updated)
      metric('sync.room.write', 1, { op: 'action', outcome: 'success' })
      return jsonResponse(updated, 200)
    }

    if (body.op === 'replace') {
      const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
      if (!ROOM_CODE_REGEX.test(code)) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'invalid_code' })
        return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' }, 400)
      }

      const loaded = loadState(body.state)
      if (!loaded.ok) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'invalid_state' })
        return jsonResponse(
          { error: 'INVALID_STATE', message: `State tidak valid: ${loaded.errors[0]}` },
          400,
        )
      }

      const existing = await readRoomFromBlob(code)
      if (!existing) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'not_found' })
        return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
      }

      const updated: SyncRoomRecord = {
        code: existing.code,
        revision: existing.revision + 1,
        updated_at: Date.now(),
        state: sanitizeForCloud({ ...loaded.value, undo: null }),
      }
      await writeRoom(updated)
      metric('sync.room.write', 1, { op: 'replace', outcome: 'success' })
      return jsonResponse(updated, 200)
    }

    metric('sync.room.write', 1, { op: opTag, outcome: 'unsupported_op' })
    return jsonResponse({ error: 'UNSUPPORTED_OP', message: 'Operasi tidak didukung.' }, 400)
  } catch (err) {
    console.error('[smashqueue-sync] POST /api/rooms failed', err)
    metric('sync.room.write', 1, { op: opTag, outcome: 'error' })
    return jsonResponse({ error: 'INTERNAL_ERROR', message: 'Gagal menyimpan perubahan ke ruang.' }, 500)
  } finally {
    metric('sync.room.duration_ms', performance.now() - startedAt, { method: 'POST', op: opTag })
  }
}
