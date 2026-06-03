import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import DrillDownPanel from '../components/DrillDownPanel'
import { useCurrencyStore } from '../store/currency'
import PeriodNav from '../components/PeriodNav'
import { useUIStore, usePeriodStore } from '../store'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import { getBills, createBill, updateBill, deleteBill, getBillTx, getCurrencies } from '../api/firefly'
import { formatAmount, formatDate, formatDateShort, getCatBadgeClass, startOfMonth, endOfMonth } from '../utils'
import clsx from 'clsx'
import dayjs from 'dayjs'

const REPEAT_OPTIONS = ['weekly','monthly','quarterly','half-year','yearly']
const EMPTY = {
  name: '', amount_min: '', amount_max: '', date: dayjs().format('YYYY-MM-DD'),
  repeat_freq: 'monthly', skip: 0, active: true, currency_code: 'EUR', notes: '',
}

export default function Bills() {
  const { addToast } = useUIStore()
  const { offset, setOffset } = usePeriodStore()
  const { init: initCurrency } = useCurrencyStore()
  const [drillDown, setDrillDown] = useState(null)
  const [bills,      setBills]      = useState([])
  const [loading,    setLoading]    = useState(true)
  const [showForm,   setShowForm]   = useState(false)
  const [editBill,   setEditBill]   = useState(null)
  const [form,       setForm]       = useState(EMPTY)
  const [saving,     setSaving]     = useState(false)
  const [confirmId,  setConfirmId]  = useState(null)
  const [deleting,   setDeleting]   = useState(false)
  const [expanded,   setExpanded]   = useState(null)
  const [billTx,     setBillTx]     = useState({})
  const [loadingTx,  setLoadingTx]  = useState(false)
  const [currencies, setCurrencies] = useState([])

  useEffect(() => {
    initCurrency()
    getCurrencies().then(r => setCurrencies((r.data || []).filter(c => c.attributes?.enabled))).catch(() => {})
  }, [initCurrency])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getBills()
      setBills(res.data || [])
    } catch { addToast('Failed to load bills.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const expandBill = async (id) => {
    if (expanded === id) { setExpanded(null); return }
    setExpanded(id)
    if (!billTx[id]) {
      setLoadingTx(true)
      try {
        const start = dayjs().subtract(6, 'month').format('YYYY-MM-DD')
        const end   = dayjs().format('YYYY-MM-DD')
        const res   = await getBillTx(id, start, end)
        setBillTx(prev => ({ ...prev, [id]: res.data || [] }))
      } catch { /* silently skip */ }
      finally { setLoadingTx(false) }
    }
  }

  const openCreate = () => { setEditBill(null); setForm(EMPTY); setShowForm(true) }
  const openEdit   = (b) => {
    setEditBill(b)
    const a = b.attributes || {}
    setForm({
      name: a.name || '', amount_min: a.amount_min || '', amount_max: a.amount_max || '',
      date: a.date?.split('T')[0] || dayjs().format('YYYY-MM-DD'),
      repeat_freq: a.repeat_freq || 'monthly', skip: a.skip || 0,
      active: a.active !== false, currency_code: a.currency_code || 'EUR', notes: a.notes || '',
    })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.amount_min) return addToast('Name and minimum amount required.', 'error')
    setSaving(true)
    try {
      const payload = { ...form, amount_min: String(form.amount_min), amount_max: String(form.amount_max || form.amount_min), skip: Number(form.skip) }
      if (editBill) { await updateBill(editBill.id, payload); addToast('Bill updated.', 'success') }
      else          { await createBill(payload);              addToast('Bill created.', 'success') }
      setShowForm(false); load()
    } catch (e) { addToast(e?.response?.data?.message || 'Failed to save.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteBill(confirmId); setBills(prev => prev.filter(b => b.id !== confirmId)); addToast('Bill deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const paidBills   = bills.filter(b => b.attributes?.paid_dates?.length > 0)
  const unpaidBills = bills.filter(b => !b.attributes?.paid_dates?.length)

  return (
    <div>
      <Topbar
        title="Bills"
        subtitle={`${bills.length} bills · ${paidBills.length} paid this period`}
        actions={
          <div className="flex items-center gap-2">
            <PeriodNav offset={offset} setOffset={setOffset}/>
            <button onClick={openCreate}
              className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all">
              <Icon name="plus" size={13}/>
            </button>
          </div>
        }
      />
      <div className="p-6 space-y-4">

        {/* Summary row */}
        {!loading && bills.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Total bills', value: bills.length, color: 'text-accent' },
              { label: 'Unpaid',      value: unpaidBills.length, color: 'text-danger' },
              { label: 'Paid',        value: paidBills.length,   color: 'text-ok'     },
            ].map(s => (
              <div key={s.label} className="card py-3 text-center">
                <div className={clsx('font-display font-bold text-2xl', s.color)}>{s.value}</div>
                <div className="text-xs text-gray-500 mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Bills list */}
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">
              {[...Array(4)].map((_,i) => <div key={i} className="h-14 bg-white/[0.05] rounded-xl animate-pulse"/>)}
            </div>
          ) : bills.length === 0 ? (
            <div className="text-center py-16 text-sm text-gray-500">No bills yet. Create your first recurring bill!</div>
          ) : (
            <div>
              {bills.map((b, idx) => {
                const a       = b.attributes || {}
                const isPaid  = a.paid_dates?.length > 0
                const isOpen  = expanded === b.id
                const nextDate = a.next_expected_match
                const isOver  = nextDate && dayjs(nextDate).isBefore(dayjs())

                return (
                  <div key={b.id} className={clsx('border-b border-white/[0.06] last:border-0', !a.active && 'opacity-50')}>
                    <div className="flex items-center gap-3 px-5 py-4 hover:bg-white/[0.03] transition-colors">
                      {/* Status indicator */}
                      <div className={clsx('w-2.5 h-2.5 rounded-full flex-shrink-0', isPaid ? 'bg-ok' : isOver ? 'bg-danger animate-pulse' : 'bg-warn')} title={isPaid ? 'Paid' : isOver ? 'Overdue' : 'Upcoming'} />

                      {/* Info */}
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => expandBill(b.id)}>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold truncate">{a.name}</span>
                          {!a.active && <span className="badge bg-gray-500/10 text-gray-500 text-[10px]">Inactive</span>}
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {a.repeat_freq} · Next: {nextDate ? formatDateShort(nextDate) : '—'}
                          {isOver && <span className="text-danger ml-1">· Overdue</span>}
                        </div>
                      </div>

                      {/* Amount */}
                      <div className="text-right">
                        <div className="font-mono text-sm font-medium text-danger">
                          {a.amount_min === a.amount_max
                            ? formatAmount(a.amount_min, a.currency_symbol || '€')
                            : `${formatAmount(a.amount_min, a.currency_symbol || '€')} – ${formatAmount(a.amount_max, a.currency_symbol || '€')}`}
                        </div>
                        <div className={clsx('text-[10px] font-semibold', isPaid ? 'text-ok' : 'text-warn')}>
                          {isPaid ? '✓ Paid' : 'Unpaid'}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex gap-1 flex-shrink-0">
                        <button onClick={() => openEdit(b)} className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-gray-500 hover:text-white flex items-center justify-center text-xs transition-all" title="Edit">✏</button>
                        <button onClick={() => setConfirmId(b.id)} className="w-7 h-7 rounded-lg hover:bg-danger/10 text-gray-500 hover:text-danger flex items-center justify-center text-xs transition-all" title="Delete">🗑</button>
                      </div>
                    </div>

                    {/* Expanded transactions */}
                    {isOpen && (
                      <div className="px-5 pb-4 border-t border-white/[0.05] bg-white/[0.02]">
                        <div className="pt-3 mb-2 text-xs font-semibold text-gray-500 uppercase tracking-widest">Recent transactions</div>
                        {loadingTx ? (
                          <div className="text-xs text-gray-600">Loading…</div>
                        ) : (billTx[b.id] || []).length === 0 ? (
                          <div className="text-xs text-gray-600">No transactions found for this bill.</div>
                        ) : (
                          <div className="space-y-1">
                            {(billTx[b.id] || []).slice(0, 5).map(tx => {
                              const t = tx.attributes?.transactions?.[0]
                              if (!t) return null
                              return (
                                <div key={tx.id} className="flex items-center justify-between text-xs py-1">
                                  <span className="text-gray-400 font-mono">{formatDateShort(t.date)}</span>
                                  <span className="text-gray-300 flex-1 mx-3 truncate">{t.description}</span>
                                  <span className="font-mono text-danger">{formatAmount(t.amount, t.currency_symbol || '€')}</span>
                                </div>
                              )
                            })}
                          </div>
                        )}
                        {a.notes && (
                          <div className="mt-2 pt-2 border-t border-white/[0.05] text-xs text-gray-500">{a.notes}</div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bill Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-lg bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] flex-shrink-0">
              <h2 className="font-display font-bold text-lg">{editBill ? 'Edit Bill' : 'New Bill'}</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-500 hover:text-white text-xl">×</button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="label">Bill Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Netflix, Rent, Insurance…"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Min Amount</label>
                  <input type="number" step="0.01" min="0" className="input" value={form.amount_min} onChange={e => setForm({...form, amount_min: e.target.value})} placeholder="0.00"/>
                </div>
                <div>
                  <label className="label">Max Amount</label>
                  <input type="number" step="0.01" min="0" className="input" value={form.amount_max} onChange={e => setForm({...form, amount_max: e.target.value})} placeholder="Same as min"/>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">First due date</label>
                  <input type="date" className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})}/>
                </div>
                <div>
                  <label className="label">Currency</label>
                  <select className="select" value={form.currency_code} onChange={e => setForm({...form, currency_code: e.target.value})}>
                    {currencies.length === 0 && <option value={form.currency_code}>{form.currency_code || 'EUR'}</option>}
                    {currencies.map(c => (
                      <option key={c.id} value={c.attributes?.code}>
                        {c.attributes?.code} — {c.attributes?.name} ({c.attributes?.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Frequency</label>
                  <select className="select" value={form.repeat_freq} onChange={e => setForm({...form, repeat_freq: e.target.value})}>
                    {REPEAT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Skip (periods)</label>
                  <input type="number" min="0" className="input" value={form.skip} onChange={e => setForm({...form, skip: e.target.value})}/>
                </div>
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <textarea className="input h-16 resize-none" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})}/>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.active} onChange={e => setForm({...form, active: e.target.checked})} className="w-4 h-4 accent-accent"/>
                  <span className="text-sm text-gray-300">Active</span>
                </label>
              </div>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editBill ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete bill?" message="This will permanently delete the bill and all associated data." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}

