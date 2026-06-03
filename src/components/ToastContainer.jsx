import { useUIStore } from '../store'
import clsx from 'clsx'
export default function ToastContainer() {
  const { toasts } = useUIStore()
  return (
    <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none">
      {toasts.map(t => (
        <div key={t.id} className={clsx(
          'pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-[12px] font-medium animate-fade-up border',
          t.type === 'success' && 'bg-bg2 border-ok/20 text-ok/80',
          t.type === 'error'   && 'bg-bg2 border-danger/20 text-danger/70',
          t.type === 'info'    && 'bg-bg2 border-white/10 text-white/50',
          t.type === 'loading' && 'bg-bg2 border-accent/20 text-accent/70',
        )}>
          {t.type === 'loading' && (
            <div className="w-3 h-3 rounded-full border border-accent/40 border-t-accent animate-spin flex-shrink-0"/>
          )}
          {t.message}
        </div>
      ))}
    </div>
  )
}
