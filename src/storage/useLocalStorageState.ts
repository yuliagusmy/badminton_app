import { useCallback, useEffect, useRef, useState } from 'react'

export type StorageErrorKind = 'unavailable' | 'quota' | 'write' | 'corrupt' | 'invalid_import'

export interface StorageError {
  kind: StorageErrorKind
  message: string
}

export type LoadResult<T> = { ok: true; value: T } | { ok: false; errors: string[] }

export interface UseLocalStorageOptions<T> {
  /** Memvalidasi dan memigrasi data mentah hasil JSON.parse. */
  load: (raw: unknown) => LoadResult<T>
  /** Dipakai juga untuk ekspor. Default JSON.stringify. */
  serialize?: (value: T) => string
}

export interface UseLocalStorageControls {
  error: StorageError | null
  clearError: () => void
  /** Naik tiap kali tab lain mengubah data. UI bisa menampilkan peringatan. */
  externalChangeCount: number
  exportJson: () => string
  /** Mengembalikan true jika berhasil. Data lama tidak disentuh jika gagal. */
  importJson: (text: string) => boolean
}

type Updater<T> = T | ((prev: T) => T)

function isQuota(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22)
  )
}

interface Initial<T> {
  value: T
  error: StorageError | null
}

function readInitial<T>(key: string, initial: () => T, load: (raw: unknown) => LoadResult<T>): Initial<T> {
  let text: string | null
  try {
    text = window.localStorage.getItem(key)
  } catch (e) {
    return {
      value: initial(),
      error: { kind: 'unavailable', message: `Penyimpanan tidak bisa diakses: ${String(e)}` },
    }
  }
  if (text === null) return { value: initial(), error: null }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return quarantine(key, text, initial, 'JSON rusak')
  }
  const result = load(parsed)
  if (result.ok) return { value: result.value, error: null }
  return quarantine(key, text, initial, result.errors.slice(0, 3).join('; '))
}

/** Data rusak disalin ke key lain, tidak pernah dibuang diam-diam. */
function quarantine<T>(key: string, text: string, initial: () => T, why: string): Initial<T> {
  const backupKey = `${key}:corrupt:${Date.now()}`
  let saved = false
  try {
    window.localStorage.setItem(backupKey, text)
    saved = true
  } catch {
    saved = false
  }
  return {
    value: initial(),
    error: {
      kind: 'corrupt',
      message: saved
        ? `Data tersimpan rusak (${why}). Salinan disimpan di "${backupKey}".`
        : `Data tersimpan rusak (${why}) dan salinannya gagal disimpan.`,
    },
  }
}

export function useLocalStorageState<T>(
  key: string,
  initial: () => T,
  options: UseLocalStorageOptions<T>,
): [T, (next: Updater<T>) => void, UseLocalStorageControls] {
  const optionsRef = useRef(options)
  useEffect(() => {
    optionsRef.current = options
  })

  const [boot] = useState(() => readInitial(key, initial, options.load))
  const [state, setReactState] = useState<T>(boot.value)
  const [error, setError] = useState<StorageError | null>(boot.error)
  const [externalChangeCount, setExternalChangeCount] = useState(0)
  const stateRef = useRef<T>(boot.value)

  const write = useCallback(
    (value: T): boolean => {
      const serialize = optionsRef.current.serialize ?? JSON.stringify
      try {
        window.localStorage.setItem(key, serialize(value))
        return true
      } catch (e) {
        setError(
          isQuota(e)
            ? { kind: 'quota', message: 'Penyimpanan penuh. Ekspor data lalu kosongkan riwayat.' }
            : { kind: 'write', message: `Gagal menyimpan: ${String(e)}` },
        )
        return false
      }
    },
    [key],
  )

  // Tulis sinkron di setter, bukan di effect, supaya data aman walau tab langsung ditutup.
  const setState = useCallback(
    (next: Updater<T>) => {
      const value = typeof next === 'function' ? (next as (prev: T) => T)(stateRef.current) : next
      stateRef.current = value
      setReactState(value)
      write(value)
    },
    [write],
  )

  // Data awal yang baru dibuat (belum ada di storage) ditulis sekali.
  useEffect(() => {
    if (boot.error === null) {
      try {
        if (window.localStorage.getItem(key) === null) write(stateRef.current)
      } catch {
        /* sudah dilaporkan lewat boot.error atau write() */
      }
    } else if (boot.error.kind === 'corrupt') {
      write(stateRef.current)
    }
  }, [boot.error, key, write])

  // Tab lain mengubah data: ambil versi terbaru, jangan menimpanya.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== window.localStorage || e.key !== key || e.newValue === null) return
      try {
        const result = optionsRef.current.load(JSON.parse(e.newValue))
        if (!result.ok) return
        stateRef.current = result.value
        setReactState(result.value)
        setExternalChangeCount((n) => n + 1)
      } catch {
        /* abaikan nilai tak terbaca dari tab lain */
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])

  const exportJson = useCallback(() => {
    const serialize = optionsRef.current.serialize ?? JSON.stringify
    return serialize(stateRef.current)
  }, [])

  const importJson = useCallback(
    (text: string): boolean => {
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        setError({ kind: 'invalid_import', message: 'File bukan JSON yang valid.' })
        return false
      }
      const result = optionsRef.current.load(parsed)
      if (!result.ok) {
        setError({
          kind: 'invalid_import',
          message: `Impor ditolak, data lama tidak diubah. ${result.errors.slice(0, 3).join('; ')}`,
        })
        return false
      }
      setState(result.value)
      setError(null)
      return true
    },
    [setState],
  )

  const clearError = useCallback(() => setError(null), [])

  return [state, setState, { error, clearError, externalChangeCount, exportJson, importJson }]
}
