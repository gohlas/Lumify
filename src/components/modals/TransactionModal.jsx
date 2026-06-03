import { useState, useEffect, useRef } from 'react'
import { useUIStore } from '../../store'
import { useCurrencyStore } from '../../store/currency'
import Icon from '../Icon'
import {
  createTransaction, updateTransaction,
  getAccounts, getCategories, getTags,
  createCategory, createTag,
  getRuleGroups, createRule,
} from '../../api/firefly'
import CreatableSelect from '../CreatableSelect'
import { useT } from '../../utils/i18n'
import dayjs from 'dayjs'
import clsx from 'clsx'
import { readDescCache, addToDescCache } from '../../utils/descCache'

const TRIGGER_OPTIONS = [
  'from_account_starts','from_account_ends','from_account_is','from_account_contains',
  'to_account_starts','to_account_ends','to_account_is','to_account_contains',
  'amount_less','amount_more','amount_exactly',
  'description_starts','description_ends','description_is','description_contains',
  'category_is','budget_is','tag_is','currency_is',
  'has_attachments','has_no_attachments',
]
const ACTION_OPTIONS = [
  'set_category','clear_category','set_budget','clear_budget',
  'add_tag','remove_tag','clear_tags',
  'set_description','append_description','prepend_description',
  'set_source_account','set_destination_account',
  'convert_deposit','convert_withdrawal','convert_transfer',
  'delete_transaction',
]
const NO_VALUE_TRIGGERS = new Set(['has_attachments','has_no_attachments'])
const NO_VALUE_ACTIONS  = new Set(['clear_category','clear_budget','clear_tags','convert_deposit','convert_withdrawal','convert_transfer','delete_transaction'])
const ACC_TRIGGERS      = new Set(['from_account_is','from_account_starts','from_account_ends','from_account_contains','to_account_is','to_account_starts','to_account_ends','to_account_contains'])
const CAT_TRIGGERS      = new Set(['category_is'])
const ACC_ACTIONS       = new Set(['set_source_account','set_destination_account'])
const CAT_ACTIONS       = new Set(['set_category'])

function RuleValueInput({ type, value, onChange, categories, accounts, isAction = false }) {
  const noVal  = isAction ? NO_VALUE_ACTIONS  : NO_VALUE_TRIGGERS
  const accSet = isAction ? ACC_ACTIONS       : ACC_TRIGGERS
  const catSet = isAction ? CAT_ACTIONS       : CAT_TRIGGERS
  if (noVal.has(type))  return <span className="flex-1 text-[10px] text-white/20 italic">no value</span>
  if (catSet.has(type)) return (
    <select className="select flex-1" value={value} onChange={e => onChange(e.target.value)}>
      <option value="">category…</option>
      {categories.map(c => <option key={c.id} value={c.attributes?.name}>{c.attributes?.name}</option>)}
    </select>
  )
  if (accSet.has(type)) return (
    <select className="select flex-1" value={value} onChange={e => onChange(e.target.value)}>
      <option value="">account…</option>
      {accounts.map(a => <option key={a.id} value={a.attributes?.name}>{a.attributes?.name}</option>)}
    </select>
  )
  return <input className="input flex-1" value={value} onChange={e => onChange(e.target.value)} placeholder="value…"/>
}

const EMPTY = {
  type: 'withdrawal', date: dayjs().format('YYYY-MM-DD'),
  description: '', amount: '', source_id: '', destination_id: '',
  destination_name: '', category_name: '', tags: [], notes: '',
}

