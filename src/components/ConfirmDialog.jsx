import Icon from './Icon'
export default function ConfirmDialog({ title, message, onConfirm, onCancel, loading }) {
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel}/>
      <div className="relative w-full max-w-sm bg-bg2 border border-white/[0.08] rounded-2xl z-10 animate-fade-up p-6">
        <h3 className="text-[14px] font-medium text-white/70 mb-2">{title}</h3>
        <p className="text-[12px] text-white/35 mb-6 leading-relaxed">{message}</p>
        <div className="flex gap-3 justify-end">
          <button className="btn-secondary" onClick={onCancel} disabled={loading}>Cancel</button>
          <button className="btn-danger" onClick={onConfirm} disabled={loading}>{loading ? 'Deleting…' : 'Delete'}</button>
        </div>
      </div>
    </div>
  )
}
