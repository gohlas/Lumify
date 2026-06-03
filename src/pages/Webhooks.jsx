import { useState, useEffect, useCallback } from 'react'
import { useUIStore } from '../store'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import { getWebhooks, createWebhook, updateWebhook, deleteWebhook, triggerWebhook, getWebhookMessages } from '../api/firefly'
import { formatDate } from '../utils'
import clsx from 'clsx'

const TRIGGER_OPTIONS  = ['STORE_TRIGGERED','UPDATE_TRIGGERED','DESTROY_TRIGGERED']
const RESPONSE_OPTIONS = ['TRANSACTIONS','ACCOUNTS','NONE']
const DELIVERY_OPTIONS = ['JSON']

const EMPTY = { title: '', trigger: 'STORE_TRIGGERED', response: 'TRANSACTIONS', delivery: 'JSON', url: '', active: true, secret: '' }

export default function Webhooks() {
  const { addToast } = useUIStore()
  const [offset, setOffset] = useState(0)
  const [webhooks,  setWebhooks]  = useState([])
  const [loading,   setLoading]   = useState(true)
  const [showForm,  setShowForm]  = useState(false)
  const [editHook,  setEditHook]  = useState(null)
  const [form,      setForm]      = useState(EMPTY)
  const [saving,    setSaving]    = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const [deleting,  setDeleting]  = useState(false)
  const [triggering,setTriggering]= useState(null)
  const [messages,  setMessages]  = useState({})
  const [expanded,  setExpanded]  = useState(null)
  const [loadingMsg,setLoadingMsg]= useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { const res = await getWebhooks(); setWebhooks(res.data || []) }
    catch { addToast('Failed to load webhooks.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const expandHook = async (id) => {
    if (expanded === id) { setExpanded(null); return }
    setExpanded(id)
    if (!messages[id]) {
      setLoadingMsg(true)
      try {
        const res = await getWebhookMessages(id)
        setMessages(prev => ({ ...prev, [id]: res.data || [] }))
      } catch { /* skip */ }
      finally { setLoadingMsg(false) }
    }
  }

  const openCreate = () => { setEditHook(null); setForm(EMPTY); setShowForm(true) }
  const openEdit   = (w) => {
    setEditHook(w)
    const a = w.attributes || {}
    setForm({ title: a.title || '', trigger: a.trigger || 'STORE_TRIGGERED', response: a.response || 'TRANSACTIONS', delivery: a.delivery || 'JSON', url: a.url || '', active: a.active !== false, secret: a.secret || '' })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.title.trim() || !form.url.trim()) return addToast('Title and URL required.', 'error')
    if (!form.url.startsWith('http')) return addToast('URL must start with http:// or https://', 'error')
    setSaving(true)
    try {
      if (editHook) { await updateWebhook(editHook.id, form); addToast('Webhook updated.', 'success') }
      else          { await createWebhook(form);              addToast('Webhook created.', 'success') }
      setShowForm(false); load()
    } catch (e) { addToast(e?.response?.data?.message || 'Failed to save.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteWebhook(confirmId); setWebhooks(prev => prev.filter(w => w.id !== confirmId)); addToast('Webhook deleted.', 'success') }
    catch { addToast('Failed to delete.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const handleTrigger = async (id) => {
    setTriggering(id)
    try { await triggerWebhook(id); addToast('Webhook triggered successfully.', 'success') }
    catch (e) { addToast(e?.response?.data?.message || 'Failed to trigger webhook.', 'error') }
    finally { setTriggering(null) }
  }

  return (
    <div>
      <Topbar
        title="Webhooks"
        subtitle={`${webhooks.length} webhooks configured`}
        actions={<button onClick={openCreate} className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all"><Icon name="plus" size={13}/></button>}
      />
      <div className="p-6 space-y-4">

        {/* Info banner */}
        <div className="p-3 rounded-xl bg-accent/[0.06] border border-accent/[0.15] text-xs text-accent/70">
          Webhooks send a POST request to your URL whenever a transaction is stored, updated, or deleted. Useful for notifications, syncing, and automation.
        </div>

        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-5 space-y-3">{[...Array(2)].map((_,i) => <div key={i} className="h-14 bg-white/[0.05] rounded-xl animate-pulse"/>)}</div>
          ) : webhooks.length === 0 ? (
            <div className="text-center py-16 text-sm text-gray-500">No webhooks configured yet.</div>
          ) : (
            webhooks.map(w => {
              const a      = w.attributes || {}
              const isOpen = expanded === w.id
              return (
                <div key={w.id} className="border-b border-white/[0.06] last:border-0">
                  <div className="flex items-center gap-3 px-5 py-4 hover:bg-white/[0.03] transition-colors">
                    <div className={clsx('w-2.5 h-2.5 rounded-full flex-shrink-0', a.active ? 'bg-ok' : 'bg-gray-600')}/>
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => expandHook(w.id)}>
                      <div className="text-sm font-semibold">{a.title}</div>
                      <div className="text-xs text-gray-500 mt-0.5 truncate">{a.url}</div>
                      <div className="flex gap-2 mt-1">
                        {[a.trigger, a.response, a.delivery].map(tag => (
                          <span key={tag} className="badge bg-white/[0.05] text-gray-400 text-[10px]">{tag}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <button onClick={() => handleTrigger(w.id)} disabled={triggering === w.id}
                        className="px-2 py-1 rounded-lg bg-accent/10 border border-accent/20 text-accent text-[10px] font-semibold hover:bg-accent/20 transition-all">
                        {triggering === w.id ? '⏳' : '▶ Test'}
                      </button>
                      <button onClick={() => openEdit(w)} className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-gray-500 hover:text-white flex items-center justify-center text-xs">✏</button>
                      <button onClick={() => setConfirmId(w.id)} className="w-7 h-7 rounded-lg hover:bg-danger/10 text-gray-500 hover:text-danger flex items-center justify-center text-xs">🗑</button>
                    </div>
                  </div>

                  {/* Message history */}
                  {isOpen && (
                    <div className="px-5 pb-4 border-t border-white/[0.04] bg-white/[0.02]">
                      <div className="text-[10px] font-semibold text-gray-600 uppercase tracking-widest mt-3 mb-2">Delivery history</div>
                      {loadingMsg ? (
                        <div className="text-xs text-gray-600">Loading…</div>
                      ) : (messages[w.id] || []).length === 0 ? (
                        <div className="text-xs text-gray-600">No messages delivered yet.</div>
                      ) : (
                        <div className="space-y-1">
                          {(messages[w.id] || []).slice(0, 5).map((msg, i) => {
                            const ma = msg.attributes || {}
                            return (
                              <div key={i} className="flex items-center gap-3 text-xs py-1">
                                <span className={clsx('w-2 h-2 rounded-full flex-shrink-0', ma.stateful ? 'bg-ok' : 'bg-danger')}/>
                                <span className="font-mono text-gray-500">{ma.created_at ? formatDate(ma.created_at) : '—'}</span>
                                <span className={clsx('font-mono', ma.response_status_code >= 200 && ma.response_status_code < 300 ? 'text-ok' : 'text-danger')}>
                                  HTTP {ma.response_status_code || '—'}
                                </span>
                                <span className="text-gray-600 truncate">{ma.url}</span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Form */}
      {showForm && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-lg bg-bg2 border border-white/[0.1] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display font-bold text-lg">{editHook ? 'Edit Webhook' : 'New Webhook'}</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-500 hover:text-white text-xl">×</button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">Title</label>
                <input className="input" value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Notify Home Assistant"/>
              </div>
              <div>
                <label className="label">URL (POST endpoint)</label>
                <input className="input" value={form.url} onChange={e => setForm({...form, url: e.target.value})} placeholder="https://yourserver.com/webhook"/>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Trigger</label>
                  <select className="select" value={form.trigger} onChange={e => setForm({...form, trigger: e.target.value})}>
                    {TRIGGER_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Response</label>
                  <select className="select" value={form.response} onChange={e => setForm({...form, response: e.target.value})}>
                    {RESPONSE_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Delivery</label>
                  <select className="select" value={form.delivery} onChange={e => setForm({...form, delivery: e.target.value})}>
                    {DELIVERY_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Secret (optional)</label>
                <input className="input" type="password" value={form.secret} onChange={e => setForm({...form, secret: e.target.value})} placeholder="Signing secret for verification"/>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.active} onChange={e => setForm({...form, active: e.target.checked})} className="w-4 h-4 accent-accent"/>
                <span className="text-sm text-gray-300">Active</span>
              </label>
              <div className="flex gap-3 pt-1">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editHook ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete webhook?" message="This webhook will stop receiving events." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}
    </div>
  )
}
