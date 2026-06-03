import { useState, useEffect, useCallback } from 'react'
import { useUIStore, usePeriodStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import Topbar from '../components/layout/Topbar'
import ConfirmDialog from '../components/ConfirmDialog'
import Icon from '../components/Icon'
import PeriodNav from '../components/PeriodNav'
import DrillDownPanel from '../components/DrillDownPanel'
import { getTags, createTag, updateTag, deleteTag } from '../api/firefly'
import { formatDate, startOfMonth, endOfMonth } from '../utils'
import { logError } from '../utils/logger'
import { TAG_COLOR_PRESETS, DEFAULT_TAG_COLOR, getTagColor, setTagColor, tagStyle } from '../utils/tagColors'
import clsx from 'clsx'

const EMPTY = { tag: '', description: '', latitude: '', longitude: '', zoom_level: '', color: DEFAULT_TAG_COLOR }

export default function Tags() {
  const { addToast }                   = useUIStore()
  const { init: initCurrency }         = useCurrencyStore()
  const [tags,       setTags]          = useState([])
  const [loading,    setLoading]       = useState(true)
  const [search,     setSearch]        = useState('')
  const [showForm,   setShowForm]      = useState(false)
  const [editTag,    setEditTag]       = useState(null)
  const [form,       setForm]          = useState(EMPTY)
  const [saving,     setSaving]        = useState(false)
  const [confirmId,  setConfirmId]     = useState(null)
  const [deleting,   setDeleting]      = useState(false)
  const [drillDown,  setDrillDown]     = useState(null)
  const { offset, setOffset }          = usePeriodStore()

  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)

  useEffect(() => { initCurrency() }, [initCurrency])

  const load = useCallback(async () => {
    setLoading(true)
    try { const res = await getTags(); setTags(res.data || []) }
    catch (e) { logError('Tags.load', e); addToast('Failed to load tags.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const openCreate = () => { setEditTag(null); setForm(EMPTY); setShowForm(true) }
  const openEdit   = (t) => {
    setEditTag(t)
    const name = t.attributes?.tag || ''
    setForm({ tag: name, description: t.attributes?.description || '', latitude: t.attributes?.latitude || '', longitude: t.attributes?.longitude || '', zoom_level: t.attributes?.zoom_level || '', color: getTagColor(name) })
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.tag.trim()) return addToast('Tag name required.', 'error')
    setSaving(true)
    try {
      const payload = { tag: form.tag.trim(), description: form.description || undefined, latitude: form.latitude ? parseFloat(form.latitude) : undefined, longitude: form.longitude ? parseFloat(form.longitude) : undefined, zoom_level: form.zoom_level ? parseInt(form.zoom_level) : undefined }
      if (editTag) { await updateTag(editTag.id, payload); addToast('Updated.', 'success') }
      else         { await createTag(payload);             addToast('Created.', 'success') }
      setTagColor(form.tag.trim(), form.color)
      setShowForm(false); load()
    } catch (e) { logError('Tags.handleSave', e); addToast(e?.response?.data?.message || 'Failed.', 'error') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try { await deleteTag(confirmId); setTags(prev => prev.filter(t => t.id !== confirmId)); addToast('Deleted.', 'success') }
    catch { addToast('Failed.', 'error') }
    finally { setDeleting(false); setConfirmId(null) }
  }

  const filtered = tags.filter(t =>
    (t.attributes?.tag || '').toLowerCase().includes(search.toLowerCase()) ||
    (t.attributes?.description || '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      <Topbar
        title="Tags"
        subtitle={`${tags.length} tags`}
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

        <input className="input w-72 text-[12px]" placeholder="Search tags…" value={search} onChange={e => setSearch(e.target.value)}/>

        {/* Tag cloud — clickable */}
        {!loading && filtered.length > 0 && (
          <div className="card">
            <p className="card-title mb-3">All Tags — click to see transactions</p>
            <div className="flex flex-wrap gap-2">
              {filtered.map(t => {
                const name = t.attributes?.tag || ''
                const s    = tagStyle(name)
                return (
                  <button key={t.id}
                    onClick={() => setDrillDown({ type:'tag', id:t.id, name, color:s.color })}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium border transition-all hover:scale-105 cursor-pointer"
                    style={{ background:s.background, borderColor:s.border.replace('1px solid ',''), color:s.color }}
                  >
                    # {name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Table */}
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.05]">
                {['Tag','Description','Created',''].map(h => (
                  <th key={h} className="text-left text-[10px] font-medium uppercase tracking-[0.1em] text-white/20 px-4 py-3 first:pl-5 last:pr-5 last:text-right">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(5)].map((_,i) => <tr key={i}>{[...Array(4)].map((_,j) => <td key={j} className="px-4 py-3"><div className="h-3.5 bg-white/[0.04] rounded animate-pulse"/></td>)}</tr>)
              ) : filtered.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-12 text-[12px] text-white/20">No tags found.</td></tr>
              ) : (
                filtered.map(t => {
                  const name = t.attributes?.tag || '—'
                  const s    = tagStyle(name)
                  return (
                    <tr key={t.id} className="table-row-hover border-b border-white/[0.03] last:border-0"
                      onClick={() => setDrillDown({ type:'tag', id:t.id, name, color:s.color })}>
                      <td className="px-4 py-3 pl-5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border"
                          style={{ background:s.background, borderColor:s.border.replace('1px solid ',''), color:s.color }}>
                          # {name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-white/30 max-w-[200px] truncate">
                        {t.attributes?.description || <span className="text-white/15">—</span>}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-white/25 font-mono">
                        {t.attributes?.created_at ? formatDate(t.attributes.created_at) : '—'}
                      </td>
                      <td className="px-4 py-3 pr-5 text-right">
                        <div className="flex items-center justify-end gap-0.5" onClick={e => e.stopPropagation()}>
                          <button onClick={() => openEdit(t)} className="w-6 h-6 rounded-lg hover:bg-white/[0.06] text-white/20 hover:text-white/60 flex items-center justify-center transition-all"><Icon name="edit" size={11}/></button>
                          <button onClick={() => setConfirmId(t.id)} className="w-6 h-6 rounded-lg hover:bg-danger/10 text-white/20 hover:text-danger/60 flex items-center justify-center transition-all"><Icon name="trash" size={11}/></button>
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
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowForm(false)}/>
          <div className="relative w-full sm:max-w-md bg-bg2 border border-white/[0.08] rounded-t-2xl sm:rounded-2xl z-10 animate-fade-up">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
              <h2 className="text-[14px] font-medium text-white/70">{editTag ? 'Edit Tag' : 'New Tag'}</h2>
              <button onClick={() => setShowForm(false)} className="text-white/25 hover:text-white/60 transition-colors"><Icon name="chevright" size={16}/></button>
            </div>
            <div className="p-5 space-y-4">
              <div><label className="label">Tag Name</label><input className="input" value={form.tag} onChange={e => setForm({...form, tag:e.target.value})} onKeyDown={e => e.key==='Enter'&&handleSave()} placeholder="e.g. recurring, work…" autoFocus/></div>
              <div>
                <label className="label">Color</label>
                <div className="flex flex-wrap gap-2 mt-1">
                  {TAG_COLOR_PRESETS.map(p => (
                    <button key={p.hex} type="button"
                      onClick={() => setForm({...form, color: p.hex})}
                      title={p.label}
                      className={clsx('w-6 h-6 rounded-full transition-all', form.color === p.hex ? 'ring-2 ring-offset-2 ring-offset-[#0e1420] scale-110' : 'hover:scale-105')}
                      style={{ backgroundColor: p.hex, '--tw-ring-color': p.hex }}
                    />
                  ))}
                </div>
              </div>
              <div><label className="label">Description</label><textarea className="input h-16 resize-none" value={form.description} onChange={e => setForm({...form, description:e.target.value})}/></div>
              <details className="group"><summary className="text-[11px] text-white/25 cursor-pointer hover:text-white/50 transition-colors select-none">📍 Location (optional)</summary>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div><label className="label">Latitude</label><input type="number" step="any" className="input" value={form.latitude} onChange={e => setForm({...form,latitude:e.target.value})} placeholder="48.8566"/></div>
                  <div><label className="label">Longitude</label><input type="number" step="any" className="input" value={form.longitude} onChange={e => setForm({...form,longitude:e.target.value})} placeholder="2.3522"/></div>
                </div>
              </details>
              <div className="flex gap-3">
                <button className="btn-secondary flex-1" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button className="btn-primary flex-1" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : editTag ? 'Update' : 'Create'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmId && <ConfirmDialog title="Delete tag?" message="Transactions using this tag will not be deleted." onConfirm={handleDelete} onCancel={() => setConfirmId(null)} loading={deleting}/>}

      {drillDown && (
        <DrillDownPanel type={drillDown.type} id={drillDown.id} name={drillDown.name} color={drillDown.color}
          start={start} end={end} onClose={() => setDrillDown(null)}/>
      )}
    </div>
  )
}
