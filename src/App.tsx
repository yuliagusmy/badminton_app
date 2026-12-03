import { useState, useEffect, useCallback, useRef } from 'react'
import {
  LayoutGrid,
  ListOrdered,
  ClipboardCheck,
  Settings as SettingsIcon,
  AlertCircle,
  Cloud,
  CloudOff,
  RefreshCw,
  WifiOff,
  HelpCircle,
} from 'lucide-react'
import { useLocalStorageState } from './storage/useLocalStorageState'
import { createInitialState, loadState, STORAGE_KEY } from './state/schema'
import { reducer, type Action } from './state/reducer'
import type { AppState } from './state/types'
import { requestPersistentStorage } from './storage/persist'
import { useRoomSync } from './sync/useRoomSync'
import { TabCourts } from './ui/tabs/TabCourts'
import { TabQueue } from './ui/tabs/TabQueue'
import { TabRoster } from './ui/tabs/TabRoster'
import { SheetSettings } from './ui/components/SheetSettings'
import { ModalRoomSync } from './ui/components/ModalRoomSync'
import { ModalHelpGuide } from './ui/components/ModalHelpGuide'
import { ToastUndo } from './ui/components/ToastUndo'
import { ToastFeedback, type FeedbackBanner } from './ui/components/ToastFeedback'

type ActiveTab = 'courts' | 'queue' | 'roster'

export default function App() {
  const [state, setPersistedState, controls] = useLocalStorageState<AppState>(
    STORAGE_KEY,
    () => createInitialState(),
    { load: loadState }
  )

  const sync = useRoomSync(state, setPersistedState)
  const { pushAction, pushReplace, roomCode } = sync

  // Single source of truth: reducer memperbarui state + localStorage secara optimistik,
  // lalu pushAction mengirim aksi ke ruang cloud bila Multi-Admin aktif.
  const dispatchAction = useCallback(
    (action: Action) => {
      setPersistedState((prev) => reducer(prev, action))
      pushAction(action)
    },
    [setPersistedState, pushAction]
  )

  const handleImportJson = useCallback(
    (json: string) => {
      const ok = controls.importJson(json)
      if (ok && roomCode) {
        try {
          const parsed = loadState(JSON.parse(json))
          if (parsed.ok) void pushReplace(parsed.value)
        } catch {
          // Sudah divalidasi oleh controls.importJson
        }
      }
      return ok
    },
    [controls, roomCode, pushReplace]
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

  // Sheet Pengaturan, Sync Multi-Admin, Panduan Cepat, & Toast Status Hijau/Merah
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null)
  const feedbackTimerRef = useRef<number | null>(null)

  const notify = useCallback((tone: 'success' | 'error', text: string) => {
    setFeedback({ tone, text })
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current)
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null)
    }, 2600)
  }, [])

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
            sentinel.release().catch(() => { })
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
        wakeLock.release().catch(() => { })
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSyncOpen(true)}
            className={`h-9 px-2.5 rounded-lg border-2 text-xs font-bold flex items-center gap-1.5 active:translate-y-0.5 cursor-pointer ${sync.roomCode
              ? sync.status === 'offline' || sync.status === 'error'
                ? 'border-danger/60 bg-danger/10 text-danger'
                : 'border-court bg-court/10 text-court'
              : 'border-line/30 bg-paper text-muted hover:border-line hover:text-ink'
              }`}
            aria-label="Sinkronisasi Multi-Admin"
            title={sync.roomCode ? `Terhubung ke ruang ${sync.roomCode}` : 'Aktifkan Sync Multi-Admin'}
          >
            {sync.roomCode ? (
              sync.status === 'offline' ? (
                <WifiOff size={14} strokeWidth={2.5} />
              ) : sync.status === 'syncing' ? (
                <RefreshCw size={14} strokeWidth={2.5} className="animate-spin" />
              ) : (
                <Cloud size={14} strokeWidth={2.5} />
              )
            ) : (
              <CloudOff size={14} strokeWidth={2.3} />
            )}
            <span className={sync.roomCode ? 'font-mono tracking-wider' : ''}>
              {sync.roomCode
                ? sync.pendingCount > 0
                  ? `${sync.roomCode} (${sync.pendingCount})`
                  : sync.roomCode
                : 'Sync'}
            </span>
          </button>

          <span
            className="hidden sm:inline-flex text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border border-line/40 bg-paper text-muted"
            title="Pemain yang hadir saat ini"
          >
            Hadir: <strong className="text-ink ml-1">{presentCount}</strong>/{totalCount}
          </span>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-lg border-2 border-line/30 bg-surface text-ink hover:border-line active:translate-y-0.5 cursor-pointer"
            aria-label="Panduan Cara Pakai"
            title="Cara Pakai Cepat (3 Langkah)"
          >
            <HelpCircle size={20} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-lg border-2 border-line/30 bg-surface text-ink hover:border-line active:translate-y-0.5 cursor-pointer"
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
            onNavigateToRoster={() => setCurrentTab('roster')}
            onNotify={notify}
          />
        )}
        {currentTab === 'queue' && (
          <TabQueue state={state} dispatch={dispatchAction} />
        )}
        {currentTab === 'roster' && (
          <TabRoster
            state={state}
            dispatch={dispatchAction}
            onNavigateToCourts={() => setCurrentTab('courts')}
            onNotify={notify}
          />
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
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${currentTab === 'courts'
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
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${currentTab === 'queue'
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
          className={`flex-1 flex flex-col items-center justify-center gap-1 active:translate-y-0.5 transition-colors ${currentTab === 'roster'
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

      {/* TOAST FEEDBACK BERHASIL (HIJAU) / GAGAL (MERAH) */}
      {feedback && (
        <ToastFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />
      )}

      {/* TOAST UNDO BERBATAS WAKTU (10 DETIK) */}
      {state.undo && (
        <ToastUndo
          label={state.undo.label}
          onUndo={() => {
            dispatchAction({ type: 'UNDO', now: Date.now() })
            notify('success', 'Aksi terakhir berhasil dibatalkan.')
          }}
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
        onImport={handleImportJson}
        onNotify={notify}
      />

      {/* MODAL SYNC MULTI-ADMIN */}
      <ModalRoomSync
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        sync={sync}
      />

      {/* MODAL PANDUAN CEPAT ADMIN BARU */}
      <ModalHelpGuide
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
      />
    </div>
  )
}
