import { useUIStore } from '../../store'
import ToastContainer from '../ToastContainer'
import Icon from '../Icon'

export default function Topbar({ title, subtitle, actions }) {
  const { toggleSidebar } = useUIStore()

  return (
    <>
      <header className="sticky top-0 z-40 flex items-center px-4 sm:px-6 py-3.5 bg-bg/90 backdrop-blur-md border-b border-white/[0.05]">
        <div className="flex items-center gap-3 sm:gap-4 flex-shrink-0">
          <button
            onClick={toggleSidebar}
            className="w-7 h-7 flex items-center justify-center text-white/25 hover:text-white/60 transition-colors"
          >
            <Icon name="menu" size={16}/>
          </button>
          <div>
            <h1 className="text-[15px] font-medium text-white/80 tracking-tight leading-none">{title}</h1>
            {subtitle && <p className="text-[11px] text-white/25 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {/* Actions — scrollable on mobile so they don't overflow */}
        <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-2">
          {actions}
        </div>
      </header>
      <ToastContainer />
    </>
  )
}
