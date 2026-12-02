import { useState, useEffect, useCallback } from 'react'
import {
  LayoutGrid,
  ListOrdered,
  ClipboardCheck,
  Settings as SettingsIcon,
  AlertCircle,
} from 'lucide-react'
import { useLocalStorageState } from './storage/useLocalStorageState'
import { createInitialState, loadState, STORAGE_KEY } from './state/schema'
import { reducer, type Action } from './state/reducer'
import type { AppState } from './state/types'
import { requestPersistentStorage } from './storage/persist'
import { TabCourts } from './ui/tabs/TabCourts'
import { TabQueue } from './ui/tabs/TabQueue'
import { TabRoster } from './ui/tabs/TabRoster'
import { SheetSettings } from './ui/components/SheetSettings'
import { ToastUndo } from './ui/components/ToastUndo'

type ActiveTab = 'courts' | 'queue' | 'roster'

export default function App() {
  const [state, setPersistedState, controls] = useLocalStorageState<AppState>(
    STORAGE_KEY,
    () => createInitialState(),
    { load: loadState }
  )

  // Single source of truth: reducer langsung memperbarui state + localStorage
  // sehingga Impor JSON dan sinkronisasi antar tab langsung tercermin di UI.
  const dispatchAction = useCallback(
    (action: Action) => {
      setPersistedState((prev) => reducer(prev, action))
    },
    [setPersistedState]
  )

  const [dismissedExternalCount, setDismissedExternalCount] = useState(0)
  const hasExternalSyncNotice = controls.externalChangeCount > dismissedExternalCount

  // Tema Gelap / Terang (default light sesuai PDD)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('smashqueue_theme') as 'light' | 'dark') || 'light'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('smashqueue_theme', theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  // Layar awal otomatis: jika belum ada pemain hadir, buka tab Absensi lebih dulu
  const [currentTab, setCurrentTab] = useState<ActiveTab>(() => {
    const hasPresent = state.players.some((p) => p.present)
    return hasPresent ? 'courts' : 'roster'
  })

  // Sheet Pengaturan
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Request Persistent Storage & WakeLock (termasuk re-acquire saat tab aktif kembali)
  useEffect(() => {
    requestPersistentStorage()

    let wakeLock: WakeLockSentinel | null = null
    let disposed = false

    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          const sentinel = await navigator.wakeLock.request('screen')
          if (disposed) {
            sentinel.release().catch(() => {})
          } else {
            wakeLock = sentinel
          }
        }
      } catch {
        // Abaikan jika tidak didukung browser atau izin ditolak
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock()
      }
    }

    requestWakeLock()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (wakeLock) {
        wakeLock.release().catch(() => {})
      }
    }
  }, [])

  const presentCount = state.players.filter((p) => p.present).length
  const totalCount = state.players.length

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col max-w-2xl mx-auto border-x-2 border-line/10">
      {/* HEADER UTAMA */}
      <header className="sticky top-0 z-40 bg-surface border-b-2 border-line px-4 h-14 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2">
          {/* Logo Teks Sementara sesuai PDD */}
          <span className="font-extrabold text-2xl font-display uppercase tracking-wider text-court flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-kok text-on-kok text-sm border border-line">
              SQ
            </span>
            <span>SmashQueue</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span
            className="text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border border-line/40 bg-paper text-muted"
            title="Pemain yang hadir saat ini"
          >
            Hadir: <strong className="text-ink">{presentCount}</strong> / {totalCount}
          </span>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-lg border-2 border-line/30 bg-surface text-ink hover:border-line active:translate-y-0.5"
            aria-label="Buka Pengaturan"
          >
            <SettingsIcon size={20} strokeWidth={2.2} />
          </button>
        </div>
      </header>

      {/* BANNER ERROR / PERINGATAN STORAGE JIKA ADA */}
      {controls.error && (
        <div className="m-3 mb-0 p-3 rounded-lg bg-danger/10 border-2 border-danger text-danger text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span className="flex-1">{controls.error.message}</span>
          <button
            type="button"
            onClick={controls.clearError}
            className="text-xs font-bold underline px-1"
          >
            Tutup
          </button>
        </div>
      )}

      {/* BANNER SINKRONISASI TAB LAIN */}
      {hasExternalSyncNotice && (
        <div className="m-3 mb-0 p-3 rounded-lg bg-court/10 border-2 border-court text-court text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span className="flex-1">
            Data sesi diperbarui otomatis dari tab browser lain.
          </span>
          <button
            type="button"
            onClick={() => setDismissedExternalCount(controls.externalChangeCount)}
            className="text-xs font-bold underline px-1"
          >
            Tutup
          </button>
        </div>
      )}

      {/* KONTEN UTAMA SESUAI TAB AKTIF */}
      <main className="flex-1 p-4">
        {currentTab === 'courts' && (
          <TabCourts
            state={state}
            dispatch={dispatchAction}
            onNavigateToQueue={() => setCurrentTab('queue')}
          />
        )}
        {currentTab === 'queue' && (
          <TabQueue state={state} dispatch={dispatchAction} />
        )}
        {currentTab === 'roster' && (
          <TabRoster state={state} dispatch={dispatchAction} />
        )}
      </main>

      {/* BOTTOM NAVIGATION BAR (THUMB-FRIENDLY) */}
      <nav
        aria-label="Navigasi Utama"
        className="fixed bottom-0 inset-x-0 z-40 max-w-2xl mx-auto bg-surface border-t-2 border-line h-16 flex items-stretch shadow-md"
      >
        <button
          type="button"
          onClick={() => setCurrentTab('courts')}
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${
            currentTab === 'courts'
              ? 'text-court font-black bg-court/10 border-t-4 border-court'
              : 'text-muted font-bold hover:text-ink'
          }`}
        >
          <LayoutGrid size={22} strokeWidth={2.5} />
          <span className="text-[11px] font-display uppercase tracking-wider">
            Lapangan
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('queue')}
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${
            currentTab === 'queue'
              ? 'text-court font-black bg-court/10 border-t-4 border-court'
              : 'text-muted font-bold hover:text-ink'
          }`}
        >
          <ListOrdered size={22} strokeWidth={2.5} />
          <span className="text-[11px] font-display uppercase tracking-wider">
            Antrean
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('roster')}
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${
            currentTab === 'roster'
              ? 'text-court font-black bg-court/10 border-t-4 border-court'
              : 'text-muted font-bold hover:text-ink'
          }`}
        >
          <ClipboardCheck size={22} strokeWidth={2.5} />
          <span className="text-[11px] font-display uppercase tracking-wider">
            Absensi
          </span>
        </button>
      </nav>

      {/* TOAST UNDO BERBATAS WAKTU (10 DETIK) */}
      {state.undo && (
        <ToastUndo
          label={state.undo.label}
          onUndo={() => dispatchAction({ type: 'UNDO', now: Date.now() })}
          onDismiss={() => dispatchAction({ type: 'UNDO_CLEAR' })}
        />
      )}

      {/* SHEET MODAL PENGATURAN */}
      <SheetSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        dispatch={dispatchAction}
        theme={theme}
        onToggleTheme={toggleTheme}
        onImport={(json) => controls.importJson(json)}
      />
    </div>
  )
}
