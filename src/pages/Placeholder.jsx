import Topbar from '../components/layout/Topbar'
export default function Placeholder({ title }) {
  return (
    <div>
      <Topbar title={title} subtitle="Coming soon"/>
      <div className="p-6">
        <div className="card flex flex-col items-center justify-center py-20 text-center border-dashed">
          <div className="text-[11px] text-white/20 uppercase tracking-widest mb-2">Phase 3</div>
          <h2 className="text-[15px] font-medium text-white/50 mb-2">{title}</h2>
          <p className="text-[12px] text-white/25 max-w-xs leading-relaxed">
            This page is part of the next development sprint. The API layer is already in place.
          </p>
        </div>
      </div>
    </div>
  )
}
