import { useState, useEffect, useCallback } from 'react'
import Icon from '../components/Icon'
import PeriodNav from '../components/PeriodNav'
import { useUIStore, usePeriodStore } from '../store'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import { getRecurrences, createRecurrence, updateRecurrence, deleteRecurrence, getAccounts, getCategories, getBudgets, getCurrencies } from '../api/firefly'
import { formatAmount, formatDateShort } from '../utils'
import { logError } from '../utils/logger'
import clsx from 'clsx'
import dayjs from 'dayjs'

const FREQ = ['daily','weekly','monthly','quarterly','half-year','yearly']
const TX_TYPES = [{ value:'withdrawal',label:'📤 Expense'},{value:'deposit',label:'📥 Income'},{value:'transfer',label:'↔ Transfer'}]

const EMPTY = {
  title: '', description: '', first_date: dayjs().format('YYYY-MM-DD'),
  repeat_until: '', repetitions: '', active: true,
  apply_rules: true, fire_webhooks: false,
  recurrences: [{ type:'monthly', moment:'1', skip: 0, weekend: 1 }],
  transactions: [{
    type:'withdrawal', description:'', amount:'', currency_code:'',
    source_id:'', destination_id:'', source_name:'',
    category_name:'', budget_name:'', tags:[], notes:'',
  }]
}

