import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, loadState, STORAGE_KEY } from '../state/schema'
import type { AppState } from '../state/types'
import { useLocalStorageState } from './useLocalStorageState'

const opts = { load: loadState }
function useStore() {
  return useLocalStorageState<AppState>(STORAGE_KEY, () => createInitialState(), opts)
}
const use = () => renderHook(useStore)

beforeEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('useLocalStorageState', () => {
  it('storage kosong: pakai state awal dan menuliskannya', () => {
    const { result } = use()
    expect(result.current[0].settings.court_count).toBe(3)
    expect(result.current[2].error).toBeNull()
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('perubahan langsung tersimpan dan bertahan setelah remount', () => {
    const first = use()
    act(() => first.result.current[1](createInitialState(4)))
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.settings.court_count).toBe(4)
    first.unmount()
    const second = use()
    expect(second.result.current[0].settings.court_count).toBe(4)
  })

  it('JSON rusak: pakai state awal, salinan rusak disimpan, error corrupt', () => {
    window.localStorage.setItem(STORAGE_KEY, '{bukan json')
    const { result } = use()
    expect(result.current[2].error?.kind).toBe('corrupt')
    const backups = Object.keys(window.localStorage).filter((k) => k.startsWith(`${STORAGE_KEY}:corrupt:`))
    expect(backups).toHaveLength(1)
    expect(window.localStorage.getItem(backups[0])).toBe('{bukan json')
  })

  it('data valid JSON tapi melanggar skema diperlakukan rusak', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema_version: 1, players: 'x' }))
    const { result } = use()
    expect(result.current[2].error?.kind).toBe('corrupt')
  })

  it('kuota penuh: error quota, state React tetap berubah', () => {
    const { result } = use()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('penuh', 'QuotaExceededError')
    })
    act(() => result.current[1]((s) => ({ ...s, settings: { ...s.settings, court_count: 2 } })))
    expect(result.current[2].error?.kind).toBe('quota')
    expect(result.current[0].settings.court_count).toBe(2)
  })

  it('impor tidak valid ditolak dan data lama utuh', () => {
    const { result } = use()
    let ok = true
    act(() => {
      ok = result.current[2].importJson('{"schema_version":1}')
    })
    expect(ok).toBe(false)
    expect(result.current[2].error?.kind).toBe('invalid_import')
    expect(result.current[0].settings.court_count).toBe(3)
  })

  it('impor valid menimpa state dan storage', () => {
    const { result } = use()
    const incoming = JSON.stringify(createInitialState(2))
    let ok = false
    act(() => {
      ok = result.current[2].importJson(incoming)
    })
    expect(ok).toBe(true)
    expect(result.current[0].settings.court_count).toBe(2)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}').settings.court_count).toBe(2)
  })

  it('tab lain mengubah data: state diperbarui dan penghitung naik', () => {
    const { result } = use()
    const next = JSON.stringify(createInitialState(4))
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: STORAGE_KEY, newValue: next, storageArea: window.localStorage }),
      )
    })
    expect(result.current[0].settings.court_count).toBe(4)
    expect(result.current[2].externalChangeCount).toBe(1)
  })

  it('exportJson mengembalikan state terkini', () => {
    const { result } = use()
    expect(JSON.parse(result.current[2].exportJson()).schema_version).toBe(1)
  })
})
