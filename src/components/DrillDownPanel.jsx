import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { getCategoryTransactions, getTagTx } from '../api/firefly'
import { formatAmount, formatDate } from '../utils'
import { useCurrencyStore } from '../store/currency'
import { useUIStore } from '../store'
import Icon from './Icon'
import clsx from 'clsx'
import dayjs from 'dayjs'

export default function DrillDownPanel({ type, id, name, color, start, end, onClose }) {
  const { symbol }    = useCurrencyStore()
  const { openModal } = useUIStore()
  const [txs,     setTxs]     = useState([])
  const [loading, setLoading] = useState(true)
  const [total,   setTotal]   = useState(0)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    const fetch = type === 'category'
      ? getCategoryTransactions(id, start, end)
      : getTagTx(id, { start, end, limit: 100 })

    fetch
      .then(res => {
        const list = res.data || []
        setTxs(list)
        const t = list.reduce((s, tx) => {
          const a = tx.attributes?.transactions?.[0]
          return s + Math.abs(parseFloat(a?.amount || 0))
        }, 0)
        setTotal(t)
      })
      .catch(() => setTxs([]))
      .finally(() => setLoading(false))
  }, [type, id, start, end])

  const handleTxClick = (tx) => {
    openModal('transaction', tx)
    // Don't close the panel — user might want to click multiple
  }

  return createPortal(
    <>
      <div className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm" onClick={onClose}/>

      <div className="fixed right-0 top-0 h-full z-[130] w-full max-w-md bg-bg2 border-l border-white/[0.07] flex flex-col animate-slide-in">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06] flex-shrink-0">
          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color || '#00d4aa' }}/>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-medium text-white/80 truncate">{name}</div>
            <div className="text-[10px] text-white/25 mt-0.5 capitalize">
              {type} · {dayjs(start).format('MMM D')} – {dayjs(end).format('MMM D, YYYY')}
            </div>
          </div>
          <button onClick={onClose} className="text-white/25 hover:text-white/60 transition-colors">
            <Icon name="chevright" size={16}/>
          </button>
        </div>

        {/* Total */}
        {!loading && txs.length > 0 && (
          <div className="px-5 py-3 border-b border-white/[0.05] flex justify-between items-center flex-shrink-0">
            <span className="text-[11px] text-white/25">{txs.length} transactions · click any to edit</span>
            <span className="font-mono text-[13px] text-white/60 tabular-nums">{formatAmount(total, symbol)}</span>
          </div>
        )}

        {/* Transaction list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="px-5 pt-4 space-y-2">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-10 bg-white/[0.04] rounded-xl animate-pulse"/>
              ))}
            </div>
          ) : txs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-[12px] text-white/20">
              <Icon name={type === 'category' ? 'categories' : 'tags'} size={24} className="mb-3 opacity-20"/>
              No transactions for this period
            </div>
          ) : (
            <div className="px-3 py-3 space-y-0.5">
              {txs.map(tx => {
                const t       = tx.attributes?.transactions?.[0]
                if (!t) return null
                const isCredit = t.type === 'deposit'
                const isDebit  = t.type === 'withdrawal'
                const amt      = parseFloat(t.amount || 0)
                const sym      = t.currency_symbol || symbol || 'kr'
                const account  = isCredit ? t.destination_name : t.source_name
                return (
                  <button
                    key={tx.id}
                    onClick={() => handleTxClick(tx)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.05] transition-colors text-left group/tx"
                  >
                    <div className={clsx(
                      'w-1 h-5 rounded-full flex-shrink-0',
                      isCredit ? 'bg-ok/40' : isDebit ? 'bg-danger/40' : 'bg-white/20'
                    )}/>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] text-white/65 truncate">{t.description}</div>
                      <div className="text-[10px] text-white/25 flex gap-1.5">
                        <span>{formatDate(t.date)}</span>
                        {account && <><span>·</span><span className="truncate">{account}</span></>}
                      </div>
                    </div>
                    <div className={clsx(
                      'font-mono text-[12px] tabular-nums flex-shrink-0',
                      isCredit ? 'text-ok/70' : isDebit ? 'text-danger/60' : 'text-white/40'
                    )}>
                      {isCredit ? '+' : isDebit ? '−' : '↔'}{formatAmount(amt, sym)}
                    </div>
                    <Icon name="edit" size={11} className="text-white/15 group-hover/tx:text-white/40 transition-colors flex-shrink-0"/>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body
  )
}