export default function Recurrences() {
  const { addToast } = useUIStore()
  const { offset, setOffset } = usePeriodStore()
  const [recurrences,     setRecurrences]     = useState([])
  const [accounts,        setAccounts]        = useState([])
  const [expenseAccounts, setExpenseAccounts] = useState([])
  const [revenueAccounts, setRevenueAccounts] = useState([])
  const [categories,      setCategories]      = useState([])
  const [currencies,      setCurrencies]      = useState([])
  const [loading,         setLoading]         = useState(true)
  const [showForm,    setShowForm]    = useState(false)
  const [editRec,     setEditRec]     = useState(null)
  const [form,        setForm]        = useState(EMPTY)
  const [saving,      setSaving]      = useState(false)
  const [confirmId,   setConfirmId]   = useState(null)
  const [deleting,    setDeleting]    = useState(false)
  const [expanded,    setExpanded]    = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // getRecurrences has its own catch so a broken list doesn't block account/currency dropdowns
      const [recRes, accRes, expRes, revRes, catRes, curRes] = await Promise.all([
        getRecurrences().catch(e => { logError('Recurrences.loadList', e); return { data: [] } }),
        getAccounts('asset'),
        getAccounts('expense'),
        getAccounts('revenue'),
        getCategories(),
        getCurrencies(),
      ])
      setRecurrences(recRes.data     || [])
      setAccounts(accRes.data        || [])
      setExpenseAccounts(expRes.data || [])
      setRevenueAccounts(revRes.data || [])
      setCategories(catRes.data      || [])
      setCurrencies(curRes.data      || [])
    } catch (e) { logError('Recurrences.load', e); addToast('Failed to load recurrences.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const defaultCurrencyCode = () => {
    const def = currencies.find(c => c.attributes?.default) || currencies[0]
    return def?.attributes?.code || ''
  }

  const openCreate = () => {
    const code = defaultCurrencyCode()
    setEditRec(null)
    setForm({ ...EMPTY, transactions: [{ ...EMPTY.transactions[0], currency_code: code }] })
    setShowForm(true)
  }
  const openEdit   = (r) => {
    const a  = r.attributes || {}
    const t0 = a.transactions?.[0] || {}
    const r0 = a.recurrences?.[0]  || {}
    setEditRec(r)
    setForm({
      title:        a.title        || '',
      description:  a.description  || '',
      first_date:   a.first_date?.split('T')[0] || '',
      repeat_until: a.repeat_until?.split('T')[0] || '',
      repetitions:  a.repetitions || '',
      active:       a.active !== false,
      apply_rules:  a.apply_rules !== false,
      fire_webhooks: a.fire_webhooks || false,
      recurrences: [{ type: r0.type || 'monthly', moment: r0.moment || '1', skip: r0.skip || 0, weekend: (r0.weekend >= 1 && r0.weekend <= 4) ? r0.weekend : 1 }],
      transactions: [{
        type:             t0.type             || 'withdrawal',
        description:      t0.description      || '',
        amount:           t0.amount           || '',
        currency_code:    t0.currency_code    || '',
        source_id:      t0.source_id      || '',
        destination_id: t0.destination_id || '',
        source_name:    t0.source_name    || '',
        category_name:    t0.category_name    || '',
        budget_name:      t0.budget_name      || '',
        tags:             t0.tags             || [],
        notes:            t0.notes            || '',
      }]
    })
    setShowForm(true)
  }

  const handleSave = async () => {
    const tx  = form.transactions[0]
    const rep = form.recurrences[0]
    if (!form.title.trim())  return addToast('Title is required.', 'error')
    if (!tx.description)     return addToast('Transaction description is required.', 'error')
    if (!tx.amount)          return addToast('Amount is required.', 'error')
    if (!tx.currency_code)   return addToast('Currency is required.', 'error')
    if ((tx.type === 'withdrawal' || tx.type === 'transfer') && !tx.source_id)
      return addToast('Source account is required.', 'error')
    if ((tx.type === 'withdrawal' || tx.type === 'deposit' || tx.type === 'transfer') && !tx.destination_id)
      return addToast('Destination account is required.', 'error')
    if (tx.type === 'deposit' && !tx.source_id)
      return addToast('Source (revenue) account is required.', 'error')
    setSaving(true)
    try {
      // Build explicit payload — never spread form directly to avoid sending empty strings
      const payload = {
        type:         tx.type,
        title:        form.title.trim(),
        first_date:   form.first_date,
        active:       form.active,
        apply_rules:  form.apply_rules,
        fire_webhooks: form.fire_webhooks,
        // Omit optional fields if empty — Firefly rejects empty strings
        ...(form.description ? { description: form.description } : {}),
        // End condition: send EXACTLY ONE — repeat_until (date) OR nr_of_repetitions (count ≥1)
        // When neither is set, default to a far-future date (run indefinitely)
        ...(form.repeat_until
          ? { repeat_until: form.repeat_until }
          : form.repetitions && parseInt(form.repetitions) >= 1
            ? { nr_of_repetitions: parseInt(form.repetitions) }
            : { repeat_until: '2099-12-31' }),
        // Firefly API calls the schedule array "repetitions" (NOT "recurrences")
        repetitions: [{
          type:    rep.type,
          moment:  String(rep.moment),
          skip:    rep.skip || 0,
          weekend: (rep.weekend >= 1 && rep.weekend <= 4) ? rep.weekend : 1,
        }],
        transactions: [{
          type:         tx.type,
          description:  tx.description,
          amount:       String(tx.amount),
          currency_code: tx.currency_code,
          source_id:      parseInt(tx.source_id),
          destination_id: parseInt(tx.destination_id),
          ...(tx.category_name    ? { category_name:    tx.category_name }               : {}),
          ...(tx.budget_name      ? { budget_name:      tx.budget_name }                 : {}),
          ...(tx.notes            ? { notes:            tx.notes }                       : {}),
        }],
      }
      if (editRec) { await updateRecurrence(editRec.id, payload); addToast('Recurrence updated.', 'success') }
      else         { await createRecurrence(payload);             addToast('Recurrence created.', 'success') }
      setShowForm(false); load()
    } catch (e) {
      logError('Recurrences.handleSave', e, { payload: { title: form.title, type: tx.type } })
      const errors = e?.response?.data?.errors
      const msg = errors ? Object.values(errors).flat().join(' ') : (e?.response?.data?.message || 'Failed to save.')
      addToast(msg, 'error')
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteRecurrence(confirmId); setRecurrences(prev => prev.filter(r => r.id !== confirmId)); addToast('Recurrence deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const setTx = (k, v) => setForm(f => ({ ...f, transactions: [{ ...f.transactions[0], [k]: v }] }))
  const setRep = (k, v) => setForm(f => ({ ...f, recurrences: [{ ...f.recurrences[0], [k]: v }] }))

  const freqLabel = (r) => {
    const rep = r.attributes?.recurrences?.[0]
    if (!rep) return ''
    return `${rep.type} · every ${rep.moment}`
  }

  return (
    <div>
      <Topbar
        title="Recurring Transactions"
        subtitle={`${recurrences.length} recurring entries`}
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
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">{[...Array(3)].map((_,i) => <div key={i} className="h-14 bg-white/[0.05] rounded-xl animate-pulse"/>)}</div>
          ) : recurrences.length === 0 ? (
            <div className="text-center py-16 text-sm text-gray-500">No recurring transactions. Set up automatic salary, rent, or subscription entries.</div>
          ) : (
            recurrences.map(r => {
              const a    = r.attributes || {}
              const tx   = a.transactions?.[0] || {}
              const isOpen = expanded === r.id
              const nextDue = a.latest_date
              return (
                <div key={r.id} className={clsx('border-b border-white/[0.06] last:border-0', !a.active && 'opacity-50')}>
                  <div className="flex items-center gap-3 px-5 py-4 hover:bg-white/[0.03] transition-colors">
                    <div className={clsx('w-2.5 h-2.5 rounded-full flex-shrink-0', a.active ? 'bg-ok' : 'bg-gray-600')}/>
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setExpanded(isOpen ? null : r.id)}>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{a.title}</span>
                        <span className={clsx('badge text-[10px]', tx.type === 'withdrawal' ? 'bg-danger/10 text-danger' : tx.type === 'deposit' ? 'bg-ok/10 text-ok' : 'bg-blue-500/10 text-blue-400')}>
                          {tx.type}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {freqLabel(r)} · Next: {nextDue ? formatDateShort(nextDue) : '—'}
                      </div>
                    </div>
                    <div className="text-right mr-2">
                      <div className={clsx('font-mono text-sm font-medium', tx.type === 'withdrawal' ? 'text-danger' : tx.type === 'deposit' ? 'text-ok' : 'text-blue-400')}>
                        {tx.type === 'withdrawal' ? '−' : tx.type === 'deposit' ? '+' : '↔'}
                        {formatAmount(tx.amount || 0, tx.currency_symbol || '€')}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => openEdit(r)} className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-gray-500 hover:text-white flex items-center justify-center text-xs">✏</button>
                      <button onClick={() => setConfirmId(r.id)} className="w-7 h-7 rounded-lg hover:bg-danger/10 text-gray-500 hover:text-danger flex items-center justify-center text-xs">🗑</button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className="px-5 pb-4 border-t border-white/[0.04] bg-white/[0.02] grid grid-cols-2 gap-3 text-xs text-gray-400 pt-3">
                      <div><span className="text-gray-600">Description:</span> {tx.description}</div>
                      <div><span className="text-gray-600">First date:</span> {a.first_date ? formatDateShort(a.first_date) : '—'}</div>
                      <div><span className="text-gray-600">Category:</span> {tx.category_name || '—'}</div>
                      <div><span className="text-gray-600">Repeat until:</span> {a.repeat_until ? formatDateShort(a.repeat_until) : 'indefinite'}</div>
                      {a.description && <div className="col-span-2"><span className="text-gray-600">Notes:</span> {a.description}</div>}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-2xl bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] flex-shrink-0">
              <h2 className="font-display font-bold text-lg">{editRec ? 'Edit Recurrence' : 'New Recurrence'}</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-500 hover:text-white text-xl">×</button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {/* Title */}
              <div>
                <label className="label">Title</label>
                <input className="input" value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Monthly Salary, Netflix…"/>
              </div>

              {/* Transaction type */}
              <div>
                <label className="label">Transaction Type</label>
                <div className="grid grid-cols-3 gap-2">
                  {TX_TYPES.map(t => (
                    <button key={t.value} type="button" onClick={() => setTx('type', t.value)}
                      className={clsx('py-2 rounded-xl text-xs font-semibold border transition-all', form.transactions[0].type === t.value ? 'bg-accent/10 border-accent/30 text-accent' : 'border-white/[0.08] text-gray-400 hover:border-white/20')}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transaction details */}
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="label">Description</label>
                  <input className="input" value={form.transactions[0].description} onChange={e => setTx('description', e.target.value)} placeholder="e.g. Monthly rent payment"/>
                </div>
                <div>
                  <label className="label">Amount</label>
                  <input type="number" step="0.01" min="0" className="input" value={form.transactions[0].amount} onChange={e => setTx('amount', e.target.value)} placeholder="0.00"/>
                </div>
                <div>
                  <label className="label">Currency</label>
                  <select className="select" value={form.transactions[0].currency_code} onChange={e => setTx('currency_code', e.target.value)}>
                    <option value="">Select currency…</option>
                    {currencies.map(c => <option key={c.id} value={c.attributes?.code}>{c.attributes?.code} — {c.attributes?.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Accounts */}
              {form.transactions[0].type === 'withdrawal' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">From (asset account)</label>
                    <select className="select" value={form.transactions[0].source_id} onChange={e => setTx('source_id', e.target.value)}>
                      <option value="">Select account…</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">To (expense account / payee)</label>
                    <select className="select" value={form.transactions[0].destination_id} onChange={e => setTx('destination_id', e.target.value)}>
                      <option value="">Select payee…</option>
                      {expenseAccounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                </div>
              )}
              {form.transactions[0].type === 'deposit' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">From (revenue account / payer)</label>
                    <select className="select" value={form.transactions[0].source_id} onChange={e => setTx('source_id', e.target.value)}>
                      <option value="">Select payer…</option>
                      {revenueAccounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">To (asset account)</label>
                    <select className="select" value={form.transactions[0].destination_id} onChange={e => setTx('destination_id', e.target.value)}>
                      <option value="">Select account…</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                </div>
              )}
              {form.transactions[0].type === 'transfer' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">From account</label>
                    <select className="select" value={form.transactions[0].source_id} onChange={e => setTx('source_id', e.target.value)}>
                      <option value="">Select account…</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">To account</label>
                    <select className="select" value={form.transactions[0].destination_id} onChange={e => setTx('destination_id', e.target.value)}>
                      <option value="">Select account…</option>
                      {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {/* Recurrence schedule */}
              <div className="border-t border-white/[0.07] pt-4">
                <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">Schedule</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Frequency</label>
                    <select className="select" value={form.recurrences[0].type} onChange={e => setRep('type', e.target.value)}>
                      {FREQ.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">On (day/week)</label>
                    <input className="input" value={form.recurrences[0].moment} onChange={e => setRep('moment', e.target.value)} placeholder="1 = 1st of month"/>
                  </div>
                  <div>
                    <label className="label">First date</label>
                    <input type="date" className="input" value={form.first_date} onChange={e => setForm({...form, first_date: e.target.value})}/>
                  </div>
                  <div>
                    <label className="label">Repeat until (optional)</label>
                    <input type="date" className="input" value={form.repeat_until} onChange={e => setForm({...form, repeat_until: e.target.value})}/>
                  </div>
                  <div className="col-span-2">
                    <label className="label">When date falls on a weekend</label>
                    <select className="select" value={form.recurrences[0].weekend} onChange={e => setRep('weekend', parseInt(e.target.value))}>
                      <option value={1}>Do nothing (skip)</option>
                      <option value={2}>Move to next Monday</option>
                      <option value={3}>Move to previous Friday</option>
                      <option value={4}>Always use that day</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Category */}
              <div>
                <label className="label">Category (optional)</label>
                <select className="select" value={form.transactions[0].category_name} onChange={e => setTx('category_name', e.target.value)}>
                  <option value="">No category</option>
                  {categories.map(c => <option key={c.id} value={c.attributes?.name}>{c.attributes?.name}</option>)}
                </select>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.active} onChange={e => setForm({...form, active: e.target.checked})} className="w-4 h-4 accent-accent"/>
                  <span className="text-sm text-gray-300">Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.apply_rules} onChange={e => setForm({...form, apply_rules: e.target.checked})} className="w-4 h-4 accent-accent"/>
                  <span className="text-sm text-gray-300">Apply rules</span>
                </label>
              </div>

              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editRec ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete recurrence?" message="This recurring transaction will be permanently deleted. Past transactions are not affected." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}
