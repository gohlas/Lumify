import { useState, useEffect, useCallback } from 'react'
import { useUIStore } from '../store'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import { getPiggyBanks, createPiggyBank, updatePiggyBank, deletePiggyBank, getPiggyBankEvents, getAccounts, getCurrencies, createTransaction } from '../api/firefly'
import { formatAmount, formatDateShort } from '../utils'
import { logError } from '../utils/logger'
import clsx from 'clsx'
import dayjs from 'dayjs'

const EMPTY = { name: '', target_amount: '', current_amount: '', start_date: dayjs().format('YYYY-MM-DD'), target_date: '', notes: '', account_id: '', currency_id: '' }

export default function PiggyBanks() {
  const { addToast } = useUIStore()
  const [piggies,    setPiggies]   = useState([])
  const [accounts,   setAccounts]  = useState([])
  const [currencies, setCurrencies] = useState([])
  const [loading,   setLoading]   = useState(true)
  const [showForm,  setShowForm]  = useState(false)
  const [editPig,   setEditPig]   = useState(null)
  const [form,      setForm]      = useState(EMPTY)
  const [saving,    setSaving]    = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const [deleting,  setDeleting]  = useState(false)
  // Money modal
  const [moneyModal, setMoneyModal] = useState(null) // { pig, action: 'add'|'remove' }
  const [moneyAmt,   setMoneyAmt]   = useState('')
  const [moneyDesc,  setMoneyDesc]  = useState('')
  const [addingSaving, setAddingSaving] = useState(false)
  // Events
  const [events,    setEvents]    = useState({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [pigRes, accRes, curRes] = await Promise.all([getPiggyBanks(), getAccounts('asset'), getCurrencies()])
      setPiggies(pigRes.data || [])
      setAccounts(accRes.data || [])
      setCurrencies(curRes.data || [])
    } catch (e) { logError('PiggyBanks.load', e); addToast('Failed to load piggy banks.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const loadEvents = async (id) => {
    if (events[id]) return
    try {
      const res = await getPiggyBankEvents(id)
      setEvents(prev => ({ ...prev, [id]: res.data || [] }))
    } catch { /* skip */ }
  }

  const defaultCurrencyId = () => {
    const def = currencies.find(c => c.attributes?.default) || currencies[0]
    return def ? String(def.id) : ''
  }

  const openCreate = () => {
    setEditPig(null)
    setForm({ ...EMPTY, currency_id: defaultCurrencyId() })
    setShowForm(true)
  }
  const openEdit   = (p) => {
    setEditPig(p)
    const a = p.attributes || {}
    setForm({ name: a.name || '', target_amount: a.target_amount || '', current_amount: a.current_amount_for_diff || '', start_date: a.start_date?.split('T')[0] || '', target_date: a.target_date?.split('T')[0] || '', notes: a.notes || '', account_id: a.account_id || '', currency_id: a.currency_id || '' })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim())    return addToast('Name is required.', 'error')
    if (!form.account_id)     return addToast('Account is required.', 'error')
    if (!form.target_amount)  return addToast('Target amount is required.', 'error')
    setSaving(true)
    try {
      const payload = {
        name:          form.name.trim(),
        accounts:      [{ account_id: parseInt(form.account_id, 10) }],
        target_amount: String(form.target_amount),
        ...(form.current_amount ? { current_amount: String(form.current_amount) } : {}),
        ...(form.start_date     ? { start_date:     form.start_date }             : {}),
        ...(form.target_date    ? { target_date:    form.target_date }             : {}),
        ...(form.notes          ? { notes:          form.notes }                  : {}),
        ...(form.currency_id    ? { transaction_currency_id: parseInt(form.currency_id, 10) } : {}),
      }
      if (editPig) { await updatePiggyBank(editPig.id, payload); addToast('Piggy bank updated.', 'success') }
      else         { await createPiggyBank(payload);             addToast('Piggy bank created.', 'success') }
      setShowForm(false); load()
    } catch (e) {
      logError('PiggyBanks.handleSave', e, { payload: { name: form.name, accounts: form.account_id } })
      const errors = e?.response?.data?.errors
      const msg = errors ? Object.values(errors).flat().join(' ') : (e?.response?.data?.message || 'Failed to save.')
      addToast(msg, 'error')
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deletePiggyBank(confirmId); setPiggies(prev => prev.filter(p => p.id !== confirmId)); addToast('Piggy bank deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const handleMoney = async () => {
    if (!moneyAmt || parseFloat(moneyAmt) <= 0) return addToast('Enter a valid amount.', 'error')
    const { pig, action } = moneyModal
    const a = pig.attributes || {}
    setAddingSaving(true)
    try {
      // Firefly piggy banks are funded via transactions linked to the account
      const isAdd  = action === 'add'
      const accountId = a.account_id
      const payload = {
        apply_rules: false, fire_webhooks: false,
        transactions: [{
          type:        isAdd ? 'deposit' : 'withdrawal',
          date:        dayjs().format('YYYY-MM-DD'),
          amount:      String(moneyAmt),
          description: moneyDesc || `${isAdd ? 'Add to' : 'Remove from'} ${a.name}`,
          destination_id: isAdd ? accountId : undefined,
          source_id:      isAdd ? undefined  : accountId,
          piggy_bank_name: a.name,
        }]
      }
      await createTransaction(payload)
      addToast(`${isAdd ? 'Added' : 'Removed'} ${formatAmount(moneyAmt)} ${isAdd ? 'to' : 'from'} ${a.name}.`, 'success')
      setMoneyModal(null); setMoneyAmt(''); setMoneyDesc(''); load()
    } catch (e) {
      logError('PiggyBanks.handleMoney', e)
      addToast(e?.response?.data?.message || 'Failed to update piggy bank.', 'error')
    }
    finally { setAddingSaving(false) }
  }

  // Progress ring
  const Ring = ({ pct, color, size = 80 }) => {
    const r   = (size - 8) / 2
    const circ = 2 * Math.PI * r
    const dash = circ * Math.min(pct / 100, 1)
    return (
      <svg width={size} height={size} className="flex-shrink-0" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--chart-grid)" strokeWidth={6}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={6} strokeDasharray={circ} strokeDashoffset={circ - dash} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s ease' }}/>
      </svg>
    )
  }

  const totalTarget  = piggies.reduce((s, p) => s + parseFloat(p.attributes?.target_amount || 0), 0)
  const totalCurrent = piggies.reduce((s, p) => s + parseFloat(p.attributes?.current_amount_for_diff || 0), 0)

  return (
    <div>
      <Topbar
        title="Piggy Banks"
        subtitle={`${piggies.length} goals · ${formatAmount(totalCurrent)} / ${formatAmount(totalTarget)}`}
        actions={<button onClick={openCreate} className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all"><Icon name="plus" size={13}/></button>}
      />
      <div className="p-6 space-y-4">

        {/* Overview bar */}
        {!loading && piggies.length > 0 && (
          <div className="card">
            <div className="flex justify-between mb-2">
              <span className="text-xs text-gray-500">Total saved across all goals</span>
              <span className="font-mono text-sm text-accent">{formatAmount(totalCurrent)} / {formatAmount(totalTarget)}</span>
            </div>
            <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-accent to-emerald-400 rounded-full transition-all duration-1000" style={{ width: `${totalTarget > 0 ? Math.min((totalCurrent/totalTarget)*100, 100) : 0}%` }}/>
            </div>
          </div>
        )}

        {/* Piggy bank grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {[...Array(4)].map((_,i) => (
              <div key={i} className="card animate-pulse space-y-3">
                <div className="h-4 bg-white/[0.06] rounded w-2/3"/>
                <div className="h-20 bg-white/[0.06] rounded-full w-20 mx-auto"/>
                <div className="h-3 bg-white/[0.06] rounded w-full"/>
              </div>
            ))}
          </div>
        ) : piggies.length === 0 ? (
          <div className="text-center py-16 text-sm text-gray-500">No savings goals yet. Create your first piggy bank!</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {piggies.map(p => {
              const a          = p.attributes || {}
              const current    = parseFloat(a.current_amount_for_diff || 0)
              const target     = parseFloat(a.target_amount || 0)
              const pct        = target > 0 ? Math.min((current / target) * 100, 100) : 0
              const remaining  = Math.max(0, target - current)
              const daysLeft   = a.target_date ? dayjs(a.target_date).diff(dayjs(), 'day') : null
              const color      = pct >= 100 ? '#10b981' : pct >= 60 ? '#00d4aa' : pct >= 30 ? '#f59e0b' : '#f43f5e'

              return (
                <div key={p.id} className="card group" onMouseEnter={() => loadEvents(p.id)}>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">{a.name}</div>
                      {a.target_date && (
                        <div className={clsx('text-xs mt-0.5', daysLeft !== null && daysLeft < 30 ? 'text-warn' : 'text-gray-500')}>
                          {daysLeft !== null ? (daysLeft > 0 ? `${daysLeft} days left` : 'Past target date') : ''}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => openEdit(p)} className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-gray-500 hover:text-white flex items-center justify-center text-xs">✏</button>
                      <button onClick={() => setConfirmId(p.id)} className="w-7 h-7 rounded-lg hover:bg-danger/10 text-gray-500 hover:text-danger flex items-center justify-center text-xs">🗑</button>
                    </div>
                  </div>

                  {/* Ring */}
                  <div className="flex items-center gap-4 mb-4">
                    <div className="relative">
                      <Ring pct={pct} color={color}/>
                      <div className="absolute inset-0 flex items-center justify-center text-xs font-mono font-bold" style={{ color }}>{Math.round(pct)}%</div>
                    </div>
                    <div>
                      <div className="font-mono font-bold text-lg" style={{ color }}>{formatAmount(current)}</div>
                      <div className="text-xs text-gray-500">of {formatAmount(target)}</div>
                      {remaining > 0 && <div className="text-xs text-gray-600 mt-0.5">{formatAmount(remaining)} to go</div>}
                    </div>
                  </div>

                  {/* Add / Remove buttons */}
                  <div className="flex gap-2">
                    <button onClick={() => { setMoneyModal({ pig: p, action: 'add' }); setMoneyAmt(''); setMoneyDesc('') }}
                      className="flex-1 py-1.5 rounded-lg bg-ok/10 border border-ok/20 text-ok text-xs font-semibold hover:bg-ok/20 transition-all">
                      + Add money
                    </button>
                    <button onClick={() => { setMoneyModal({ pig: p, action: 'remove' }); setMoneyAmt(''); setMoneyDesc('') }}
                      className="flex-1 py-1.5 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs font-semibold hover:bg-danger/20 transition-all">
                      − Remove
                    </button>
                  </div>

                  {/* Recent events */}
                  {events[p.id]?.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-1">
                      {events[p.id].slice(0,3).map((ev, i) => (
                        <div key={i} className="flex justify-between text-xs">
                          <span className="text-gray-500">{formatDateShort(ev.attributes?.created_at)}</span>
                          <span className={parseFloat(ev.attributes?.amount || 0) > 0 ? 'text-ok' : 'text-danger'}>
                            {parseFloat(ev.attributes?.amount || 0) > 0 ? '+' : ''}{formatAmount(ev.attributes?.amount || 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-lg bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] flex-shrink-0">
              <h2 className="font-display font-bold text-lg">{editPig ? 'Edit Piggy Bank' : 'New Savings Goal'}</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-500 hover:text-white text-xl">×</button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="label">Name</label>
                <input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Holiday Fund, New Car…"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Account</label>
                  <select className="select" value={form.account_id} onChange={e => {
                    const acct = accounts.find(a => a.id === e.target.value)
                    setForm({...form, account_id: e.target.value, currency_id: String(acct?.attributes?.currency_id || '')})
                  }}>
                    <option value="">Select account…</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Currency</label>
                  <select className="select" value={form.currency_id} onChange={e => setForm({...form, currency_id: e.target.value})}>
                    <option value="">Account default</option>
                    {currencies.map(c => <option key={c.id} value={c.id}>{c.attributes?.code} — {c.attributes?.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Target Amount</label>
                  <input type="number" step="0.01" min="0" className="input" value={form.target_amount} onChange={e => setForm({...form, target_amount: e.target.value})} placeholder="5000.00"/>
                </div>
                <div>
                  <label className="label">Current Amount</label>
                  <input type="number" step="0.01" min="0" className="input" value={form.current_amount} onChange={e => setForm({...form, current_amount: e.target.value})} placeholder="0.00"/>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Start Date</label>
                  <input type="date" className="input" value={form.start_date} onChange={e => setForm({...form, start_date: e.target.value})}/>
                </div>
                <div>
                  <label className="label">Target Date (optional)</label>
                  <input type="date" className="input" value={form.target_date} onChange={e => setForm({...form, target_date: e.target.value})}/>
                </div>
              </div>
              <div>
                <label className="label">Notes</label>
                <textarea className="input h-16 resize-none" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})}/>
              </div>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editPig ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Money Modal */}
      {moneyModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMoneyModal(null)}/>
          <div className="relative w-full max-w-sm bg-bg2 border border-white/[0.1] rounded-2xl z-10 animate-fade-up p-5">
            <h2 className="font-display font-bold text-lg mb-4">
              {moneyModal.action === 'add' ? '+ Add money to' : '− Remove money from'} {moneyModal.pig.attributes?.name}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="label">Amount</label>
                <input type="number" step="0.01" min="0" className="input" autoFocus value={moneyAmt} onChange={e => setMoneyAmt(e.target.value)} placeholder="0.00"
                  onKeyDown={e => e.key === 'Enter' && handleMoney()}/>
              </div>
              <div>
                <label className="label">Description (optional)</label>
                <input className="input" value={moneyDesc} onChange={e => setMoneyDesc(e.target.value)} placeholder="Monthly contribution…"/>
              </div>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setMoneyModal(null)} disabled={addingSaving}>Cancel</button>
                <button className={clsx('flex-1 py-2 rounded-xl text-sm font-semibold transition-all', moneyModal.action === 'add' ? 'bg-ok/10 border border-ok/20 text-ok hover:bg-ok/20' : 'bg-danger/10 border border-danger/20 text-danger hover:bg-danger/20')} onClick={handleMoney} disabled={addingSaving}>
                  {addingSaving ? 'Saving…' : moneyModal.action === 'add' ? 'Add' : 'Remove'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete piggy bank?" message="This will permanently delete this savings goal." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}
