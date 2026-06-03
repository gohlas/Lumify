import { useState, useEffect, useCallback } from 'react'
import { useUIStore, usePeriodStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import PeriodNav from '../components/PeriodNav'
import DrillDownPanel from '../components/DrillDownPanel'
import { getCategories, createCategory, updateCategory, deleteCategory, getCategoryTransactions } from '../api/firefly'
import { formatAmount, getCategoryColor, startOfMonth, endOfMonth } from '../utils'
import clsx from 'clsx'

export default function Categories() {
  const { addToast }                   = useUIStore()
  const { init: initCurrency, symbol } = useCurrencyStore()
  const { offset, setOffset } = usePeriodStore()
  const [categories, setCategories]    = useState([])
  const [loading,    setLoading]       = useState(true)
  const [search,     setSearch]        = useState('')
  const [showForm,   setShowForm]      = useState(false)
  const [editCat,    setEditCat]       = useState(null)
  const [name,       setName]          = useState('')
  const [saving,     setSaving]        = useState(false)
  const [confirmId,  setConfirmId]     = useState(null)
  const [deleting,   setDeleting]      = useState(false)
  const [drillDown,  setDrillDown]     = useState(null)
  const [spendMap,   setSpendMap]      = useState({})

  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)

  useEffect(() => { initCurrency() }, [initCurrency])

  const load = useCallback(async () => {
    setLoading(true)
    setSpendMap({})
    try {
      const res = await getCategories()
      setCategories(res.data || [])
    } catch { addToast('Failed to load categories.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  // Load spend for visible categories when offset changes
  useEffect(() => {
    if (categories.length === 0) return
    categories.forEach(async (c) => {
      try {
        const res = await getCategoryTransactions(c.id, start, end)
        const txs = res.data || []
        const total = txs.reduce((s, tx) => {
          const t = tx.attributes?.transactions?.[0]
          return t?.type === 'withdrawal' ? s + Math.abs(parseFloat(t.amount || 0)) : s
        }, 0)
        setSpendMap(prev => ({ ...prev, [c.id]: { total, count: txs.filter(tx => tx.attributes?.transactions?.[0]?.type === 'withdrawal').length } }))
      } catch { /* skip */ }
    })
  }, [categories, start, end])

  const openCreate = () => { setEditCat(null); setName(''); setShowForm(true) }
  const openEdit   = (c) => { setEditCat(c); setName(c.attributes?.name || ''); setShowForm(true) }

  const handleSave = async () => {
    if (!name.trim()) return addToast('Name required.', 'error')
    setSaving(true)
    try {
      if (editCat) { await updateCategory(editCat.id, { name }); addToast('Updated.', 'success') }
      else         { await createCategory({ name });              addToast('Created.', 'success') }
      setShowForm(false); load()
    } catch (e) { addToast(e?.response?.data?.message || 'Failed.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteCategory(confirmId); setCategories(prev => prev.filter(c => c.id !== confirmId)); addToast('Deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const filtered = categories.filter(c =>
    (c.attributes?.name || '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      <Topbar
        title="Categories"
        subtitle={`${categories.length} categories`}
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
      <div className="p-5 space-y-4">

        <input className="input w-72 text-[12px]" placeholder="Search categories…" value={search} onChange={e => setSearch(e.target.value)}/>

        {/* Colour cloud — clickable */}
        {!loading && filtered.length > 0 && (
          <div className="card">
            <p className="card-title mb-3">All Categories — click to see transactions</p>
            <div className="flex flex-wrap gap-2">
              {filtered.map((c, i) => (
                <button key={c.id}
                  onClick={() => setDrillDown({ type:'category', id:c.id, name:c.attributes?.name, color: getCategoryColor(i) })}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all hover:scale-105 cursor-pointer"
                  style={{ background:`${getCategoryColor(i)}15`, borderColor:`${getCategoryColor(i)}30`, color: getCategoryColor(i) }}
                >
                  {c.attributes?.name}
                  {spendMap[c.id]?.count > 0 && (
                    <span style={{ opacity:0.6 }}>({spendMap[c.id].count})</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Table */}
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.05]">
                {['Category','Spent this period','Transactions',''].map(h => (
                  <th key={h} className="text-left text-[10px] font-medium uppercase tracking-[0.1em] text-white/20 px-4 py-3 first:pl-5 last:pr-5 last:text-right">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(6)].map((_,i) => (
                  <tr key={i}>{[...Array(4)].map((_,j) => (
                    <td key={j} className="px-4 py-3"><div className="h-3.5 bg-white/[0.04] rounded animate-pulse"/></td>
                  ))}</tr>
                ))
              ) : filtered.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-12 text-[12px] text-white/20">No categories found.</td></tr>
              ) : (
                filtered.map((c, i) => {
                  const spend = spendMap[c.id]
                  return (
                    <tr key={c.id} className="table-row-hover border-b border-white/[0.03] last:border-0"
                      onClick={() => setDrillDown({ type:'category', id:c.id, name:c.attributes?.name, color:getCategoryColor(i) })}>
                      <td className="px-4 py-3 pl-5">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: getCategoryColor(i) }}/>
                          <span className="text-[12px] text-white/65">{c.attributes?.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={clsx('font-mono text-[12px]', spend?.total ? 'text-danger/60' : 'text-white/20')}>
                          {spend?.total ? formatAmount(spend.total, symbol) : '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-white/30">
                        {spend?.count != null ? `${spend.count} expenses` : '—'}
                      </td>
                      <td className="px-4 py-3 pr-5 text-right">
                        <div className="flex items-center justify-end gap-0.5" onClick={e => e.stopPropagation()}>
                          <button onClick={() => openEdit(c)}
                            className="w-6 h-6 rounded-lg hover:bg-white/[0.06] text-white/20 hover:text-white/60 flex items-center justify-center transition-all">
                            <Icon name="edit" size={11}/>
                          </button>
                          <button onClick={() => setConfirmId(c.id)}
                            className="w-6 h-6 rounded-lg hover:bg-danger/10 text-white/20 hover:text-danger/60 flex items-center justify-center transition-all">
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
      </div>

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full max-w-sm bg-bg2 border border-white/[0.08] rounded-2xl z-10 animate-fade-up p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[14px] font-medium text-white/70">{editCat ? 'Edit Category' : 'New Category'}</h2>
              <button onClick={() => setShowForm(false)} className="text-white/25 hover:text-white/60 transition-colors"><Icon name="chevright" size={16}/></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Category Name</label>
                <input className="input" autoFocus value={name} onChange={e => setName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSave()} placeholder="e.g. Groceries, Transport…"/>
              </div>
              <div className="flex gap-3">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editCat ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete category?" message="Transactions will become uncategorised." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}

      {drillDown && (
        <DrillDownPanel type={drillDown.type} id={drillDown.id} name={drillDown.name} color={drillDown.color}
          start={start} end={end} onClose={() => setDrillDown(null)}/>
      )}
    </div>
  )
}
