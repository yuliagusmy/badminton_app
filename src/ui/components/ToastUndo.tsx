import { Undo2 } from 'lucide-react'

interface ToastUndoProps {
  label: string
  onUndo: () => void
  onDismiss: () => void
}

export function ToastUndo({ label, onUndo, onDismiss }: ToastUndoProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 max-w-md mx-auto z-50 bg-ink text-paper p-3 rounded-lg border-2 border-line shadow-lg flex items-center justify-between gap-3 rise-in"
    >
      <div className="flex flex-col">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs text-muted">Ketuk batalkan dalam 10 detik</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onUndo}
          className="h-10 px-3 flex items-center gap-1.5 rounded bg-kok text-on-kok font-bold text-sm tracking-wide active:translate-y-0.5"
        >
          <Undo2 size={16} strokeWidth={2.5} />
          <span>Batalkan</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="h-10 px-2 text-xs text-paper/70 hover:text-paper"
        >
          Tutup
        </button>
      </div>
    </div>
  )
}
