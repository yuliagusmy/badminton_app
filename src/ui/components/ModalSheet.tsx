import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalSheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

export function ModalSheet({ open, onClose, title, children }: ModalSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else {
      if (dialog.open) {
        dialog.close()
      }
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="sheet"
      onClose={onClose}
      onClick={(e) => {
        // Klik pada backdrop akan menutup modal
        if (e.target === dialogRef.current) {
          onClose()
        }
      }}
    >
      <div className="p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b-2 border-line/20 pb-3">
          <h2 className="text-xl font-bold font-display uppercase tracking-wide">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-lg border-2 border-line/30 hover:border-line active:translate-y-0.5 text-ink"
            aria-label="Tutup"
          >
            <X size={20} strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </dialog>
  )
}
