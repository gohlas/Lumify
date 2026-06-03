import { useLayoutStore } from '../../store'
import Icon from '../Icon'
import clsx from 'clsx'

const GripIcon = () => (
  <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
    <circle cx="3" cy="2"  r="1.2"/>
    <circle cx="7" cy="2"  r="1.2"/>
    <circle cx="3" cy="6"  r="1.2"/>
    <circle cx="7" cy="6"  r="1.2"/>
    <circle cx="3" cy="10" r="1.2"/>
    <circle cx="7" cy="10" r="1.2"/>
  </svg>
)

// Static map — Tailwind must see these literal strings to include them in the build
const SPAN_CLASS = {
  1: 'lg:col-span-1',
  2: 'lg:col-span-2',
  3: 'lg:col-span-3',
  4: 'lg:col-span-4',
}

export default function DashboardCard({ id, title, icon, children, headerRight, layoutStore: extStore, colSpanOverride }) {
  const defaultStore = useLayoutStore()
  const { cards, toggleCard, moveCardTo, resizeCard } = extStore || defaultStore
  const card    = cards.find(c => c.id === id)
  const visible = card?.visible !== false
  const colSpan = colSpanOverride ?? card?.colSpan ?? 2
  const spanCls = SPAN_CLASS[colSpan] || 'lg:col-span-2'

  const onDragStart = (e) => {
    e.dataTransfer.setData('text/plain', id)
    e.dataTransfer.effectAllowed = 'move'
  }
  const onDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }
  const onDrop = (e) => {
    e.preventDefault()
    const fromId = e.dataTransfer.getData('text/plain')
    if (fromId && fromId !== id) moveCardTo(fromId, id)
  }

  if (!visible) {
    return (
      <div
        draggable
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={clsx(
          'flex items-center justify-between px-4 py-2.5 rounded-xl border border-dashed',
          'border-white/[0.05] text-white/20 hover:border-white/[0.1] hover:text-white/40',
          'transition-all cursor-pointer group',
          spanCls
        )}
        onClick={() => toggleCard(id)}
      >
        <div className="flex items-center gap-2 text-[11px]">
          <Icon name={icon} size={12} colored/>
          <span>{title}</span>
          <span className="text-white/15">(hidden)</span>
        </div>
        <span className="text-[10px] text-white/20 group-hover:text-accent/60 transition-colors">Show</span>
      </div>
    )
  }

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={clsx('card group/card relative animate-fade-up hover:z-10', spanCls)}
    >
      <div className="flex items-center gap-2.5 mb-4">
        <div className="icon-box text-white/30 flex-shrink-0">
          <Icon name={icon} size={13} colored/>
        </div>
        <span className="card-title flex-1">{title}</span>

        {/* headerRight — shown by default, fades on hover when controls appear */}
        {headerRight && (
          <div className="group-hover/card:opacity-0 group-hover/card:pointer-events-none transition-opacity duration-150">
            {headerRight}
          </div>
        )}

        {/* Controls: appear on hover */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover/card:opacity-100 transition-opacity duration-150 absolute right-5 top-5">
          {headerRight && <div className="mr-1.5 pointer-events-auto">{headerRight}</div>}

          {/* Resize narrower */}
          <button
            onClick={(e) => { e.stopPropagation(); resizeCard(id, colSpan - 1) }}
            disabled={colSpan <= 1}
            title="Narrower"
            className="w-5 h-6 rounded flex items-center justify-center text-white/25 hover:text-white/60 disabled:opacity-20 disabled:cursor-not-allowed transition-all text-[9px]"
          >◀</button>

          {/* Current span indicator */}
          <span className="text-[9px] text-white/20 w-3 text-center select-none">{colSpan}</span>

          {/* Resize wider */}
          <button
            onClick={(e) => { e.stopPropagation(); resizeCard(id, colSpan + 1) }}
            disabled={colSpan >= 4}
            title="Wider"
            className="w-5 h-6 rounded flex items-center justify-center text-white/25 hover:text-white/60 disabled:opacity-20 disabled:cursor-not-allowed transition-all text-[9px]"
          >▶</button>

          {/* Drag handle */}
          <div
            title="Drag to reorder"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-white/25 hover:bg-white/[0.06] hover:text-white/60 cursor-grab active:cursor-grabbing transition-all ml-0.5"
          >
            <GripIcon />
          </div>

          {/* Hide */}
          <button
            onClick={() => toggleCard(id)}
            title="Hide card"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-white/25 hover:bg-white/[0.06] hover:text-white/60 transition-all cursor-pointer"
          >
            <Icon name="eye" size={11}/>
          </button>
        </div>
      </div>
      {children}
    </div>
  )
}
