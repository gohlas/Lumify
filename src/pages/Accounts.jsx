import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useUIStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import { getAccounts, createAccount, updateAccount, deleteAccount, getAccountTx, getCurrencies } from '../api/firefly'
import { formatAmount, formatDate, formatDateShort } from '../utils'
import clsx from 'clsx'
import dayjs from 'dayjs'

const ACC_TYPES = ['asset', 'expense', 'revenue', 'liabilities']
const ROLES     = ['defaultAsset', 'sharedAsset', 'savingAsset', 'ccAsset', 'cashWalletAsset']
const EMPTY     = { name: '', type: 'asset', account_role: 'defaultAsset', currency_code: 'EUR', opening_balance: '', opening_balance_date: dayjs().format('YYYY-MM-DD'), notes: '' }

export default function Accounts() {
  const { addToast }                   = useUIStore()
  const { init: initCurrency, symbol } = useCurrencyStore()
  const [searchParams, setSearchParams]= useSearchParams()
  const [accounts,   setAccounts]      = useState([])
  const [loading,    setLoading]       = useState(true)
  const [typeFilter, setTypeFilter]    = useState('asset')
  const [showForm,   setShowForm]      = useState(false)
  const [editAcc,    setEditAcc]       = useState(null)
  const [form,       setForm]          = useState(EMPTY)
  const [saving,     setSaving]        = useState(false)
  const [confirmId,  setConfirmId]     = useState(null)
  const [deleting,   setDeleting]      = useState(false)
  // Account detail panel
  const [selectedId, setSelectedId]    = useState(searchParams.get('id') || null)
  const [accTx,      setAccTx]         = useState([])
  const [loadingTx,  setLoadingTx]     = useState(false)
  const [txPage,     setTxPage]        = useState(1)
  const [hasMoreTx,  setHasMoreTx]     = useState(false)
  const [currencies, setCurrencies]    = useState([])

  useEffect(() => { initCurrency() }, [initCurrency])

  useEffect(() => {
    getCurrencies().then(res => setCurrencies((res.data || []).filter(c => c.attributes?.enabled))).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try { const res = await getAccounts(typeFilter); setAccounts(res.data || []) }
    catch { addToast('Failed to load accounts.', 'error') }
    finally { setLoading(false) }
  }, [typeFilter, addToast])

  useEffect(() => { load() }, [load])

  // Load transactions when an account is selected
  const loadTx = useCallback(async (accId, page = 1) => {
    if (!accId) return
    setLoadingTx(true)
    try {
      const res  = await getAccountTx(accId, { page, limit: 20 })
      const list = res.data || []
      if (page === 1) setAccTx(list)
      else            setAccTx(prev => [...prev, ...list])
      const meta = res.meta?.pagination
      setHasMoreTx(meta ? meta.current_page < meta.total_pages : false)
      setTxPage(page)
    } catch { /* silent */ }
    finally { setLoadingTx(false) }
  }, [])

  useEffect(() => {
    if (selectedId) { setAccTx([]); loadTx(selectedId, 1) }
  }, [selectedId, loadTx])

  const selectAccount = (id) => {
    setSelectedId(id)
    setSearchParams(id ? { id } : {})
  }

  const selectedAcc = accounts.find(a => a.id === selectedId)

  const openCreate = () => { setEditAcc(null); setForm(EMPTY); setShowForm(true) }
  const openEdit   = (acc, e) => {
    e?.stopPropagation()
    setEditAcc(acc)
    setForm({
      name:            acc.attributes?.name            || '',
      type:            acc.attributes?.type            || 'asset',
      account_role:    acc.attributes?.account_role    || 'defaultAsset',
      currency_code:   acc.attributes?.currency_code   || 'EUR',
      opening_balance:      acc.attributes?.opening_balance            || '',
      opening_balance_date: (acc.attributes?.opening_balance_date || '').slice(0, 10),
      notes:                acc.attributes?.notes                  || '',
    })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) return addToast('Name is required.', 'error')
    setSaving(true)
    try {
      if (editAcc) { await updateAccount(editAcc.id, form); addToast('Account updated.', 'success') }
      else         { await createAccount(form);             addToast('Account created.', 'success') }
      setShowForm(false); load()
    } catch (e) { addToast(e?.response?.data?.message || 'Failed to save.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteAccount(confirmId)
      setAccounts(prev => prev.filter(a => a.id !== confirmId))
      if (selectedId === confirmId) selectAccount(null)
      addToast('Account deleted.', 'success')
    } catch { addToast('Failed to delete. Account may have transactions.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const totalBalance = accounts.reduce((s, a) => s + parseFloat(a.attributes?.current_balance || 0), 0)

  return (
    <div>
      <Topbar
        title="Accounts"
        subtitle={`${accounts.length} accounts`}
        actions={
          <button onClick={openCreate}
            className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all">
            <Icon name="plus" size={13}/>
          </button>
        }
      />

      <div className="flex h-[calc(100vh-57px)]">

        {/* Left: account list */}
        <div className={clsx(
          'flex flex-col border-r border-white/[0.05] overflow-y-auto transition-all',
          selectedId ? 'hidden md:flex md:w-[280px] md:flex-shrink-0' : 'flex-1'
        )}>
          {/* Total + filter */}
          <div className="p-4 border-b border-white/[0.05]">
            <div className="font-mono text-[11px] text-white/25 mb-3 tabular-nums">
              Total {formatAmount(totalBalance, symbol)}
            </div>
            <div className="flex bg-white/[0.04] border border-white/[0.06] rounded-xl p-0.5 gap-0.5">
              {ACC_TYPES.map(t => (
                <button key={t} onClick={() => setTypeFilter(t)}
                  className={clsx('flex-1 py-1 rounded-lg text-[11px] capitalize transition-all',
                    typeFilter === t ? 'bg-white/[0.08] text-white/80' : 'text-white/30 hover:text-white/50'
                  )}>{t}</button>
              ))}
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-2">
            {loading ? (
              [...Array(5)].map((_,i) => (
                <div key={i} className="flex items-center gap-3 p-3 mb-1">
                  <div className="w-8 h-8 bg-white/[0.05] rounded-xl animate-pulse flex-shrink-0"/>
                  <div className="flex-1"><div className="h-3 bg-white/[0.05] rounded w-2/3 animate-pulse mb-2"/><div className="h-2 bg-white/[0.04] rounded w-1/3 animate-pulse"/></div>
                </div>
              ))
            ) : accounts.length === 0 ? (
              <div className="text-center py-12 text-[12px] text-white/20">No {typeFilter} accounts.</div>
            ) : (
              accounts.map(acc => {
                const bal     = parseFloat(acc.attributes?.current_balance || 0)
                const sym     = acc.attributes?.currency_symbol || symbol || 'kr'
                const isSelected = acc.id === selectedId
                return (
                  <button key={acc.id}
                    onClick={() => selectAccount(isSelected ? null : acc.id)}
                    className={clsx(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-left group/acc mb-0.5',
                      isSelected ? 'bg-white/[0.06] border border-white/[0.08]' : 'hover:bg-white/[0.04] border border-transparent'
                    )}
                  >
                    <div className={clsx('icon-box flex-shrink-0', isSelected ? 'text-accent/60' : 'text-white/20')}>
                      <Icon name="accounts" size={12}/>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={clsx('text-[12px] font-medium truncate', isSelected ? 'text-white/80' : 'text-white/55')}>{acc.attributes?.name}</div>
                      <div className="text-[10px] text-white/20 capitalize">{acc.attributes?.account_role?.replace(/_/g,' ') || acc.attributes?.type}</div>
                    </div>
                    <div className="text-right">
                      <div className={clsx('font-mono text-[12px] tabular-nums', bal < 0 ? 'text-danger/60' : 'text-white/45')}>
                        {bal < 0 ? '−' : ''}{formatAmount(Math.abs(bal), sym)}
                      </div>
                    </div>
                    {/* Actions: always visible on mobile, hover-reveal on desktop */}
                    <div className="flex gap-0.5 md:opacity-0 md:group-hover/acc:opacity-100 transition-opacity ml-1">
                      <button onClick={e => openEdit(acc, e)}
                        className="w-6 h-6 rounded-lg hover:bg-white/[0.08] text-white/25 hover:text-white/60 flex items-center justify-center transition-all">
                        <Icon name="edit" size={11}/>
                      </button>
                      <button onClick={e => { e.stopPropagation(); setConfirmId(acc.id) }}
                        className="w-6 h-6 rounded-lg hover:bg-danger/10 text-white/25 hover:text-danger/60 flex items-center justify-center transition-all">
                        <Icon name="trash" size={11}/>
                      </button>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right: account detail + transactions */}
        {selectedId && selectedAcc && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Account header */}
            <div className="px-6 py-5 border-b border-white/[0.05] flex items-start justify-between flex-shrink-0">
              <div>
                <div className="text-[15px] font-medium text-white/80 mb-0.5">{selectedAcc.attributes?.name}</div>
                <div className="text-[11px] text-white/25 capitalize">
                  {selectedAcc.attributes?.account_role?.replace(/_/g,' ') || selectedAcc.attributes?.type}
                  {selectedAcc.attributes?.currency_code && ` · ${selectedAcc.attributes.currency_code}`}
                </div>
                <div className={clsx('font-mono text-[1.4rem] font-medium tabular-nums mt-3',
                  parseFloat(selectedAcc.attributes?.current_balance || 0) < 0 ? 'text-danger/70' : 'text-white/80'
                )}>
                  {formatAmount(
                    Math.abs(parseFloat(selectedAcc.attributes?.current_balance || 0)),
                    selectedAcc.attributes?.currency_symbol || symbol
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button
                  onClick={e => openEdit(selectedAcc, e)}
                  className="flex md:hidden items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] text-white/50 bg-white/[0.06] hover:bg-white/[0.09] active:bg-white/[0.12] transition-all"
                >
                  <Icon name="edit" size={11}/> Edit
                </button>
                <button onClick={() => selectAccount(null)} className="text-white/20 hover:text-white/50 transition-colors">
                  <Icon name="chevright" size={16}/>
                </button>
              </div>
            </div>

            {/* Transactions */}
            <div className="flex-1 overflow-y-auto">
              <div className="px-6 pt-4 pb-2">
                <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-white/20">Transactions</span>
              </div>

              {loadingTx && accTx.length === 0 ? (
                <div className="px-6 space-y-2">
                  {[...Array(6)].map((_,i) => <div key={i} className="h-10 bg-white/[0.04] rounded-xl animate-pulse"/>)}
                </div>
              ) : accTx.length === 0 ? (
                <div className="text-center py-16 text-[12px] text-white/20">No transactions found.</div>
              ) : (
                <div className="px-4 pb-4">
                  {accTx.map(tx => {
                    const t = tx.attributes?.transactions?.[0]
                    if (!t) return null
                    const isCredit = t.type === 'deposit'
                    const isDebit  = t.type === 'withdrawal'
                    const amt      = parseFloat(t.amount || 0)
                    const sym      = t.currency_symbol || symbol || 'kr'
                    return (
                      <div key={tx.id}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors">
                        <div className={clsx('w-1 h-6 rounded-full flex-shrink-0',
                          isCredit ? 'bg-ok/40' : isDebit ? 'bg-danger/40' : 'bg-white/20'
                        )}/>
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] text-white/65 truncate">{t.description}</div>
                          <div className="text-[10px] text-white/25 mt-0.5">
                            {formatDate(t.date)}
                            {t.category_name && ` · ${t.category_name}`}
                          </div>
                        </div>
                        <div className={clsx('font-mono text-[12px] tabular-nums flex-shrink-0',
                          isCredit ? 'text-ok/70' : isDebit ? 'text-danger/60' : 'text-white/40'
                        )}>
                          {isCredit ? '+' : isDebit ? '−' : '↔'}{formatAmount(amt, sym)}
                        </div>
                      </div>
                    )
                  })}

                  {hasMoreTx && (
                    <div className="flex justify-center pt-3">
                      <button onClick={() => loadTx(selectedId, txPage + 1)} disabled={loadingTx}
                        className="text-[11px] text-white/30 hover:text-white/60 transition-colors">
                        {loadingTx ? 'Loading…' : 'Load more'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Empty state when nothing selected */}
        {!selectedId && !loading && accounts.length > 0 && (
          <div className="hidden lg:flex flex-1 items-center justify-center text-[12px] text-white/15">
            Select an account to view transactions
          </div>
        )}
      </div>

      {/* Account Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-md bg-bg2 border border-white/[0.08] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
              <h2 className="text-[14px] font-medium text-white/70">{editAcc ? 'Edit Account' : 'New Account'}</h2>
              <button onClick={() => setShowForm(false)} className="text-white/25 hover:text-white/60 transition-colors">
                <Icon name="chevright" size={16}/>
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div><label className="label">Name</label><input className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Main Checking"/></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Type</label>
                  <select className="select" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                    {ACC_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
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
              {form.type === 'asset' && (
                <div>
                  <label className="label">Account Role</label>
                  <select className="select" value={form.account_role} onChange={e => setForm({...form, account_role: e.target.value})}>
                    {ROLES.map(r => <option key={r} value={r}>{r.replace(/([A-Z])/g,' $1').trim()}</option>)}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Opening Balance</label><input type="number" step="0.01" className="input" value={form.opening_balance} onChange={e => setForm({...form, opening_balance: e.target.value})} placeholder="0.00"/></div>
                <div><label className="label">Balance Date</label><input type="date" className="input" value={form.opening_balance_date} onChange={e => setForm({...form, opening_balance_date: e.target.value})}/></div>
              </div>
              <div><label className="label">Notes</label><textarea className="input h-16 resize-none" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})}/></div>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editAcc ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete account?" message="Accounts with transactions cannot be deleted." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}
