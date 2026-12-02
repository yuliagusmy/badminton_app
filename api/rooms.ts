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
const VPS_TIMEOUT_MS = 8_000

const roomCache = getCache({ namespace: 'smashqueue-rooms' })

function getVpsBaseUrl(): string | null {
  const raw = (process.env.VPS_SYNC_URL ?? '').trim()
  if (!raw) return null
  return raw.replace(/\/+$/, '')
}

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

function jsonResponse(body: unknown, status = 200, backend: 'vps' | 'vercel-blob' = 'vercel-blob'): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Sync-Backend': backend,
    },
  })
}

/** Mode Hybrid: teruskan request server-to-server ke VPS bila VPS_SYNC_URL dikonfigurasi. */
async function proxyToVps(request: Request, vpsBaseUrl: string): Promise<Response> {
  const url = new URL(request.url)
  const target = `${vpsBaseUrl}/api/rooms${url.search}`
  const headers: Record<string, string> = {}
  const secret = (process.env.VPS_SYNC_SECRET ?? '').trim()
  if (secret) headers['x-smashqueue-secret'] = secret

  let bodyText: string | undefined
  if (request.method === 'POST') {
    headers['content-type'] = 'application/json'
    bodyText = await request.text()
  }

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: bodyText,
    signal: AbortSignal.timeout(VPS_TIMEOUT_MS),
  })

  const responseText = await upstream.text()
  return new Response(responseText, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Sync-Backend': 'vps',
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
  const vpsBaseUrl = getVpsBaseUrl()
  const backendTag = vpsBaseUrl ? 'vps' : 'vercel-blob'

  try {
    if (vpsBaseUrl) {
      const res = await proxyToVps(request, vpsBaseUrl)
      metric('sync.room.get', 1, { outcome: res.ok ? 'vps_ok' : 'vps_error', backend: 'vps' })
      return res
    }

    const url = new URL(request.url)
    if (url.searchParams.get('health') === '1') {
      return jsonResponse({ ok: true, backend: 'vercel-blob' }, 200, 'vercel-blob')
    }

    const rawCode = url.searchParams.get('code') ?? ''
    const code = normalizeRoomCode(rawCode)
    if (!ROOM_CODE_REGEX.test(code)) {
      metric('sync.room.get', 1, { outcome: 'invalid_code', backend: 'vercel-blob' })
      return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang harus 6 karakter huruf/angka.' }, 400)
    }

    const { record, cacheHit } = await readRoomCached(code)
    if (!record) {
      metric('sync.room.get', 1, { outcome: 'not_found', cache: cacheHit ? 'hit' : 'miss', backend: 'vercel-blob' })
      return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
    }

    const sinceRaw = url.searchParams.get('since')
    const since = sinceRaw !== null ? Number.parseInt(sinceRaw, 10) : NaN
    if (Number.isFinite(since) && since === record.revision) {
      metric('sync.room.get', 1, { outcome: 'unchanged', cache: cacheHit ? 'hit' : 'miss', backend: 'vercel-blob' })
      return jsonResponse({
        unchanged: true,
        code: record.code,
        revision: record.revision,
        updated_at: record.updated_at,
      })
    }

    metric('sync.room.get', 1, { outcome: 'updated', cache: cacheHit ? 'hit' : 'miss', backend: 'vercel-blob' })
    return jsonResponse({
      unchanged: false,
      ...record,
    })
  } catch (err) {
    console.error('[smashqueue-sync] GET /api/rooms failed', err)
    metric('sync.room.get', 1, { outcome: 'error', backend: backendTag })
    return jsonResponse(
      {
        error: vpsBaseUrl ? 'VPS_UNREACHABLE' : 'INTERNAL_ERROR',
        message: vpsBaseUrl
          ? 'Server VPS tidak merespons. Pastikan container smashqueue-sync aktif.'
          : 'Gagal membaca ruang sinkronisasi.',
      },
      vpsBaseUrl ? 502 : 500,
      backendTag,
    )
  } finally {
    metric('sync.room.duration_ms', performance.now() - startedAt, { method: 'GET', backend: backendTag })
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
  const vpsBaseUrl = getVpsBaseUrl()
  const backendTag = vpsBaseUrl ? 'vps' : 'vercel-blob'
  let opTag = 'unknown'

  try {
    if (vpsBaseUrl) {
      const res = await proxyToVps(request, vpsBaseUrl)
      metric('sync.room.write', 1, { op: 'proxy', outcome: res.ok ? 'vps_ok' : 'vps_error', backend: 'vps' })
      return res
    }

    const body = (await request.json()) as Partial<PostBody> | null
    if (!body || typeof body !== 'object' || typeof body.op !== 'string') {
      metric('sync.room.write', 1, { op: opTag, outcome: 'bad_request', backend: 'vercel-blob' })
      return jsonResponse({ error: 'BAD_REQUEST', message: 'Payload tidak valid.' }, 400)
    }
    opTag = body.op

    if (body.op === 'create') {
      let initialState: AppState
      if (body.state !== undefined) {
        const loaded = loadState(body.state)
        if (!loaded.ok) {
          metric('sync.room.write', 1, { op: 'create', outcome: 'invalid_state', backend: 'vercel-blob' })
          return jsonResponse(
            { error: 'INVALID_STATE', message: `State awal tidak valid: ${loaded.errors[0]}` },
            400,
          )
        }
        initialState = sanitizeForCloud({ ...loaded.value, undo: null })
      } else {
        initialState = createInitialState()
      }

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
      metric('sync.room.write', 1, { op: 'create', outcome: 'success', backend: 'vercel-blob' })
      return jsonResponse(record, 201)
    }

    if (body.op === 'action') {
      const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
      if (!ROOM_CODE_REGEX.test(code)) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'invalid_code', backend: 'vercel-blob' })
        return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' }, 400)
      }
      if (!Array.isArray(body.actions) || body.actions.length === 0 || body.actions.length > MAX_ACTIONS_PER_BATCH) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'invalid_actions', backend: 'vercel-blob' })
        return jsonResponse({ error: 'INVALID_ACTIONS', message: 'Daftar aksi tidak valid.' }, 400)
      }

      const existing = await readRoomFromBlob(code)
      if (!existing) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'not_found', backend: 'vercel-blob' })
        return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
      }

      let nextState = existing.state
      for (const action of body.actions) {
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') continue
        nextState = reducer(nextState, action)
      }

      if (nextState === existing.state) {
        metric('sync.room.write', 1, { op: 'action', outcome: 'noop', backend: 'vercel-blob' })
        return jsonResponse(existing, 200)
      }

      const errs = validateState(nextState)
      if (errs.length > 0) {
        console.error('[smashqueue-sync] reducer produced invalid state', errs)
        metric('sync.room.write', 1, { op: 'action', outcome: 'invariant_error', backend: 'vercel-blob' })
        return jsonResponse({ error: 'INVALID_RESULT', message: errs[0] }, 400)
      }

      const updated: SyncRoomRecord = {
        code: existing.code,
        revision: existing.revision + 1,
        updated_at: Date.now(),
        state: sanitizeForCloud(nextState),
      }
      await writeRoom(updated)
      metric('sync.room.write', 1, { op: 'action', outcome: 'success', backend: 'vercel-blob' })
      return jsonResponse(updated, 200)
    }

    if (body.op === 'replace') {
      const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
      if (!ROOM_CODE_REGEX.test(code)) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'invalid_code', backend: 'vercel-blob' })
        return jsonResponse({ error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' }, 400)
      }

      const loaded = loadState(body.state)
      if (!loaded.ok) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'invalid_state', backend: 'vercel-blob' })
        return jsonResponse(
          { error: 'INVALID_STATE', message: `State tidak valid: ${loaded.errors[0]}` },
          400,
        )
      }

      const existing = await readRoomFromBlob(code)
      if (!existing) {
        metric('sync.room.write', 1, { op: 'replace', outcome: 'not_found', backend: 'vercel-blob' })
        return jsonResponse({ error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` }, 404)
      }

      const updated: SyncRoomRecord = {
        code: existing.code,
        revision: existing.revision + 1,
        updated_at: Date.now(),
        state: sanitizeForCloud({ ...loaded.value, undo: null }),
      }
      await writeRoom(updated)
      metric('sync.room.write', 1, { op: 'replace', outcome: 'success', backend: 'vercel-blob' })
      return jsonResponse(updated, 200)
    }

    metric('sync.room.write', 1, { op: opTag, outcome: 'unsupported_op', backend: 'vercel-blob' })
    return jsonResponse({ error: 'UNSUPPORTED_OP', message: 'Operasi tidak didukung.' }, 400)
  } catch (err) {
    console.error('[smashqueue-sync] POST /api/rooms failed', err)
    metric('sync.room.write', 1, { op: opTag, outcome: 'error', backend: backendTag })
    return jsonResponse(
      {
        error: vpsBaseUrl ? 'VPS_UNREACHABLE' : 'INTERNAL_ERROR',
        message: vpsBaseUrl
          ? 'Server VPS tidak merespons. Perubahan disimpan di antrean lokal HP.'
          : 'Gagal menyimpan perubahan ke ruang.',
      },
      vpsBaseUrl ? 502 : 500,
      backendTag,
    )
  } finally {
    metric('sync.room.duration_ms', performance.now() - startedAt, { method: 'POST', op: opTag, backend: backendTag })
  }
}
