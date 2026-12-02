import { randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { reducer, type Action } from '../src/state/reducer.js'
import { createInitialState, loadState, MAX_HISTORY, validateState } from '../src/state/schema.js'
import type { AppState } from '../src/state/types.js'
import { normalizeRoomCode, ROOM_CODE_REGEX, type SyncRoomRecord } from '../src/sync/types.js'

const PORT = Number.parseInt(process.env.PORT ?? '8787', 10)
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? './data/rooms')
const SYNC_SECRET = (process.env.VPS_SYNC_SECRET ?? '').trim()
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_ACTIONS_PER_BATCH = 50
const MAX_BODY_BYTES = 2 * 1024 * 1024 // 2 MB

// Cache in-memory + mutex per room agar aksi paralel dari 2+ HP admin diproses atomik tanpa race condition
const roomMemory = new Map<string, SyncRoomRecord>()
const roomLocks = new Map<string, Promise<unknown>>()

function withRoomLock<T>(code: string, task: () => Promise<T>): Promise<T> {
  const prev = roomLocks.get(code) ?? Promise.resolve()
  const next = prev.then(task, task)
  const settled = next.then(
    () => undefined,
    () => undefined,
  )
  roomLocks.set(code, settled)
  settled.finally(() => {
    if (roomLocks.get(code) === settled) {
      roomLocks.delete(code)
    }
  })
  return next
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

function roomFilePath(code: string): string {
  return path.join(DATA_DIR, `${code}.json`)
}

async function readRoom(code: string): Promise<SyncRoomRecord | null> {
  const cached = roomMemory.get(code)
  if (cached) return cached

  try {
    const raw = await readFile(roomFilePath(code), 'utf8')
    const parsed = JSON.parse(raw) as SyncRoomRecord
    if (!parsed || typeof parsed.revision !== 'number') return null
    const loaded = loadState(parsed.state)
    if (!loaded.ok) return null
    const record: SyncRoomRecord = {
      code: parsed.code,
      revision: parsed.revision,
      updated_at: parsed.updated_at,
      state: loaded.value,
    }
    roomMemory.set(code, record)
    return record
  } catch {
    return null
  }
}

/** Tulis atomik (temp file -> rename) agar data tidak korup walau VPS restart mendadak. */
async function writeRoom(record: SyncRoomRecord): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true })
  const target = roomFilePath(record.code)
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(record), 'utf8')
  await rename(tmp, target)
  roomMemory.set(record.code, record)
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Sync-Backend': 'vps',
  })
  res.end(payload)
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buf.length
    if (size > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return JSON.parse(text)
}