export default function TransactionModal() {
  const { modalData, closeModal, addToast, removeToast, bumpTxVersion, setTxPatch } = useUIStore()
  const { symbol } = useCurrencyStore()
  const isEdit = !!modalData
  const t = useT()

  const [form,        setForm]        = useState(EMPTY)
  const [accounts,    setAccounts]    = useState([])
  const [categories,  setCategories]  = useState([])
  const [tags,        setTags]        = useState([])
  const [loading,     setLoading]     = useState(false)
  const [loadingData, setLoadingData] = useState(true)
  const originalFormRef = useRef(null)
  const [rulePanel,   setRulePanel]   = useState(false)
  const [descCache]                   = useState(() => readDescCache())
  const [showSugg,    setShowSugg]    = useState(false)
  const [activeSugIdx,setActiveSugIdx]= useState(-1)
  const [ruleGroups,  setRuleGroups]  = useState([])
  const [ruleForm,    setRuleForm]    = useState({ title: '', group_id: '', triggers: [], actions: [] })
  const [savingRule,  setSavingRule]  = useState(false)

  useEffect(() => {
    Promise.all([getAccounts('asset'), getCategories(), getTags(), getRuleGroups()])
      .then(([accs, cats, tgs, rgs]) => {
        setAccounts(accs.data   || [])
        setCategories(cats.data || [])
        setTags(tgs.data        || [])
        setRuleGroups(rgs.data  || [])
      })
      .finally(() => setLoadingData(false))
  }, [])

  useEffect(() => {
    if (isEdit && modalData) {
      const tx = modalData.attributes?.transactions?.[0] || {}
      const initial = {
        type:             tx.type             || 'withdrawal',
        date:             tx.date?.split('T')[0] || dayjs().format('YYYY-MM-DD'),
        description:      tx.description      || '',
        amount:           tx.amount           || '',
        source_id:        tx.source_id        || '',
        destination_id:   tx.destination_id   || '',
        destination_name: tx.destination_name || tx.source_name || '',
        category_name:    tx.category_name    || '',
        tags:             tx.tags             || [],
        notes:            tx.notes            || '',
      }
      setForm(initial)
      originalFormRef.current = initial
    }
  }, [isEdit, modalData])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleCreateCategory = async (name) => {
    try {
      const res = await createCategory({ name })
      setCategories(prev => [...prev, res.data])
      addToast(t('transactions.toast.categoryCreated', { name }), 'success')
      return { value: name, label: name }
    } catch { addToast(t('transactions.toast.categoryFailed'), 'error'); return null }
  }

  const handleCreateTag = async (name) => {
    try {
      const res = await createTag({ tag: name })
      setTags(prev => [...prev, res.data])
      addToast(t('transactions.toast.tagCreated', { name }), 'success')
      return { value: name, label: name }
    } catch { addToast(t('transactions.toast.tagFailed'), 'error'); return null }
  }

  const setTrigger    = (i, k, v) => setRuleForm(f => ({ ...f, triggers: f.triggers.map((tr, idx) => idx === i ? { ...tr, [k]: v } : tr) }))
  const setAction     = (i, k, v) => setRuleForm(f => ({ ...f, actions:  f.actions.map((ac, idx)  => idx === i ? { ...ac, [k]: v } : ac) }))
  const addTrigger    = () => setRuleForm(f => ({ ...f, triggers: [...f.triggers, { type: 'description_contains', value: '', enabled: true }] }))
  const addAction     = () => setRuleForm(f => ({ ...f, actions:  [...f.actions,  { type: 'set_category',         value: '', enabled: true }] }))
  const removeTrigger = (i) => setRuleForm(f => ({ ...f, triggers: f.triggers.filter((_, idx) => idx !== i) }))
  const removeAction  = (i) => setRuleForm(f => ({ ...f, actions:  f.actions.filter((_, idx)  => idx !== i) }))

  const openRulePanel = () => {
    const tx = modalData?.attributes?.transactions?.[0] || form
    const triggers = [
      (tx.description || form.description) && { type: 'description_contains', value: tx.description || form.description, enabled: true },
      (tx.source_name) && { type: 'from_account_is', value: tx.source_name, enabled: true },
      (tx.destination_name || form.destination_name) && { type: 'to_account_is', value: tx.destination_name || form.destination_name, enabled: false },
      (tx.category_name || form.category_name) && { type: 'category_is', value: tx.category_name || form.category_name, enabled: false },
    ].filter(Boolean)
    const actions = [
      (tx.category_name || form.category_name) && { type: 'set_category', value: tx.category_name || form.category_name, enabled: true },
    ].filter(Boolean)
    setRuleForm({
      title: `Auto: ${(tx.description || form.description || 'Untitled').slice(0, 55)}`,
      group_id: ruleGroups[0]?.id || '',
      triggers,
      actions,
    })
    setRulePanel(true)
  }

  const saveRule = async () => {
    if (!ruleForm.title.trim() || !ruleForm.group_id) return addToast(t('transactions.errors.ruleRequired'), 'error')
    setSavingRule(true)
    try {
      await createRule({
        title: ruleForm.title, rule_group_id: ruleForm.group_id,
        trigger: 'store-journal', active: true, strict: true, stop_processing: false,
        triggers: ruleForm.triggers.filter(tr => tr.enabled).map(({ type, value }) => ({ type, value, stop_processing: false, active: true })),
        actions:  ruleForm.actions.filter(a => a.enabled).map(({ type, value }, i) => ({ type, value, stop_processing: false, active: true, order: i + 1 })),
      })
      addToast(t('transactions.toast.ruleCreated'), 'success')
      setRulePanel(false)
    } catch { addToast(t('transactions.toast.ruleFailed'), 'error') }
    finally { setSavingRule(false) }
  }

  const handleSubmit = async () => {
    if (!form.description.trim()) return addToast(t('transactions.errors.description'), 'error')
    if (!form.amount || parseFloat(form.amount) <= 0) return addToast(t('transactions.errors.amount'), 'error')
    if (form.type === 'withdrawal' && !form.source_id) return addToast(t('transactions.errors.source'), 'error')
    if (form.type === 'deposit'   && !form.source_id) return addToast(t('transactions.errors.destination'), 'error')
    if (form.type === 'transfer'  && (!form.source_id || !form.destination_id))
      return addToast(t('transactions.errors.transfer'), 'error')

    const txPayload = {
      type:        form.type,
      date:        dayjs(form.date).format('YYYY-MM-DDTHH:mm:ss'),
      amount:      String(parseFloat(form.amount).toFixed(2)),
      description: form.description.trim(),
      tags:        form.tags,
      ...(form.notes?.trim()         && { notes: form.notes.trim() }),
      ...(form.category_name?.trim() && { category_name: form.category_name.trim() }),
    }
    if (form.type === 'withdrawal') {
      txPayload.source_id = String(form.source_id)
      if (form.destination_name?.trim()) txPayload.destination_name = form.destination_name.trim()
    } else if (form.type === 'deposit') {
      txPayload.destination_id = String(form.source_id)
      if (form.destination_name?.trim()) txPayload.source_name = form.destination_name.trim()
    } else if (form.type === 'transfer') {
      txPayload.source_id      = String(form.source_id)
      txPayload.destination_id = String(form.destination_id)
    }
    const payload = { apply_rules: true, fire_webhooks: true, transactions: [txPayload] }

    if (isEdit) {
      const orig = originalFormRef.current || {}
      const financialChanged = (
        form.amount     !== orig.amount     ||
        form.date       !== orig.date       ||
        form.type       !== orig.type       ||
        form.source_id  !== orig.source_id  ||
        form.destination_id !== orig.destination_id
      )

      addToDescCache(form.description.trim())
      const savingMsg = t('transactions.toast.saving')
      const updatedMsg = t('transactions.toast.updated')
      closeModal()

      if (financialChanged) {
        const processingId = addToast(savingMsg, 'loading', 0)
        try {
          await updateTransaction(modalData.id, payload)
          removeToast(processingId)
          addToast(updatedMsg, 'success')
          bumpTxVersion()
        } catch (e) {
          removeToast(processingId)
          const data   = e?.response?.data
          const detail = data?.errors
            ? Object.values(data.errors).flat().join(' · ')
            : data?.message
          addToast(detail || t('common.error'), 'error')
        }
      } else {
        // Non-financial change: patch local list in place, no reload needed
        addToast(updatedMsg, 'success')
        setTxPatch({
          id: modalData.id,
          changes: {
            description:      form.description.trim(),
            category_name:    form.category_name?.trim() || '',
            tags:             form.tags,
            notes:            form.notes?.trim() || '',
            destination_name: form.destination_name?.trim() || '',
          }
        })
        updateTransaction(modalData.id, payload).catch((e) => {
          const data   = e?.response?.data
          const detail = data?.errors
            ? Object.values(data.errors).flat().join(' · ')
            : data?.message
          addToast(detail || t('common.error'), 'error')
        })
        return
      }
    } else {
      setLoading(true)
      try {
        await createTransaction(payload)
        addToast(t('transactions.toast.created'), 'success')
        addToDescCache(form.description.trim())
        bumpTxVersion()
        closeModal()
      } catch (e) {
        const data   = e?.response?.data
        const detail = data?.errors
          ? Object.values(data.errors).flat().join(' · ')
          : data?.message
        addToast(detail || t('common.error'), 'error')
      } finally { setLoading(false) }
    }
  }

  const catOptions = categories.map(c => ({ value: c.attributes?.name || c.id, label: c.attributes?.name || c.id }))
  const tagOptions = tags.map(tg => ({ value: tg.attributes?.tag || tg.id, label: tg.attributes?.tag || tg.id }))
  const accOptions = accounts.map(a => ({ value: a.id, label: a.attributes?.name }))

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeModal}/>
      <div className="relative w-full sm:max-w-lg bg-bg2 border border-white/[0.08] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06] flex-shrink-0">
          <h2 className="text-[14px] font-medium text-white/70">{isEdit ? t('transactions.edit') : t('transactions.new')}</h2>
          <button onClick={closeModal} className="text-white/25 hover:text-white/60 transition-colors"><Icon name="chevright" size={16}/></button>
        </div>

        {loadingData ? (
          <div className="p-6 text-center text-[12px] text-white/25">{t('common.loading')}</div>
        ) : rulePanel ? (
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <button onClick={() => setRulePanel(false)} className="flex items-center gap-1 text-[11px] text-white/35 hover:text-white/65 transition-colors">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              {t('transactions.backToTransaction')}
            </button>
            <div>
              <label className="label">{t('transactions.ruleTitle')}</label>
              <input className="input" value={ruleForm.title} onChange={e => setRuleForm(f => ({...f, title: e.target.value}))}/>
            </div>
            <div>
              <label className="label">{t('transactions.ruleGroup')}</label>
              <select className="select" value={ruleForm.group_id} onChange={e => setRuleForm(f => ({...f, group_id: e.target.value}))}>
                <option value="">{t('transactions.ruleGroupSelect')}</option>
                {ruleGroups.map(g => <option key={g.id} value={g.id}>{g.attributes?.title}</option>)}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-white/30 uppercase tracking-widest">{t('transactions.conditions')}</span>
                <button onClick={addTrigger} className="text-xs text-accent hover:underline">+ Add</button>
              </div>
              <div className="space-y-2">
                {ruleForm.triggers.map((trig, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <input type="checkbox" checked={trig.enabled}
                      onChange={e => setTrigger(i, 'enabled', e.target.checked)}
                      className="w-3.5 h-3.5 accent-accent flex-shrink-0"/>
                    <select className="select" style={{ flex: '0 0 148px' }} value={trig.type}
                      onChange={e => { setTrigger(i, 'type', e.target.value); setTrigger(i, 'value', '') }}>
                      {TRIGGER_OPTIONS.map(o => <option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
                    </select>
                    <RuleValueInput type={trig.type} value={trig.value} onChange={v => setTrigger(i, 'value', v)} categories={categories} accounts={accounts}/>
                    <button onClick={() => removeTrigger(i)}
                      className="w-6 h-6 flex-shrink-0 rounded hover:bg-danger/10 text-white/20 hover:text-danger flex items-center justify-center text-base">×</button>
                  </div>
                ))}
                {ruleForm.triggers.length === 0 && <div className="text-[11px] text-white/25 italic">No conditions — click + Add</div>}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-white/30 uppercase tracking-widest">{t('transactions.actions')}</span>
                <button onClick={addAction} className="text-xs text-warn/70 hover:underline">+ Add</button>
              </div>
              <div className="space-y-2">
                {ruleForm.actions.map((act, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <input type="checkbox" checked={act.enabled}
                      onChange={e => setAction(i, 'enabled', e.target.checked)}
                      className="w-3.5 h-3.5 accent-accent flex-shrink-0"/>
                    <select className="select" style={{ flex: '0 0 148px' }} value={act.type}
                      onChange={e => { setAction(i, 'type', e.target.value); setAction(i, 'value', '') }}>
                      {ACTION_OPTIONS.map(o => <option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
                    </select>
                    <RuleValueInput type={act.type} value={act.value} onChange={v => setAction(i, 'value', v)} categories={categories} accounts={accounts} isAction/>
                    <button onClick={() => removeAction(i)}
                      className="w-6 h-6 flex-shrink-0 rounded hover:bg-danger/10 text-white/20 hover:text-danger flex items-center justify-center text-base">×</button>
                  </div>
                ))}
                {ruleForm.actions.length === 0 && <div className="text-[11px] text-white/25 italic">No actions — click + Add</div>}
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <button className="btn-secondary flex-1" onClick={() => setRulePanel(false)} disabled={savingRule}>{t('common.cancel')}</button>
              <button className="btn-primary flex-1" onClick={saveRule} disabled={savingRule}>
                {savingRule ? t('common.creating') : t('transactions.createRule')}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Type */}
            <div>
              <label className="label">{t('transactions.type')}</label>
              <div className="grid grid-cols-3 gap-2">
                {[['withdrawal','transactions.withdrawal'],['deposit','transactions.deposit'],['transfer','transactions.transfer']].map(([v,k]) => (
                  <button key={v} type="button" onClick={() => set('type', v)}
                    className={`py-2 rounded-xl text-[11px] font-medium border transition-all ${
                      form.type === v ? 'bg-accent/10 border-accent/25 text-accent/90' : 'border-white/[0.07] text-white/30 hover:border-white/[0.14] hover:text-white/55'
                    }`}>{t(k)}</button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">{t('transactions.date')}</label><input type="date" className="input" value={form.date} onChange={e => set('date', e.target.value)}/></div>
              <div><label className="label">{t('transactions.amount')}</label><input type="number" step="0.01" min="0" className="input" placeholder="0.00" value={form.amount} onChange={e => set('amount', e.target.value)}/></div>
            </div>

            <div>
              <label className="label">{t('transactions.description')}</label>
              {(() => {
                const sugg = form.description.trim()
                  ? descCache.filter(d => d.toLowerCase().includes(form.description.toLowerCase()) && d !== form.description).slice(0, 8)
                  : []
                return (
                  <div className="relative">
                    <input
                      className="input"
                      placeholder={t('transactions.descriptionPlaceholder')}
                      value={form.description}
                      onChange={e => { set('description', e.target.value); setActiveSugIdx(-1); setShowSugg(true) }}
                      onFocus={() => setShowSugg(true)}
                      onBlur={() => setTimeout(() => setShowSugg(false), 150)}
                      onKeyDown={e => {
                        if (!showSugg || !sugg.length) return
                        if (e.key === 'ArrowDown') { e.preventDefault(); setActiveSugIdx(i => Math.min(i + 1, sugg.length - 1)) }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveSugIdx(i => Math.max(i - 1, -1)) }
                        else if (e.key === 'Enter' && activeSugIdx >= 0) { e.preventDefault(); set('description', sugg[activeSugIdx]); setShowSugg(false); setActiveSugIdx(-1) }
                        else if (e.key === 'Escape') { setShowSugg(false); setActiveSugIdx(-1) }
                      }}
                    />
                    {showSugg && sugg.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-bg2 border border-white/[0.12] rounded-xl shadow-xl shadow-black/60 overflow-hidden">
                        {sugg.map((d, i) => (
                          <button key={d} type="button"
                            onMouseDown={() => { set('description', d); setShowSugg(false); setActiveSugIdx(-1) }}
                            className={clsx(
                              'w-full text-left px-3 py-2 text-[12px] text-white/60 transition-colors hover:bg-white/[0.07]',
                              activeSugIdx === i && 'bg-white/[0.07] text-white/80'
                            )}>
                            {d}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            {form.type !== 'deposit' && (
              <div>
                <label className="label">{form.type === 'transfer' ? t('transactions.fromAccount') : t('transactions.sourceAccount')}</label>
                <CreatableSelect options={accOptions} value={form.source_id} onChange={v => set('source_id', v)} placeholder={t('transactions.selectAccount')}/>
              </div>
            )}
            {form.type === 'transfer' && (
              <div>
                <label className="label">{t('transactions.toAccount')}</label>
                <CreatableSelect options={accOptions} value={form.destination_id} onChange={v => set('destination_id', v)} placeholder={t('transactions.selectAccount')}/>
              </div>
            )}
            {form.type === 'withdrawal' && (
              <div>
                <label className="label">{t('transactions.payee')}</label>
                <input className="input" placeholder={t('transactions.payeePlaceholder')} value={form.destination_name} onChange={e => set('destination_name', e.target.value)}/>
              </div>
            )}
            {form.type === 'deposit' && (
              <div className="space-y-3">
                <div>
                  <label className="label">{t('transactions.sourcePayer')}</label>
                  <input className="input" placeholder={t('transactions.sourcePayerPlaceholder')} value={form.destination_name} onChange={e => set('destination_name', e.target.value)}/>
                </div>
                <div>
                  <label className="label">{t('transactions.destinationAccount')}</label>
                  <CreatableSelect options={accOptions} value={form.source_id} onChange={v => set('source_id', v)} placeholder={t('transactions.selectAccount')}/>
                </div>
              </div>
            )}

            <div>
              <label className="label">
                {t('transactions.category')} <span className="text-white/20 normal-case tracking-normal">{t('transactions.categoryHint')}</span>
              </label>
              <CreatableSelect options={catOptions} value={form.category_name} onChange={v => set('category_name', v)} onCreateOption={handleCreateCategory} placeholder={t('transactions.selectOrCreate')}/>
            </div>
            <div>
              <label className="label">
                {t('transactions.tags')} <span className="text-white/20 normal-case tracking-normal">{t('transactions.tagsHint')}</span>
              </label>
              <CreatableSelect options={tagOptions} value={form.tags} onChange={v => set('tags', v)} onCreateOption={handleCreateTag} multi placeholder={t('transactions.addTags')}/>
            </div>
            <div>
              <label className="label">{t('transactions.notes')}</label>
              <textarea className="input h-16 resize-none" placeholder={t('transactions.notesPlaceholder')} value={form.notes} onChange={e => set('notes', e.target.value)}/>
            </div>

            <div className="flex gap-3 pt-1">
              <button className="btn-secondary flex-1" onClick={closeModal} disabled={loading}>{t('common.cancel')}</button>
              <button type="button" onClick={openRulePanel} disabled={loading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-medium bg-warn/[0.08] border border-warn/[0.18] text-warn/70 hover:bg-warn/[0.15] hover:text-warn/90 transition-all">
                <Icon name="rules" size={11}/> {t('transactions.rule')}
              </button>
              <button className="btn-primary flex-1" onClick={handleSubmit} disabled={loading}>
                {loading ? t('common.saving') : isEdit ? t('common.update') : t('common.create')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
