import Icon from './Icon'
import clsx from 'clsx'
import dayjs from 'dayjs'
import { monthLabel } from '../utils'
import { usePeriodStore } from '../store'

export default function PeriodNav({ offset: propOffset, setOffset: propSetOffset, maxOffset = 24 }) {
  const store = usePeriodStore()

  const offset    = propOffset    !== undefined ? propOffset    : store.offset
  const setOffset = propSetOffset !== undefined ? propSetOffset : store.setOffset

  const fullLabel  = monthLabel(offset)
  const shortLabel = dayjs().subtract(offset, 'month').format("MMM 'YY")

  return (
    <div className="flex items-center gap-0.5 sm:gap-1">
      <button
        onClick={() => setOffset(Math.min(offset + 1, maxOffset))}
        disabled={offset >= maxOffset}
        className={clsx(
          'w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg transition-all',
          offset >= maxOffset
            ? 'text-white/10 cursor-not-allowed'
            : 'text-white/30 hover:text-white/70 hover:bg-white/[0.05]'
        )}
      >
        <Icon name="chevleft" size={12}/>
      </button>

      <span className="text-[11px] font-medium text-white/50 text-center tabular-nums select-none min-w-[58px] sm:min-w-[110px]">
        <span className="hidden sm:inline">{fullLabel}</span>
        <span className="sm:hidden">{shortLabel}</span>
      </span>

      <button
        onClick={() => setOffset(Math.max(0, offset - 1))}
        disabled={offset === 0}
        className={clsx(
          'w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg transition-all',
          offset === 0
            ? 'text-white/10 cursor-not-allowed'
            : 'text-white/30 hover:text-white/70 hover:bg-white/[0.05]'
        )}
      >
        <Icon name="chevright" size={12}/>
      </button>
    </div>
  )
}
