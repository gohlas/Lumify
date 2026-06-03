import { useState, useEffect, useCallback, useRef } from 'react'
import { useUIStore, usePeriodStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import PeriodNav from '../components/PeriodNav'
import { getTransactions, deleteTransaction, updateTransaction, createTransaction, getCategories, getTags, getAccounts } from '../api/firefly'
import { formatAmount, formatDate, getCatBadgeClass, startOfMonth, endOfMonth, monthLabel } from '../utils'
import { batchAddToDescCache } from '../utils/descCache'
import { tagStyle } from '../utils/tagColors'
import clsx from 'clsx'
import dayjs from 'dayjs'

const TYPE_FILTER = ['All', 'Expenses', 'Income', 'Transfers']

// Custom styled dropdown for bulk actions — avoids OS-native select rendering issues
function BulkDropdown({ placeholder, items, onSelect, keyFn, labelFn, disabled }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <button
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
        className="h-7 flex items-center gap-1.5 bg-white/[0.06] border border-white/[0.1] rounded-lg pl-2.5 pr-2 text-[11px] text-white/50 hover:border-accent/30 hover:bg-white/[0.09] hover:text-white/70 transition-all disabled:opacity-40 cursor-pointer"
      >
        {placeholder}
        <svg width="8" height="5" viewBox="0 0 8 5" fill="none" className="flex-shrink-0">
          <path d="M1 1l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
      {open && !disabled && (
        <div className="absolute top-full mt-1 left-0 z-50 min-w-[160px] max-h-52 overflow-y-auto bg-bg2 border border-white/[0.15] rounded-xl shadow-2xl shadow-black/60">
          {items.length === 0
            ? <div className="px-3 py-2.5 text-[11px] text-white/30 italic">No options</div>
            : items.map(item => (
              <button
                key={keyFn(item)}
                onClick={() => { onSelect(item); setOpen(false) }}
                className="w-full text-left px-3 py-1.5 text-[11px] text-white/70 hover:bg-white/[0.07] hover:text-white/90 transition-colors first:rounded-t-xl last:rounded-b-xl"
              >
                {labelFn(item)}
              </button>
            ))
          }
        </div>
      )}
    </div>
  )
}

