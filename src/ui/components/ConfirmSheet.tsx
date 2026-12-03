import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { ModalSheet } from './ModalSheet'

interface ConfirmSheetProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'success'
  onConfirm: () => void
  onCancel: () => void
}

/** Dialog konfirmasi ramah jempol (pengganti window.confirm bawaan browser). */
export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  const isDanger = tone === 'danger'
  return (
    <ModalSheet open={open} onClose={onCancel} title={title}>
      <div className="flex flex-col gap-4 pb-2">
        <div
          className={`p-3.5 rounded-xl border-2 flex items-start gap-3 ${
            isDanger
              ? 'bg-danger-soft border-danger/50 text-ink'
              : 'bg-success-soft border-success/50 text-ink'
          }`}
        >
          {isDanger ? (
            <AlertTriangle size={20} className="text-danger shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 size={20} className="text-success shrink-0 mt-0.5" />
          )}
          <p className="text-sm leading-relaxed">{message}</p>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-12 rounded-xl border-2 border-line bg-surface text-ink font-bold text-sm hover:bg-paper active:translate-y-0.5 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 h-12 rounded-xl border-2 font-extrabold text-sm active:translate-y-0.5 cursor-pointer ${
              isDanger
                ? 'bg-danger text-white border-line'
                : 'bg-success text-white border-line'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalSheet>
  )
}