function isAuthorized(req: http.IncomingMessage): boolean {
  if (!SYNC_SECRET) return true
  const header = req.headers['x-smashqueue-secret']
  const provided = Array.isArray(header) ? header[0] : header
  return provided === SYNC_SECRET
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

export function createSyncServer(): http.Server {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)

      if (req.method === 'GET' && url.pathname === '/health') {
        await mkdir(DATA_DIR, { recursive: true })
        const files = await readdir(DATA_DIR)
        const roomFiles = files.filter((f) => f.endsWith('.json')).length
        sendJson(res, 200, {
          ok: true,
          backend: 'vps',
          uptime_sec: Math.floor(process.uptime()),
          rooms_stored: roomFiles,
          rooms_cached: roomMemory.size,
        })
        return
      }

      if (url.pathname !== '/api/rooms') {
        sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' })
        return
      }

      if (!isAuthorized(req)) {
        sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'Secret tidak valid.' })
        return
      }

      if (req.method === 'GET') {
        if (url.searchParams.get('health') === '1') {
          sendJson(res, 200, { ok: true, backend: 'vps' })
          return
        }

        const code = normalizeRoomCode(url.searchParams.get('code') ?? '')
        if (!ROOM_CODE_REGEX.test(code)) {
          sendJson(res, 400, { error: 'INVALID_CODE', message: 'Kode ruang harus 6 karakter huruf/angka.' })
          return
        }

        const record = await readRoom(code)
        if (!record) {
          sendJson(res, 404, { error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` })
          return
        }

        const sinceRaw = url.searchParams.get('since')
        const since = sinceRaw !== null ? Number.parseInt(sinceRaw, 10) : NaN
        if (Number.isFinite(since) && since === record.revision) {
          sendJson(res, 200, {
            unchanged: true,
            code: record.code,
            revision: record.revision,
            updated_at: record.updated_at,
          })
          return
        }

        sendJson(res, 200, { unchanged: false, ...record })
        return
      }

      if (req.method === 'POST') {
        let body: Partial<PostBody> | null
        try {
          body = (await readJsonBody(req)) as Partial<PostBody> | null
        } catch (err) {
          const msg = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE'
            ? 'Ukuran data melebihi batas 2 MB.'
            : 'Body bukan JSON valid.'
          sendJson(res, 400, { error: 'BAD_REQUEST', message: msg })
          return
        }

        if (!body || typeof body !== 'object' || typeof body.op !== 'string') {
          sendJson(res, 400, { error: 'BAD_REQUEST', message: 'Payload tidak valid.' })
          return
        }

        if (body.op === 'create') {
          let initialState: AppState
          if (body.state !== undefined) {
            const loaded = loadState(body.state)
            if (!loaded.ok) {
              sendJson(res, 400, {
                error: 'INVALID_STATE',
                message: `State awal tidak valid: ${loaded.errors[0]}`,
              })
              return
            }
            initialState = sanitizeForCloud({ ...loaded.value, undo: null })
          } else {
            initialState = createInitialState()
          }

          let code = generateRoomCode()
          for (let attempt = 0; attempt < 5; attempt++) {
            const exists = await readRoom(code)
            if (!exists) break
            code = generateRoomCode()
          }

          const record = await withRoomLock(code, async () => {
            const rec: SyncRoomRecord = {
              code,
              revision: 1,
              updated_at: Date.now(),
              state: initialState,
            }
            await writeRoom(rec)
            return rec
          })
          sendJson(res, 201, record)
          return
        }

        if (body.op === 'action') {
          const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
          if (!ROOM_CODE_REGEX.test(code)) {
            sendJson(res, 400, { error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' })
            return
          }
          if (!Array.isArray(body.actions) || body.actions.length === 0 || body.actions.length > MAX_ACTIONS_PER_BATCH) {
            sendJson(res, 400, { error: 'INVALID_ACTIONS', message: 'Daftar aksi tidak valid.' })
            return
          }

          const actions = body.actions
          const result = await withRoomLock(code, async () => {
            const existing = await readRoom(code)
            if (!existing) return { status: 404 as const, body: { error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` } }

            let nextState = existing.state
            for (const action of actions) {
              if (!action || typeof action !== 'object' || typeof action.type !== 'string') continue
              nextState = reducer(nextState, action)
            }
            if (nextState === existing.state) {
              return { status: 200 as const, body: existing }
            }

            const errs = validateState(nextState)
            if (errs.length > 0) {
              return { status: 400 as const, body: { error: 'INVALID_RESULT', message: errs[0] } }
            }

            const updated: SyncRoomRecord = {
              code: existing.code,
              revision: existing.revision + 1,
              updated_at: Date.now(),
              state: sanitizeForCloud(nextState),
            }
            await writeRoom(updated)
            return { status: 200 as const, body: updated }
          })

          sendJson(res, result.status, result.body)
          return
        }

        if (body.op === 'replace') {
          const code = normalizeRoomCode(typeof body.code === 'string' ? body.code : '')
          if (!ROOM_CODE_REGEX.test(code)) {
            sendJson(res, 400, { error: 'INVALID_CODE', message: 'Kode ruang tidak valid.' })
            return
          }
          const loaded = loadState(body.state)
          if (!loaded.ok) {
            sendJson(res, 400, { error: 'INVALID_STATE', message: `State tidak valid: ${loaded.errors[0]}` })
            return
          }

          const result = await withRoomLock(code, async () => {
            const existing = await readRoom(code)
            if (!existing) return { status: 404 as const, body: { error: 'ROOM_NOT_FOUND', message: `Ruang ${code} tidak ditemukan.` } }
            const updated: SyncRoomRecord = {
              code: existing.code,
              revision: existing.revision + 1,
              updated_at: Date.now(),
              state: sanitizeForCloud({ ...loaded.value, undo: null }),
            }
            await writeRoom(updated)
            return { status: 200 as const, body: updated }
          })

          sendJson(res, result.status, result.body)
          return
        }

        sendJson(res, 400, { error: 'UNSUPPORTED_OP', message: 'Operasi tidak didukung.' })
        return
      }

      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Metode HTTP tidak didukung.' })
    } catch (err) {
      console.error('[smashqueue-vps] unhandled error:', err)
      sendJson(res, 500, { error: 'INTERNAL_ERROR', message: 'Kesalahan server internal.' })
    }
  })
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
if (isDirectRun) {
  await mkdir(DATA_DIR, { recursive: true })
  const server = createSyncServer()
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[smashqueue-vps] Sync server listening on http://0.0.0.0:${PORT} (data: ${DATA_DIR})`)
  })
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0))
  })
}