export default function Transactions() {
  const { openModal, addToast, removeToast, txVersion, txPatch, setTxPatch } = useUIStore()
  const { init: initCurrency, symbol } = useCurrencyStore()
  const { offset, setOffset } = usePeriodStore()
  const [transactions, setTx]          = useState([])
  const [loading,    setLoading]        = useState(true)
  const [page,       setPage]           = useState(1)
  const [hasMore,    setHasMore]        = useState(false)
  const [typeFilter, setTypeFilter]     = useState('All')
  const [search,     setSearch]         = useState('')
  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)
  const [confirmId,      setConfirmId]      = useState(null)
  const [deleting,       setDeleting]       = useState(false)
  const [expandedTxId,   setExpandedTxId]   = useState(null)
  // Bulk selection
  const [selected,       setSelected]       = useState(new Set())
  const [bulkConfirm,    setBulkConfirm]    = useState(false)
  const [bulkProcessing, setBulkProcessing] = useState(false)
  const [sortField, setSortField] = useState(null)
  const [sortDir,   setSortDir]   = useState('desc')
  const [categories,     setCategories]     = useState([])
  const [tags,           setTags]           = useState([])
  const [accounts,       setAccounts]       = useState([])

  useEffect(() => { initCurrency() }, [initCurrency])
  useEffect(() => {
    getCategories().then(r => setCategories(r.data || [])).catch(() => {})
    getTags().then(r => setTags(r.data || [])).catch(() => {})
    getAccounts('asset').then(r => setAccounts(r.data || [])).catch(() => {})
  }, [])

  const load = useCallback(async (pg = 1) => {
    setLoading(true)
    try {
      const typeMap = { Expenses:'withdrawal', Income:'deposit', Transfers:'transfer' }
      const params  = { page: pg, limit: 30, start, end }
      if (typeFilter !== 'All') params.type = typeMap[typeFilter]
      const res  = await getTransactions(params)
      const list = res.data || []
      if (pg === 1) {
        setTx(list)
        batchAddToDescCache(list.map(tx => tx.attributes?.transactions?.[0]?.description))
      } else setTx(prev => [...prev, ...list])
      const meta = res.meta?.pagination
      setHasMore(meta ? meta.current_page < meta.total_pages : false)
      setPage(pg)
    } catch { addToast('Failed to load transactions.', 'error') }
    finally { setLoading(false) }
  }, [start, end, typeFilter, addToast])

  useEffect(() => { load(1) }, [load])
  useEffect(() => { if (txVersion > 0) load(1) }, [txVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!txPatch) return
    setTx(prev => prev.map(tx => {
      if (tx.id !== txPatch.id) return tx
      const attrs = { ...(tx.attributes?.transactions?.[0] || {}), ...txPatch.changes }
      return { ...tx, attributes: { ...tx.attributes, transactions: [attrs] } }
    }))
    setTxPatch(null)
  }, [txPatch, setTxPatch])

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteTransaction(confirmId); setTx(prev => prev.filter(t => t.id !== confirmId)); addToast('Deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const handleDuplicate = async (tx) => {
    const t = tx.attributes?.transactions?.[0]
    if (!t) return
    try {
      const txPayload = {
        type: t.type, date: dayjs().format('YYYY-MM-DDTHH:mm:ss'),
        amount: t.amount, description: t.description, tags: t.tags || [],
        ...(t.notes         && { notes: t.notes }),
        ...(t.category_name && { category_name: t.category_name }),
      }
      if (t.type === 'withdrawal') {
        if (t.source_id)        txPayload.source_id = String(t.source_id)
        if (t.destination_name) txPayload.destination_name = t.destination_name
      } else if (t.type === 'deposit') {
        if (t.destination_id) txPayload.destination_id = String(t.destination_id)
        if (t.source_name)    txPayload.source_name = t.source_name
      } else if (t.type === 'transfer') {
        if (t.source_id)      txPayload.source_id = String(t.source_id)
        if (t.destination_id) txPayload.destination_id = String(t.destination_id)
      }
      await createTransaction({ apply_rules: false, fire_webhooks: false, transactions: [txPayload] })
      addToast('Transaction duplicated.', 'success')
      load(1)
    } catch { addToast('Failed to duplicate.', 'error') }
  }

  const filtered = transactions.filter(tx => {
    if (!search) return true
    const t = tx.attributes?.transactions?.[0]
    return (t?.description || '').toLowerCase().includes(search.toLowerCase())
  })

  const toggleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('desc') }
  }

  const sorted = sortField ? [...filtered].sort((a, b) => {
    const ta = a.attributes?.transactions?.[0]
    const tb = b.attributes?.transactions?.[0]
    let va, vb
    if (sortField === 'date')        { va = ta?.date || '';                          vb = tb?.date || '' }
    else if (sortField === 'description') { va = (ta?.description || '').toLowerCase(); vb = (tb?.description || '').toLowerCase() }
    else if (sortField === 'amount') { va = parseFloat(ta?.amount || 0);             vb = parseFloat(tb?.amount || 0) }
    else { return 0 }
    return sortDir === 'asc' ? (va < vb ? -1 : va > vb ? 1 : 0) : (va > vb ? -1 : va < vb ? 1 : 0)
  }) : filtered

  // ── Selection ─────────────────────────────────────────────────
  const allSelected = filtered.length > 0 && filtered.every(tx => selected.has(tx.id))

  const toggleSelect = (id) => setSelected(prev => {
    const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s
  })
  const toggleSelectAll = () => {
    if (allSelected) setSelected(new Set())
    else setSelected(new Set(filtered.map(tx => tx.id)))
  }

  // ── Bulk operations ───────────────────────────────────────────
  const handleBulkDelete = async () => {
    const count = selected.size
    setBulkProcessing(true)
    const tid = addToast(`Deleting ${count} transaction${count > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      await Promise.all([...selected].map(id => deleteTransaction(id)))
      setTx(prev => prev.filter(t => !selected.has(t.id)))
      removeToast(tid); addToast(`${count} transaction${count > 1 ? 's' : ''} deleted.`, 'success')
      setSelected(new Set())
    } catch { removeToast(tid); addToast('Some deletions failed.', 'error') }
    finally { setBulkProcessing(false); setBulkConfirm(false) }
  }

  const handleBulkCategory = async (catName) => {
    if (!catName) return
    const count = selected.size
    setBulkProcessing(true)
    const tid = addToast(`Setting category for ${count} transaction${count > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      await Promise.all([...selected].map(id =>
        updateTransaction(id, { transactions: [{ category_name: catName }] })
      ))
      removeToast(tid); addToast(`Category set for ${count} transaction${count > 1 ? 's' : ''}.`, 'success')
      setSelected(new Set()); load(1)
    } catch { removeToast(tid); addToast('Some updates failed.', 'error') }
    finally { setBulkProcessing(false) }
  }

  const handleBulkTagReplace = async (tagName) => {
    if (!tagName) return
    const count = selected.size
    setBulkProcessing(true)
    const tid = addToast(`Replacing tags for ${count} transaction${count > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      await Promise.all([...selected].map(id =>
        updateTransaction(id, { transactions: [{ tags: [tagName] }] })
      ))
      removeToast(tid); addToast(`Tag replaced for ${count} transaction${count > 1 ? 's' : ''}.`, 'success')
      setSelected(new Set()); load(1)
    } catch { removeToast(tid); addToast('Some updates failed.', 'error') }
    finally { setBulkProcessing(false) }
  }

  const handleBulkTagAdd = async (tagName) => {
    if (!tagName) return
    const count = selected.size
    setBulkProcessing(true)
    const tid = addToast(`Adding tag to ${count} transaction${count > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      await Promise.all([...selected].map(id => {
        const tx = transactions.find(t => t.id === id)
        const existing = tx?.attributes?.transactions?.[0]?.tags || []
        const merged = [...new Set([...existing, tagName])]
        return updateTransaction(id, { transactions: [{ tags: merged }] })
      }))
      removeToast(tid); addToast(`Tag added to ${count} transaction${count > 1 ? 's' : ''}.`, 'success')
      setSelected(new Set()); load(1)
    } catch { removeToast(tid); addToast('Some updates failed.', 'error') }
    finally { setBulkProcessing(false) }
  }

  const handleBulkSource = async (accountId) => {
    if (!accountId) return
    const count = selected.size
    setBulkProcessing(true)
    const tid = addToast(`Updating source for ${count} transaction${count > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      await Promise.all([...selected].map(id =>
        updateTransaction(id, { transactions: [{ source_id: parseInt(accountId) }] })
      ))
      removeToast(tid); addToast(`Source account updated for ${count} transaction${count > 1 ? 's' : ''}.`, 'success')
      setSelected(new Set()); load(1)
    } catch { removeToast(tid); addToast('Some updates failed.', 'error') }
    finally { setBulkProcessing(false) }
  }


  return (
    <div>
      <Topbar
        title="Transactions"
        subtitle={`${filtered.length} shown`}
        actions={
          <>
            <PeriodNav offset={offset} setOffset={setOffset}/>
            <button onClick={() => openModal('transaction')}
              className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all">
              <Icon name="plus" size={13}/>
            </button>
          </>
        }
      />

      <div className="p-5 space-y-3">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Icon name="transactions" size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/20"/>
            <input className="input pl-8 w-52 text-[12px]" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)}/>
          </div>
          <div className="flex bg-white/[0.04] border border-white/[0.06] rounded-xl p-0.5 gap-0.5">
            {TYPE_FILTER.map(t => (
              <button key={t} onClick={() => setTypeFilter(t)}
                className={clsx('px-3 py-1 rounded-lg text-[11px] transition-all',
                  typeFilter === t ? 'bg-white/[0.08] text-white/80' : 'text-white/30 hover:text-white/50'
                )}>{t}</button>
            ))}
          </div>
        </div>

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 rounded-xl bg-bg2 border border-accent/25 animate-fade-up">
            {bulkProcessing ? (
              <>
                <svg className="animate-spin w-3.5 h-3.5 text-accent flex-shrink-0" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
                </svg>
                <span className="text-[12px] text-accent/80">Processing {selected.size} transactions…</span>
              </>
            ) : (
              <>
                <span className="text-[12px] font-semibold text-accent mr-1">{selected.size} selected</span>

                <BulkDropdown
                  placeholder="Set category…"
                  items={categories}
                  onSelect={c => handleBulkCategory(c.attributes?.name)}
                  keyFn={c => c.id}
                  labelFn={c => c.attributes?.name}
                />
                <BulkDropdown
                  placeholder="+ Add tag…"
                  items={tags}
                  onSelect={t => handleBulkTagAdd(t.attributes?.tag)}
                  keyFn={t => t.id}
                  labelFn={t => t.attributes?.tag}
                />
                <BulkDropdown
                  placeholder="= Replace tags…"
                  items={tags}
                  onSelect={t => handleBulkTagReplace(t.attributes?.tag)}
                  keyFn={t => t.id}
                  labelFn={t => t.attributes?.tag}
                />
                <BulkDropdown
                  placeholder="Source account…"
                  items={accounts}
                  onSelect={a => handleBulkSource(a.id)}
                  keyFn={a => a.id}
                  labelFn={a => a.attributes?.name}
                />

                <div className="flex-1"/>

                <button
                  onClick={() => setBulkConfirm(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-danger/10 border border-danger/25 text-danger/80 text-[11px] font-medium hover:bg-danger/20 hover:text-danger transition-all"
                >
                  <Icon name="trash" size={11}/> Delete {selected.size}
                </button>
                <button
                  onClick={() => setSelected(new Set())}
                  className="text-[11px] text-white/30 hover:text-white/60 px-2 transition-colors"
                >
                  ✕ Clear
                </button>
              </>
            )}
          </div>
        )}

        {/* Mobile cards — tap to reveal actions */}
        <div className="md:hidden card p-0 overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-2.5 border-b border-white/[0.05]">
            <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="w-3.5 h-3.5 accent-accent cursor-pointer"/>
            <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-white/20">Select all · tap for actions</span>
          </div>
          {loading && filtered.length === 0 ? (
            [...Array(6)].map((_,i) => <div key={i} className="h-[3.25rem] border-b border-white/[0.04] animate-pulse bg-white/[0.02]"/>)
          ) : filtered.length === 0 ? (
            <div className="text-center py-14 text-[12px] text-white/20">No transactions found.</div>
          ) : (
            sorted.map(tx => {
              const t = tx.attributes?.transactions?.[0]
              if (!t) return null
              const isCredit  = t.type === 'deposit'
              const isDebit   = t.type === 'withdrawal'
              const amt       = parseFloat(t.amount || 0)
              const sym       = t.currency_symbol || symbol || 'kr'
              const isSel     = selected.has(tx.id)
              const isExpanded = expandedTxId === tx.id
              return (
                <div key={tx.id} className="border-b border-white/[0.04] last:border-0">
                  <div
                    className={clsx('flex items-center gap-3 px-4 py-3 cursor-pointer', isSel && 'bg-accent/[0.04]', isExpanded && 'bg-white/[0.03]')}
                    onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                  >
                    <input type="checkbox" checked={isSel}
                      onChange={() => toggleSelect(tx.id)}
                      onClick={e => e.stopPropagation()}
                      className="w-3.5 h-3.5 accent-accent cursor-pointer flex-shrink-0"/>
                    <div className={clsx('w-1 h-7 rounded-full flex-shrink-0', isCredit ? 'bg-ok/40' : isDebit ? 'bg-danger/40' : 'bg-white/20')}/>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] text-white/70 truncate">{t.description}</div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] text-white/25 font-mono tabular-nums">{dayjs(t.date).format('MMM D')}</span>
                        {t.category_name && <span className="text-[10px] text-white/25">· {t.category_name}</span>}
                        {(t.tags || []).slice(0,1).map(tag => {
                          const s = tagStyle(tag)
                          return (
                            <span key={tag} className="text-[10px] px-1.5 rounded border"
                              style={{ color:s.color, background:s.background, borderColor:s.border.replace('1px solid ','') }}>
                              {tag}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                    <div className={clsx('font-mono text-[12px] tabular-nums flex-shrink-0',
                      isCredit ? 'text-ok/70' : isDebit ? 'text-danger/60' : 'text-white/40'
                    )}>
                      {isCredit ? '+' : isDebit ? '−' : '↔'}{formatAmount(amt, sym)}
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-white/[0.02] border-t border-white/[0.04]">
                      <button onClick={() => { openModal('transaction', tx); setExpandedTxId(null) }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.07] text-white/60 text-[11px] hover:bg-white/[0.12] active:bg-white/[0.15] transition-all">
                        <Icon name="edit" size={11}/> Edit
                      </button>
                      <button onClick={() => { handleDuplicate(tx); setExpandedTxId(null) }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.07] text-white/60 text-[11px] hover:bg-white/[0.12] active:bg-white/[0.15] transition-all">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
                        </svg>
                        Duplicate
                      </button>
                      <button onClick={() => { setConfirmId(tx.id); setExpandedTxId(null) }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-danger/[0.12] text-danger/70 text-[11px] hover:bg-danger/[0.22] active:bg-danger/[0.3] transition-all">
                        <Icon name="trash" size={11}/> Delete
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block card p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.05]">
                <th className="pl-4 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="w-3.5 h-3.5 accent-accent cursor-pointer"
                  />
                </th>
                {[
                  { label: 'Date',        field: 'date' },
                  { label: 'Description', field: 'description' },
                  { label: 'Account',     field: null },
                  { label: 'Category',    field: null },
                  { label: 'Tags',        field: null,   hidden: true },
                  { label: 'Amount',      field: 'amount', right: true },
                  { label: '',            field: null,   right: true },
                ].map(({ label, field, hidden, right }) => (
                  <th
                    key={label}
                    onClick={() => field && toggleSort(field)}
                    className={clsx(
                      'text-left text-[10px] font-medium uppercase tracking-[0.1em] text-white/20 px-3 py-3',
                      field && 'cursor-pointer hover:text-white/40 select-none',
                      hidden && 'hidden lg:table-cell',
                      right && 'text-right pr-5'
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      {label}
                      {field && sortField === field && (
                        <span className="text-accent/70">{sortDir === 'asc' ? '↑' : '↓'}</span>
                      )}
                      {field && sortField !== field && label && (
                        <span className="text-white/10">↕</span>
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && filtered.length === 0 ? (
                [...Array(8)].map((_,i) => (
                  <tr key={i}>{[...Array(7)].map((_,j) => (
                    <td key={j} className="px-3 py-3"><div className="h-3.5 bg-white/[0.04] rounded animate-pulse"/></td>
                  ))}</tr>
                ))
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-14 text-[12px] text-white/20">No transactions found.</td></tr>
              ) : (
                sorted.map(tx => {
                  const t        = tx.attributes?.transactions?.[0]
                  if (!t) return null
                  const isCredit = t.type === 'deposit'
                  const isDebit  = t.type === 'withdrawal'
                  const amt      = parseFloat(t.amount || 0)
                  const sym      = t.currency_symbol || symbol || 'kr'
                  const isSel    = selected.has(tx.id)
                  return (
                    <tr key={tx.id} className={clsx(
                      'table-row-hover border-b border-white/[0.03] last:border-0',
                      isSel && 'bg-accent/[0.04]'
                    )}>
                      <td className="pl-4 py-3 w-8">
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() => toggleSelect(tx.id)}
                          className="w-3.5 h-3.5 accent-accent cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <span className="text-[11px] text-white/25 font-mono tabular-nums">{dayjs(t.date).format('MMM D')}</span>
                      </td>
                      <td className="px-3 py-3 text-[12px] text-white/65 max-w-[180px] truncate">{t.description}</td>
                      <td className="px-3 py-3 text-[11px] text-white/30 max-w-[120px] truncate">
                        {isCredit ? t.destination_name : t.source_name}
                      </td>
                      <td className="px-3 py-3">
                        {t.category_name
                          ? <span className="text-[10px] text-white/30 bg-white/[0.04] px-2 py-0.5 rounded-md">{t.category_name}</span>
                          : <span className="text-white/15 text-[11px]">—</span>
                        }
                      </td>
                      <td className="px-3 py-3 hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {(t.tags || []).slice(0,2).map(tag => {
                            const s = tagStyle(tag)
                            return (
                              <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-md border"
                                style={{ color:s.color, background:s.background, borderColor:s.border.replace('1px solid ','') }}>
                                {tag}
                              </span>
                            )
                          })}
                          {(t.tags || []).length > 2 && (
                            <span className="text-[10px] text-white/30">+{t.tags.length - 2}</span>
                          )}
                        </div>
                      </td>
                      <td className={clsx('px-3 py-3 font-mono text-[12px] text-right tabular-nums',
                        isCredit ? 'text-ok/70' : isDebit ? 'text-danger/60' : 'text-white/40'
                      )}>
                        {isCredit ? '+' : isDebit ? '−' : '↔'}{formatAmount(amt, sym)}
                      </td>
                      <td className="px-3 py-3 pr-5 text-right">
                        <div className="flex items-center justify-end gap-0.5">
                          <button onClick={() => openModal('transaction', tx)}
                            className="w-6 h-6 rounded-lg hover:bg-white/[0.06] text-white/20 hover:text-white/60 flex items-center justify-center transition-all"
                            title="Edit">
                            <Icon name="edit" size={11}/>
                          </button>
                          <button onClick={() => handleDuplicate(tx)}
                            className="w-6 h-6 rounded-lg hover:bg-white/[0.06] text-white/20 hover:text-white/60 flex items-center justify-center transition-all"
                            title="Duplicate">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
                            </svg>
                          </button>
                          <button onClick={() => setConfirmId(tx.id)}
                            className="w-6 h-6 rounded-lg hover:bg-danger/10 text-white/20 hover:text-danger/60 flex items-center justify-center transition-all"
                            title="Delete">
                            <Icon name="trash" size={11}/>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="flex justify-center">
            <button onClick={() => load(page + 1)} disabled={loading}
              className="text-[11px] text-white/30 hover:text-white/60 transition-colors">
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>

      {confirmId && <ConfirmDialog title="Delete transaction?" message="This cannot be undone." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
      {bulkConfirm && (
        <ConfirmDialog
          title={`Delete ${selected.size} transactions?`}
          message="This cannot be undone."
          onConfirm={handleBulkDelete}
          onCancel={() => setBulkConfirm(false)}
          loading={bulkProcessing}
        />
      )}

    </div>
  )
}
