import { useCallback, useEffect, useRef, useState } from 'react'
import { reducer, type Action } from '../state/reducer'
import { loadState } from '../state/schema'
import type { AppState } from '../state/types'
import {
  normalizeRoomCode,
  ROOM_CODE_REGEX,
  ROOM_STORAGE_KEY,
  type SyncRoomGetResponse,
  type SyncRoomRecord,
  type SyncStatus,
} from './types'

const POLL_INTERVAL_MS = 3_000

interface PersistedRoomMeta {
  code: string
  revision: number
  pendingActions: Action[]
}

function readRoomMeta(): PersistedRoomMeta | null {
  try {
    const raw = window.localStorage.getItem(ROOM_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedRoomMeta>
    if (typeof parsed.code !== 'string' || !ROOM_CODE_REGEX.test(parsed.code)) return null
    return {
      code: parsed.code,
      revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
      pendingActions: Array.isArray(parsed.pendingActions) ? (parsed.pendingActions as Action[]) : [],
    }
  } catch {
    return null
  }
}

function writeRoomMeta(meta: PersistedRoomMeta | null): void {
  try {
    if (!meta) {
      window.localStorage.removeItem(ROOM_STORAGE_KEY)
    } else {
      window.localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(meta))
    }
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

export interface RoomSyncControls {
  roomCode: string | null
  revision: number
  status: SyncStatus
  backend: 'vps' | 'vercel-blob' | null
  pendingCount: number
  lastSyncedAt: number | null
  syncError: string | null
  clearSyncError: () => void
  createRoom: () => Promise<boolean>
  joinRoom: (rawCode: string) => Promise<boolean>
  leaveRoom: () => void
  pushAction: (action: Action) => void
  pushReplace: (state: AppState) => Promise<void>
  syncNow: () => Promise<void>
}

export function useRoomSync(
  state: AppState,
  setState: (next: AppState | ((prev: AppState) => AppState)) => void,
): RoomSyncControls {
  const initial = readRoomMeta()
  const [roomCode, setRoomCode] = useState<string | null>(initial?.code ?? null)
  const [revision, setRevision] = useState<number>(initial?.revision ?? 0)
  const [backend, setBackend] = useState<'vps' | 'vercel-blob' | null>(null)
  const [pendingCount, setPendingCount] = useState<number>(initial?.pendingActions.length ?? 0)
  const [status, setStatus] = useState<SyncStatus>(() => {
    if (!initial) return 'local'
    return typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connected'
  })
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  const stateRef = useRef<AppState>(state)
  const roomCodeRef = useRef<string | null>(roomCode)
  const revisionRef = useRef<number>(revision)
  const pendingRef = useRef<Action[]>(initial?.pendingActions ?? [])
  const inFlightRef = useRef<boolean>(false)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const persistMeta = useCallback(() => {
    if (!roomCodeRef.current) {
      writeRoomMeta(null)
    } else {
      writeRoomMeta({
        code: roomCodeRef.current,
        revision: revisionRef.current,
        pendingActions: pendingRef.current,
      })
    }
  }, [])

  const applyServerRecord = useCallback(
    (record: SyncRoomRecord) => {
      const loaded = loadState(record.state)
      if (!loaded.ok) return
      revisionRef.current = record.revision
      setRevision(record.revision)
      setLastSyncedAt(Date.now())

      // Jika masih ada aksi lokal yang belum terkirim, terapkan ulang di atas state server
      let merged = loaded.value
      for (const queued of pendingRef.current) {
        merged = reducer(merged, queued)
      }
      setState(merged)
      persistMeta()
    },
    [persistMeta, setState],
  )

  const flushPending = useCallback(async (): Promise<void> => {
    const code = roomCodeRef.current
    if (!code || pendingRef.current.length === 0 || inFlightRef.current) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline')
      return
    }

    inFlightRef.current = true
    setStatus('syncing')
    const batch = pendingRef.current.slice(0, 50)

    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'action', code, actions: batch }),
      })
      const hdr = res.headers.get('x-sync-backend')
      if (hdr === 'vps' || hdr === 'vercel-blob') setBackend(hdr)

      if (res.status === 404) {
        setSyncError(`Ruang ${code} tidak ditemukan di server.`)
        setStatus('error')
        return
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { message?: string } | null
        setSyncError(errBody?.message ?? 'Gagal menyinkronkan aksi ke server.')
        setStatus('error')
        return
      }

      const record = (await res.json()) as SyncRoomRecord
      // Hapus batch yang baru saja sukses dikirim; simpan aksi baru yang masuk saat request berjalan
      pendingRef.current = pendingRef.current.slice(batch.length)
      setPendingCount(pendingRef.current.length)
      setSyncError(null)
      applyServerRecord(record)
      setStatus('connected')
    } catch {
      setStatus('offline')
    } finally {
      inFlightRef.current = false
      // Jika masih ada sisa aksi tertunda dan masih online, lanjutkan kirim
      if (pendingRef.current.length > 0 && roomCodeRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
        void flushPending()
      }
    }
  }, [applyServerRecord])

  const pollOnce = useCallback(async (): Promise<void> => {
    const code = roomCodeRef.current
    if (!code || inFlightRef.current) return
    if (pendingRef.current.length > 0) {
      await flushPending()
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline')
      return
    }

    inFlightRef.current = true
    try {
      const res = await fetch(`/api/rooms?code=${encodeURIComponent(code)}&since=${revisionRef.current}`, {
        cache: 'no-store',
      })
      const hdr = res.headers.get('x-sync-backend')
      if (hdr === 'vps' || hdr === 'vercel-blob') setBackend(hdr)
      if (res.status === 404) {
        setSyncError(`Ruang ${code} tidak ditemukan.`)
        setStatus('error')
        return
      }
      if (!res.ok) {
        setStatus('error')
        return
      }
      const data = (await res.json()) as SyncRoomGetResponse
      setSyncError(null)
      setLastSyncedAt(Date.now())
      if (!data.unchanged && data.revision > revisionRef.current) {
        applyServerRecord(data)
      }
      setStatus('connected')
    } catch {
      setStatus('offline')
    } finally {
      inFlightRef.current = false
    }
  }, [applyServerRecord, flushPending])

  const createRoom = useCallback(async (): Promise<boolean> => {
    setSyncError(null)
    setStatus('syncing')
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'create', state: stateRef.current }),
      })
      const hdr = res.headers.get('x-sync-backend')
      if (hdr === 'vps' || hdr === 'vercel-blob') setBackend(hdr)
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { message?: string } | null
        setSyncError(errBody?.message ?? 'Gagal membuat ruang sinkronisasi.')
        setStatus(roomCodeRef.current ? 'error' : 'local')
        return false
      }
      const record = (await res.json()) as SyncRoomRecord
      roomCodeRef.current = record.code
      pendingRef.current = []
      setRoomCode(record.code)
      setPendingCount(0)
      applyServerRecord(record)
      setStatus('connected')
      return true
    } catch {
      setSyncError('Tidak bisa terhubung ke server. Periksa koneksi internet Anda.')
      setStatus(roomCodeRef.current ? 'offline' : 'local')
      return false
    }
  }, [applyServerRecord])

  const joinRoom = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const code = normalizeRoomCode(rawCode)
      if (!ROOM_CODE_REGEX.test(code)) {
        setSyncError('Kode ruang harus terdiri dari 6 karakter huruf/angka.')
        return false
      }
      setSyncError(null)
      setStatus('syncing')
      try {
        const res = await fetch(`/api/rooms?code=${encodeURIComponent(code)}`, {
          cache: 'no-store',
        })
        const hdr = res.headers.get('x-sync-backend')
        if (hdr === 'vps' || hdr === 'vercel-blob') setBackend(hdr)
        if (res.status === 404) {
          setSyncError(`Kode ruang "${code}" tidak ditemukan. Pastikan kode benar.`)
          setStatus(roomCodeRef.current ? 'connected' : 'local')
          return false
        }
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { message?: string } | null
          setSyncError(errBody?.message ?? 'Gagal bergabung ke ruang.')
          setStatus(roomCodeRef.current ? 'error' : 'local')
          return false
        }
        const data = (await res.json()) as SyncRoomGetResponse
        if (data.unchanged) return false
        roomCodeRef.current = data.code
        pendingRef.current = []
        setRoomCode(data.code)
        setPendingCount(0)
        applyServerRecord(data)
        setStatus('connected')
        return true
      } catch {
        setSyncError('Tidak bisa terhubung ke server. Periksa koneksi internet Anda.')
        setStatus(roomCodeRef.current ? 'offline' : 'local')
        return false
      }
    },
    [applyServerRecord],
  )

  const leaveRoom = useCallback(() => {
    roomCodeRef.current = null
    revisionRef.current = 0
    pendingRef.current = []
    setRoomCode(null)
    setRevision(0)
    setPendingCount(0)
    setLastSyncedAt(null)
    setSyncError(null)
    setStatus('local')
    writeRoomMeta(null)
  }, [])

  const pushAction = useCallback(
    (action: Action) => {
      if (!roomCodeRef.current) return
      // UNDO_CLEAR hanya menutup toast lokal, tidak perlu memicu tulis cloud
      if (action.type === 'UNDO_CLEAR') return
      pendingRef.current = [...pendingRef.current, action]
      setPendingCount(pendingRef.current.length)
      persistMeta()
      void flushPending()
    },
    [flushPending, persistMeta],
  )

  const pushReplace = useCallback(
    async (nextState: AppState): Promise<void> => {
      const code = roomCodeRef.current
      if (!code) return
      setStatus('syncing')
      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op: 'replace', code, state: nextState }),
        })
        if (!res.ok) {
          setSyncError('Data lokal sudah diimpor, tapi gagal menyinkronkan ke ruang.')
          setStatus('error')
          return
        }
        const record = (await res.json()) as SyncRoomRecord
        pendingRef.current = []
        setPendingCount(0)
        applyServerRecord(record)
        setStatus('connected')
      } catch {
        setStatus('offline')
      }
    },
    [applyServerRecord],
  )

  const syncNow = useCallback(async () => {
    await pollOnce()
  }, [pollOnce])

  // Auto-join jika dibuka lewat link berbagi ?room=XXXXXX
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const paramRoom = params.get('room')
    if (!paramRoom) return
    const code = normalizeRoomCode(paramRoom)
    if (!ROOM_CODE_REGEX.test(code)) return

    // Bersihkan query ?room= dari URL agar tidak re-join tiap refresh
    params.delete('room')
    const cleanSearch = params.toString()
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`
    window.history.replaceState(null, '', cleanUrl)

    if (code !== roomCodeRef.current) {
      void joinRoom(code)
    }
  }, [joinRoom])

  // Polling periodik + listener online & visibilitychange
  useEffect(() => {
    if (!roomCode) return

    void pollOnce()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollOnce()
      }
    }, POLL_INTERVAL_MS)

    const onOnline = () => {
      void pollOnce()
    }
    const onOffline = () => {
      setStatus('offline')
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollOnce()
      }
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [roomCode, pollOnce])

  return {
    roomCode,
    revision,
    status,
    backend,
    pendingCount,
    lastSyncedAt,
    syncError,
    clearSyncError: () => setSyncError(null),
    createRoom,
    joinRoom,
    leaveRoom,
    pushAction,
    pushReplace,
    syncNow,
  }
}
