import { useState, useEffect, useCallback } from 'react'
import { useUIStore } from '../store'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import { getRuleGroups, getRules, createRule, updateRule, deleteRule, fireRule, fireRuleGroup, getCategories, getBudgets, getTags, getAccounts, createRuleGroup } from '../api/firefly'
import clsx from 'clsx'

const TRIGGER_TYPES = ['store-journal', 'update-journal']

const TRIGGER_OPTIONS = [
  'from_account_starts', 'from_account_ends', 'from_account_is', 'from_account_contains',
  'to_account_starts',   'to_account_ends',   'to_account_is',   'to_account_contains',
  'amount_less', 'amount_more', 'amount_exactly',
  'description_starts', 'description_ends', 'description_is', 'description_contains',
  'category_is', 'budget_is', 'tag_is', 'currency_is',
  'has_attachments', 'has_no_attachments',
]
const ACTION_OPTIONS = [
  'set_category', 'clear_category', 'set_budget', 'clear_budget',
  'add_tag', 'remove_tag', 'clear_tags',
  'set_description', 'append_description', 'prepend_description',
  'set_source_account', 'set_destination_account',
  'convert_deposit', 'convert_withdrawal', 'convert_transfer',
  'delete_transaction',
]

const CATEGORY_TRIGGERS = new Set(['category_is'])
const BUDGET_TRIGGERS   = new Set(['budget_is'])
const TAG_TRIGGERS      = new Set(['tag_is'])
const ACCOUNT_TRIGGERS  = new Set([
  'from_account_is', 'from_account_starts', 'from_account_ends', 'from_account_contains',
  'to_account_is',   'to_account_starts',   'to_account_ends',   'to_account_contains',
])
const NO_VALUE_TRIGGERS = new Set(['has_attachments', 'has_no_attachments'])

const CATEGORY_ACTIONS = new Set(['set_category'])
const BUDGET_ACTIONS   = new Set(['set_budget'])
const TAG_ACTIONS      = new Set(['add_tag', 'remove_tag'])
const ACCOUNT_ACTIONS  = new Set(['set_source_account', 'set_destination_account'])
const NO_VALUE_ACTIONS = new Set(['clear_category', 'clear_budget', 'clear_tags', 'convert_deposit', 'convert_withdrawal', 'convert_transfer', 'delete_transaction'])

function ValueField({ type, value, onChange, refs, isAction = false }) {
  const noVal  = isAction ? NO_VALUE_ACTIONS : NO_VALUE_TRIGGERS
  const catSet = isAction ? CATEGORY_ACTIONS : CATEGORY_TRIGGERS
  const budSet = isAction ? BUDGET_ACTIONS   : BUDGET_TRIGGERS
  const tagSet = isAction ? TAG_ACTIONS      : TAG_TRIGGERS
  const accSet = isAction ? ACCOUNT_ACTIONS  : ACCOUNT_TRIGGERS

  if (noVal.has(type)) return <div className="flex-1 text-[11px] text-white/20 italic flex items-center">no value needed</div>

  const Sel = ({ items, keyFn, labelFn, placeholder }) => (
    <select className="select flex-1" value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {items.map(item => <option key={keyFn(item)} value={labelFn(item)}>{labelFn(item)}</option>)}
    </select>
  )

  if (catSet.has(type)) return <Sel items={refs.categories} keyFn={c => c.id} labelFn={c => c.attributes?.name || ''} placeholder="Select category…"/>
  if (budSet.has(type)) return <Sel items={refs.budgets}    keyFn={b => b.id} labelFn={b => b.attributes?.name || ''} placeholder="Select budget…"/>
  if (tagSet.has(type)) return <Sel items={refs.tags}       keyFn={t => t.id} labelFn={t => t.attributes?.tag  || ''} placeholder="Select tag…"/>
  if (accSet.has(type)) return <Sel items={refs.accounts}   keyFn={a => a.id} labelFn={a => a.attributes?.name || ''} placeholder="Select account…"/>

  return <input className="input flex-1" placeholder="value…" value={value} onChange={e => onChange(e.target.value)}/>
}

const EMPTY_RULE = {
  title: '', description: '', rule_group_id: '', trigger: 'store-journal',
  active: true, strict: true, stop_processing: false, applyToExisting: false,
  triggers: [{ type: 'description_contains', value: '', stop_processing: false, active: true }],
  actions:  [{ type: 'set_category',         value: '', stop_processing: false, active: true, order: 1 }],
}

