import { useState, useEffect, useCallback } from 'react'
import { useUIStore, usePeriodStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import PeriodNav from '../components/PeriodNav'
import DrillDownPanel from '../components/DrillDownPanel'
import { getBudgets, getBudgetLimits, createBudget, updateBudget, deleteBudget, createBudgetLimit, updateBudgetLimit, getCurrencies } from '../api/firefly'
import { formatAmount, pct, pctColor, pctBarColor, startOfMonth, endOfMonth } from '../utils'
import { logError } from '../utils/logger'
import clsx from 'clsx'

const EMPTY = { name: '', amount: '', currency_code: 'EUR', notes: '' }

export default function Budgets() {
  const { addToast }                   = useUIStore()
  const { init: initCurrency, symbol } = useCurrencyStore()
  const { offset, setOffset } = usePeriodStore()
  const [drillDown,  setDrillDown]      = useState(null)
  const [budgets,    setBudgets]        = useState([])
  const [loading,    setLoading]        = useState(true)
  const [showForm,   setShowForm]       = useState(false)
  const [editBudget, setEditBudget]     = useState(null)
  const [form,       setForm]           = useState(EMPTY)
  const [saving,     setSaving]         = useState(false)
  const [confirmId,  setConfirmId]      = useState(null)
  const [deleting,   setDeleting]       = useState(false)
  const [currencies, setCurrencies]     = useState([])

  useEffect(() => {
    initCurrency()
    getCurrencies().then(r => setCurrencies((r.data || []).filter(c => c.attributes?.enabled))).catch(() => {})
  }, [initCurrency])

  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res  = await getBudgets(start, end)
      const list = res.data || []
      const enriched = await Promise.all(
        list.map(async b => {
          try { const lim = await getBudgetLimits(b.id, start, end); return { ...b, limits: lim.data || [] } }
          catch { return { ...b, limits: [] } }
        })
      )
      setBudgets(enriched)
    } catch (e) { logError('Budgets.load', e); addToast('Failed to load budgets.', 'error') }
    finally { setLoading(false) }
  }, [start, end, addToast])

  useEffect(() => { load() }, [load])

  const openCreate = () => { setEditBudget(null); setForm(EMPTY); setShowForm(true) }
  const openEdit   = (b) => {
    setEditBudget(b)
    const limit = b.limits?.[0]
    setForm({ name: b.attributes?.name || '', amount: limit?.attributes?.amount || '', currency_code: limit?.attributes?.currency_code || 'EUR', notes: b.attributes?.notes || '' })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) return addToast('Name required.', 'error')
    setSaving(true)
    try {
      if (editBudget) {
        await updateBudget(editBudget.id, { name: form.name, notes: form.notes })
        if (form.amount) {
          const existing = editBudget.limits?.[0]
          const payload  = { amount: form.amount, currency_code: form.currency_code, start, end, period: 'monthly' }
          if (existing) await updateBudgetLimit(editBudget.id, existing.id, payload)
          else          await createBudgetLimit(editBudget.id, payload)
        }
        addToast('Budget updated.', 'success')
      } else {
        const res = await createBudget({ name: form.name, notes: form.notes })
        if (res.data?.id && form.amount)
          await createBudgetLimit(res.data.id, { amount: form.amount, currency_code: form.currency_code, start, end, period: 'monthly' })
        addToast('Budget created.', 'success')
      }
      setShowForm(false); load()
    } catch (e) { logError('Budgets.handleSave', e); addToast(e?.response?.data?.message || 'Failed to save.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteBudget(confirmId); setBudgets(prev => prev.filter(b => b.id !== confirmId)); addToast('Deleted.', 'success') }
    catch (e) { logError('Budgets.handleDelete', e); addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const totalLimit = budgets.reduce((s,b) => s + parseFloat(b.limits?.[0]?.attributes?.amount || 0), 0)
  const totalSpent = budgets.reduce((s,b) => s + Math.abs(parseFloat(b.attributes?.spent?.[0]?.sum || 0)), 0)

  return (
    <div>
      <Topbar
        title="Budgets"
        subtitle={`${budgets.length} budgets`}
        actions={
          <div className="flex items-center gap-2">
            <PeriodNav/>
            <button onClick={openCreate} className="flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent text-[14px] font-bold w-7 h-7 rounded-xl transition-all">
              <Icon name="plus" size={13}/>
            </button>
          </div>
        }
      />
      <div className="p-5 space-y-4">

        {/* Summary */}
        {!loading && budgets.length > 0 && totalLimit > 0 && (
          <div className="card py-4">
            <div className="flex justify-between text-[11px] text-white/30 mb-2">
              <span>Total spent</span>
              <span className="font-mono tabular-nums">{formatAmount(totalSpent)} / {formatAmount(totalLimit)}</span>
            </div>
            <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
              <div className={clsx('h-full rounded-full bar-fill', pctBarColor(pct(totalSpent, totalLimit)))}
                style={{ width:`${Math.min(pct(totalSpent,totalLimit),100)}%`, opacity:0.7 }}/>
            </div>
          </div>
        )}

        {/* Budget grid */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {[...Array(4)].map((_,i) => <div key={i} className="card h-20 animate-pulse"/>)}
          </div>
        ) : budgets.length === 0 ? (
          <div className="text-center py-16 text-[12px] text-white/20">No budgets for this period.</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {budgets.map(b => {
              const limit    = b.limits?.[0]
              const limitAmt = parseFloat(limit?.attributes?.amount || 0)
              const spent    = Math.abs(parseFloat(b.attributes?.spent?.[0]?.sum || 0))
              const p        = pct(spent, limitAmt)
              const remaining = Math.max(0, limitAmt - spent)
              return (
                <div key={b.id} className="card group/bud cursor-pointer" onClick={() => setDrillDown({ type:'budget', id:b.id, name:b.attributes?.name, color:'#f59e0b' })}>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="text-[13px] font-medium text-white/70">{b.attributes?.name}</div>
                      {limitAmt > 0
                        ? <div className="text-[10px] text-white/25 mt-0.5 font-mono tabular-nums">{formatAmount(remaining)} remaining of {formatAmount(limitAmt)}</div>
                        : <div className="text-[10px] text-white/20 mt-0.5">No limit set</div>
                      }
                    </div>
                    <div className="flex items-center gap-2">
                      {limitAmt > 0 && <span className={clsx('font-mono text-[14px] font-medium tabular-nums', pctColor(p))}>{p}%</span>}
                      <div className="flex gap-0.5 md:opacity-0 md:group-hover/bud:opacity-100 transition-opacity">
                        <button onClick={e => { e.stopPropagation(); openEdit(b) }} className="w-7 h-7 rounded-lg hover:bg-white/[0.06] text-white/30 hover:text-white/70 flex items-center justify-center"><Icon name="edit" size={12}/></button>
                        <button onClick={e => { e.stopPropagation(); setConfirmId(b.id) }} className="w-7 h-7 rounded-lg hover:bg-danger/10 text-white/30 hover:text-danger/70 flex items-center justify-center"><Icon name="trash" size={12}/></button>
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-[1.2rem] font-medium tabular-nums text-danger/60 mb-3">−{formatAmount(spent)}</div>
                  {limitAmt > 0 && (
                    <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
                      <div className={clsx('h-full rounded-full bar-fill', pctBarColor(p))} style={{ width:`${Math.min(p,100)}%`, opacity:0.7 }}/>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-md bg-bg2 border border-white/[0.08] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
              <h2 className="text-[14px] font-medium text-white/70">{editBudget ? 'Edit Budget' : 'New Budget'}</h2>
              <button onClick={() => setShowForm(false)} className="text-white/25 hover:text-white/60 transition-colors"><Icon name="chevright" size={16}/></button>
            </div>
            <div className="p-5 space-y-4">
              <div><label className="label">Budget Name</label><input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Groceries"/></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Monthly Limit</label><input type="number" step="0.01" min="0" className="input" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="300.00"/></div>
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
              <div><label className="label">Notes</label><textarea className="input h-16 resize-none" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})}/></div>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editBudget ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {drillDown && (
        <DrillDownPanel
          type="category"
          id={drillDown.id}
          name={drillDown.name}
          color={drillDown.color}
          start={start}
          end={end}
          onClose={() => setDrillDown(null)}
        />
      )}

      {confirmId && <ConfirmDialog title="Delete budget?" message="This will permanently delete the budget and its limits." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}
