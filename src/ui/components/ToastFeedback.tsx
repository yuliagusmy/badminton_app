import { CheckCircle2, XCircle } from 'lucide-react'

export interface FeedbackBanner {
  tone: 'success' | 'error'
  text: string
}

interface ToastFeedbackProps {
  feedback: FeedbackBanner
  onDismiss: () => void
}

/** Notifikasi singkat Hijau (berhasil) / Merah (gagal) di bagian atas konten. */
export function ToastFeedback({ feedback, onDismiss }: ToastFeedbackProps) {
  const isSuccess = feedback.tone === 'success'
  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onDismiss}
      className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md px-3.5 py-2.5 rounded-xl border-2 shadow-lg flex items-center gap-2 text-xs font-bold cursor-pointer rise-in ${
        isSuccess
          ? 'bg-success text-white border-line'
          : 'bg-danger text-white border-line'
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 size={17} strokeWidth={2.6} className="shrink-0" />
      ) : (
        <XCircle size={17} strokeWidth={2.6} className="shrink-0" />
      )}
      <span className="flex-1 leading-snug">{feedback.text}</span>
    </div>
  )
}