export default function Rules() {
  const { addToast, removeToast } = useUIStore()
  const [groups,    setGroups]    = useState([])
  const [rules,     setRules]     = useState([])
  const [loading,   setLoading]   = useState(true)
  const [expanded,  setExpanded]  = useState(null)
  const [showForm,  setShowForm]  = useState(false)
  const [editRule,  setEditRule]  = useState(null)
  const [form,      setForm]      = useState(EMPTY_RULE)
  const [saving,    setSaving]    = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const [deleting,  setDeleting]  = useState(false)
  const [firing,      setFiring]      = useState(null)
  const [firingGroup, setFiringGroup] = useState(null)
  const [firingAll,   setFiringAll]   = useState(false)
  const [refs,      setRefs]      = useState({ categories: [], budgets: [], tags: [], accounts: [] })
  const [showGroupForm, setShowGroupForm] = useState(false)
  const [groupForm,     setGroupForm]     = useState({ title: '', description: '' })
  const [savingGroup,   setSavingGroup]   = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [grpRes, ruleRes] = await Promise.all([getRuleGroups(), getRules()])
      setGroups(grpRes.data || [])
      setRules(ruleRes.data  || [])
    } catch { addToast('Failed to load rules.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    Promise.all([
      getCategories().catch(() => ({ data: [] })),
      getBudgets().catch(() => ({ data: [] })),
      getTags().catch(() => ({ data: [] })),
      getAccounts('asset').catch(() => ({ data: [] })),
    ]).then(([cats, buds, tgs, accs]) =>
      setRefs({ categories: cats.data || [], budgets: buds.data || [], tags: tgs.data || [], accounts: accs.data || [] })
    )
  }, [])

  const openCreate = (groupId = '') => {
    setEditRule(null)
    setForm({ ...EMPTY_RULE, rule_group_id: String(groupId || groups[0]?.id || '') })
    setShowForm(true)
  }

  const openEdit = (r) => {
    const a = r.attributes || {}
    setEditRule(r)
    setForm({
      title:           a.title           || '',
      description:     a.description     || '',
      rule_group_id:   String(a.rule_group_id || ''),
      trigger:         a.trigger         || 'store-journal',
      active:          a.active          !== false,
      strict:          a.strict          !== false,
      stop_processing: a.stop_processing || false,
      triggers: a.triggers?.length ? a.triggers.map(t  => ({ ...t,  value: t.value  || '' })) : EMPTY_RULE.triggers,
      actions:  a.actions?.length  ? a.actions.map(ac => ({ ...ac, value: ac.value || '' })) : EMPTY_RULE.actions,
    })
    setShowForm(true)
  }

  const handleDuplicate = async (r) => {
    const a = r.attributes || {}
    try {
      await createRule({
        title:           `${a.title} (copy)`,
        description:     a.description     || '',
        rule_group_id:   a.rule_group_id   || groups[0]?.id || '',
        trigger:         a.trigger         || 'store-journal',
        active:          false,
        strict:          a.strict          !== false,
        stop_processing: a.stop_processing || false,
        triggers:        a.triggers?.length ? a.triggers : EMPTY_RULE.triggers,
        actions:         a.actions?.length  ? a.actions  : EMPTY_RULE.actions,
      })
      addToast('Rule duplicated.', 'success')
      load()
    } catch { addToast('Failed to duplicate rule.', 'error') }
  }

  const handleSave = async () => {
    if (!form.title.trim() || !form.rule_group_id) return addToast('Title and rule group required.', 'error')
    setSaving(true)
    const { applyToExisting, ...ruleData } = form
    try {
      let savedId = null
      if (editRule) {
        await updateRule(editRule.id, ruleData)
        addToast('Rule updated.', 'success')
        savedId = editRule.id
      } else {
        const res = await createRule(ruleData)
        addToast('Rule created.', 'success')
        savedId = res?.data?.id
      }
      setShowForm(false); load()
      if (applyToExisting && savedId) {
        const tid = addToast('Applying rule to existing transactions…', 'loading', 0)
        try { await fireRule(savedId); removeToast(tid); addToast('Rule applied to existing transactions.', 'success') }
        catch { removeToast(tid); addToast('Rule saved but failed to apply to existing transactions.', 'error') }
      }
    } catch (e) { addToast(e?.response?.data?.message || 'Failed to save.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteRule(confirmId); setRules(prev => prev.filter(r => r.id !== confirmId)); addToast('Rule deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const handleFire = async (ruleId) => {
    setFiring(ruleId)
    try { await fireRule(ruleId); addToast('Rule fired successfully.', 'success') }
    catch (e) { addToast(e?.response?.data?.message || 'Failed to fire rule.', 'error') }
    finally { setFiring(null) }
  }

  const handleFireGroup = async (groupId) => {
    setFiringGroup(groupId)
    try { await fireRuleGroup(groupId); addToast('Rule group fired successfully.', 'success') }
    catch (e) { addToast(e?.response?.data?.message || 'Failed to fire rule group.', 'error') }
    finally { setFiringGroup(null) }
  }

  const handleFireAll = async () => {
    if (groups.length === 0) return
    setFiringAll(true)
    const tid = addToast(`Running all ${groups.length} rule group${groups.length > 1 ? 's' : ''}…`, 'loading', 0)
    try {
      for (const g of groups) await fireRuleGroup(g.id)
      removeToast(tid); addToast('All rules fired successfully.', 'success')
    } catch (e) { removeToast(tid); addToast(e?.response?.data?.message || 'Failed to fire all rules.', 'error') }
    finally { setFiringAll(false) }
  }

  const handleSaveGroup = async () => {
    if (!groupForm.title.trim()) return addToast('Group title required.', 'error')
    setSavingGroup(true)
    try {
      await createRuleGroup({ title: groupForm.title, description: groupForm.description })
      addToast('Group created.', 'success')
      setShowGroupForm(false)
      setGroupForm({ title: '', description: '' })
      load()
    } catch { addToast('Failed to create group.', 'error') }
    finally { setSavingGroup(false) }
  }

  const addTrigger  = () => setForm(f => ({ ...f, triggers: [...f.triggers, { type: 'description_contains', value: '', stop_processing: false, active: true }] }))
  const removeTrigger = (i) => setForm(f => ({ ...f, triggers: f.triggers.filter((_,idx) => idx !== i) }))
  const setTrigger  = (i, k, v) => setForm(f => ({ ...f, triggers: f.triggers.map((t, idx) => idx === i ? { ...t, [k]: v } : t) }))

  const addAction   = () => setForm(f => ({ ...f, actions: [...f.actions, { type: 'set_category', value: '', stop_processing: false, active: true, order: f.actions.length + 1 }] }))
  const removeAction = (i) => setForm(f => ({ ...f, actions: f.actions.filter((_,idx) => idx !== i) }))
  const setAction   = (i, k, v) => setForm(f => ({ ...f, actions: f.actions.map((a, idx) => idx === i ? { ...a, [k]: v } : a) }))

  const groupedRules = groups.map(g => ({
    group: g,
    rules: rules.filter(r => String(r.attributes?.rule_group_id) === String(g.id)),
  }))

  return (
    <div>
      <Topbar
        title="Rules"
        subtitle={`${groups.length} groups · ${rules.length} rules`}
        actions={
          <div className="flex items-center gap-1">
            <button
              onClick={handleFireAll} disabled={firingAll || groups.length === 0}
              className="h-7 px-2.5 flex items-center gap-1.5 bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.08] text-white/40 hover:text-white/70 rounded-xl text-[11px] font-semibold transition-all disabled:opacity-40"
              title="Run all rules on existing transactions"
            >
              {firingAll ? <span className="animate-spin inline-block w-3 h-3 border border-white/30 border-t-white/70 rounded-full"/> : '▶'}
              <span className="hidden sm:inline">{firingAll ? 'Running…' : 'Run All'}</span>
            </button>
            <button onClick={() => setShowGroupForm(true)}
              className="w-7 h-7 flex items-center justify-center bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.08] text-white/40 hover:text-white/70 rounded-xl transition-all"
              title="New group">
              <Icon name="categories" size={13}/>
            </button>
            <button onClick={() => openCreate()}
              className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all"
              title="New rule">
              <Icon name="plus" size={13}/>
            </button>
          </div>
        }
      />
      <div className="p-6 space-y-4">
        {loading ? (
          <div className="space-y-3">{[...Array(3)].map((_,i) => <div key={i} className="card h-16 animate-pulse"/>)}</div>
        ) : rules.length === 0 && groups.length === 0 ? (
          <div className="text-center py-16 text-sm text-white/30">No rules yet. Rules automate categorisation and other actions.</div>
        ) : (
          groupedRules.map(({ group, rules: grpRules }) => (
            <div key={group.id} className="card p-0 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 bg-white/[0.02] border-b border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{group.attributes?.title}</span>
                  <span className="text-[10px] text-white/30 bg-white/[0.04] px-2 py-0.5 rounded-md">{grpRules.length} rules</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleFireGroup(group.id)} disabled={firingGroup === group.id}
                    className="text-[11px] text-white/40 hover:text-white/70 font-semibold transition-colors disabled:opacity-40"
                    title="Run this group on existing transactions"
                  >
                    {firingGroup === group.id ? '…' : '▶ Run group'}
                  </button>
                  <button onClick={() => openCreate(group.id)} className="text-xs text-accent hover:underline">+ Add rule</button>
                </div>
              </div>

              {grpRules.length === 0 ? (
                <div className="px-5 py-3 text-xs text-white/20">No rules in this group.</div>
              ) : (
                grpRules.map(r => {
                  const a      = r.attributes || {}
                  const isOpen = expanded === r.id
                  return (
                    <div key={r.id} className={clsx('border-b border-white/[0.04] last:border-0', !a.active && 'opacity-50')}>
                      <div className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.03] transition-colors">
                        <div className={clsx('w-2 h-2 rounded-full flex-shrink-0', a.active ? 'bg-ok' : 'bg-white/20')}/>
                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setExpanded(isOpen ? null : r.id)}>
                          <div className="text-sm font-medium">{a.title}</div>
                          <div className="text-xs text-white/30 mt-0.5">
                            {a.trigger} · {a.triggers?.length || 0} conditions · {a.actions?.length || 0} actions
                          </div>
                        </div>
                        <div className="flex gap-1 flex-shrink-0">
                          <button
                            onClick={() => handleFire(r.id)} disabled={firing === r.id}
                            className="px-2 py-1 rounded-lg bg-accent/10 border border-accent/20 text-accent text-[10px] font-semibold hover:bg-accent/20 transition-all"
                            title="Run rule on existing transactions"
                          >
                            {firing === r.id ? '…' : '▶ Run'}
                          </button>
                          <button
                            onClick={() => handleDuplicate(r)}
                            className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-white/25 hover:text-white/70 flex items-center justify-center text-sm transition-all"
                            title="Duplicate rule"
                          >⧉</button>
                          <button
                            onClick={() => openEdit(r)}
                            className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-white/25 hover:text-white/70 flex items-center justify-center text-sm transition-all"
                          >✏</button>
                          <button
                            onClick={() => setConfirmId(r.id)}
                            className="w-7 h-7 rounded-lg hover:bg-danger/10 text-white/25 hover:text-danger flex items-center justify-center text-sm transition-all"
                          >🗑</button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-5 pb-4 bg-white/[0.02] border-t border-white/[0.04] grid grid-cols-2 gap-4">
                          <div>
                            <div className="text-[10px] font-semibold text-white/20 uppercase tracking-widest mt-3 mb-2">Conditions</div>
                            {(a.triggers || []).map((t, i) => (
                              <div key={i} className="text-xs text-white/40 py-1 border-b border-white/[0.04] last:border-0">
                                <span className="text-accent/70 font-mono">{t.type.replace(/_/g,' ')}</span>
                                {t.value && <span className="text-white/25"> = "{t.value}"</span>}
                              </div>
                            ))}
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold text-white/20 uppercase tracking-widest mt-3 mb-2">Actions</div>
                            {(a.actions || []).map((ac, i) => (
                              <div key={i} className="text-xs text-white/40 py-1 border-b border-white/[0.04] last:border-0">
                                <span className="text-warn/70 font-mono">{ac.type.replace(/_/g,' ')}</span>
                                {ac.value && <span className="text-white/25"> → "{ac.value}"</span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          ))
        )}
      </div>

      {/* Rule Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-2xl bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] flex-shrink-0">
              <h2 className="font-display font-bold text-lg">{editRule ? 'Edit Rule' : 'New Rule'}</h2>
              <button onClick={() => setShowForm(false)} className="text-white/30 hover:text-white text-xl leading-none">×</button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {/* Basics */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Title</label>
                  <input className="input" value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Categorise Amazon"/>
                </div>
                <div>
                  <label className="label">Rule Group</label>
                  <select className="select" value={form.rule_group_id} onChange={e => setForm({...form, rule_group_id: e.target.value})}>
                    <option value="">Select group…</option>
                    {groups.map(g => <option key={g.id} value={g.id}>{g.attributes?.title}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Trigger on</label>
                  <select className="select" value={form.trigger} onChange={e => setForm({...form, trigger: e.target.value})}>
                    {TRIGGER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="flex items-end gap-4 pb-0.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.active} onChange={e => setForm({...form, active: e.target.checked})} className="w-4 h-4 accent-accent"/>
                    <span className="text-sm text-white/60">Active</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.strict} onChange={e => setForm({...form, strict: e.target.checked})} className="w-4 h-4 accent-accent"/>
                    <span className="text-sm text-white/60">Strict</span>
                  </label>
                </div>
              </div>

              {/* Triggers / Conditions */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-white/30 uppercase tracking-widest">Conditions (IF)</span>
                  <button onClick={addTrigger} className="text-xs text-accent hover:underline">+ Add</button>
                </div>
                <div className="space-y-2">
                  {form.triggers.map((t, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <select
                        className="select flex-1"
                        value={t.type}
                        onChange={e => { setTrigger(i, 'type', e.target.value); setTrigger(i, 'value', '') }}
                      >
                        {TRIGGER_OPTIONS.map(o => <option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
                      </select>
                      <ValueField
                        type={t.type}
                        value={t.value || ''}
                        onChange={v => setTrigger(i, 'value', v)}
                        refs={refs}
                      />
                      {form.triggers.length > 1 && (
                        <button onClick={() => removeTrigger(i)} className="w-7 h-7 flex-shrink-0 rounded-lg hover:bg-danger/10 text-white/20 hover:text-danger flex items-center justify-center">×</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-white/30 uppercase tracking-widest">Actions (THEN)</span>
                  <button onClick={addAction} className="text-xs text-accent hover:underline">+ Add</button>
                </div>
                <div className="space-y-2">
                  {form.actions.map((a, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <select
                        className="select flex-1"
                        value={a.type}
                        onChange={e => { setAction(i, 'type', e.target.value); setAction(i, 'value', '') }}
                      >
                        {ACTION_OPTIONS.map(o => <option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}
                      </select>
                      <ValueField
                        type={a.type}
                        value={a.value || ''}
                        onChange={v => setAction(i, 'value', v)}
                        refs={refs}
                        isAction
                      />
                      {form.actions.length > 1 && (
                        <button onClick={() => removeAction(i)} className="w-7 h-7 flex-shrink-0 rounded-lg hover:bg-danger/10 text-white/20 hover:text-danger flex items-center justify-center">×</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1 border-t border-white/[0.06]">
                <label className="flex items-center gap-2.5 cursor-pointer py-2">
                  <input type="checkbox" checked={form.applyToExisting} onChange={e => setForm({...form, applyToExisting: e.target.checked})} className="w-4 h-4 accent-accent"/>
                  <span className="text-sm text-white/60">Apply to existing transactions after saving</span>
                </label>
              </div>
              <div className="flex gap-3">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editRule ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showGroupForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowGroupForm(false)}/>
          <div className="relative w-full sm:max-w-sm bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display font-bold text-lg">New Group</h2>
              <button onClick={() => setShowGroupForm(false)} className="text-white/30 hover:text-white text-xl leading-none">×</button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">Title</label>
                <input className="input" value={groupForm.title}
                  onChange={e => setGroupForm(f => ({...f, title: e.target.value}))}
                  placeholder="e.g. Shopping rules"/>
              </div>
              <div>
                <label className="label">Description <span className="text-white/20 normal-case tracking-normal">(optional)</span></label>
                <input className="input" value={groupForm.description}
                  onChange={e => setGroupForm(f => ({...f, description: e.target.value}))}
                  placeholder="Short description…"/>
              </div>
              <div className="flex gap-3">
                <button className="btn-secondary flex-1" onClick={() => setShowGroupForm(false)} disabled={savingGroup}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSaveGroup} disabled={savingGroup}>
                  {savingGroup ? 'Creating…' : 'Create'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && (
        <ConfirmDialog
          title="Delete rule?"
          message="This rule will be permanently deleted."
          onConfirm={handleDelete}
          onCancel={() => setConfirmId(null)}
          loading={deleting}
        />
      )}
    </div>
  )
}
