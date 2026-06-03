import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useUIStore } from '../store'
import Topbar from '../components/layout/Topbar'
import Icon from '../components/Icon'
import ConfirmDialog from '../components/ConfirmDialog'
import CreatableSelect from '../components/CreatableSelect'
import {
  getAccounts, getCategories, getBudgets, getBills, getCurrencies, getTags,
  getTransactions, createTransaction, updateTransaction,
} from '../api/firefly'
import { listImportConfigs, getImportConfig, saveImportConfig, deleteImportConfig } from '../api/importConfig'
import {
  DELIMITERS, delimiterChar, DATE_FORMATS, ROLE_GROUPS, roleLabel,
  parseCSV, buildDraft, draftToPayload, draftValid,
} from '../utils/importer'
import clsx from 'clsx'

// Roles whose CSV values can be mapped onto existing Firefly objects.
const MAPPABLE_ROLES = {
  'opposing-name':   'account',
  'opposing-iban':   'account',
  'opposing-number': 'account',
  'category-name':   'category',
  'budget-name':     'budget',
  'bill-name':       'bill',
  'currency-code':   'currency',
}

export default function Import() {
  const { addToast } = useUIStore()

  const [step, setStep]             = useState(1)
  const [fileName, setFileName]     = useState('')
  const [rawText, setRawText]       = useState('')
  const [delimiter, setDelimiter]   = useState('comma')
  const [hasHeaders, setHasHeaders] = useState(true)
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD')
  const [currency, setCurrency]     = useState('')
  const [applyRules, setApplyRules] = useState(false)

  const [accounts, setAccounts]     = useState([])
  const [accountId, setAccountId]   = useState('')

  // Existing Firefly objects, for mapping CSV values onto.
  const [entities, setEntities]     = useState({ account: [], category: [], budget: [], bill: [], currency: [], tag: [] })
  const [valueMap, setValueMap]     = useState({})

  const [rows, setRows]             = useState([])
  const [mapping, setMapping]       = useState([])
  const [drafts, setDrafts]         = useState([])

  // Duplicate handling: how to treat rows that match an existing Firefly tx.
  const [dupMode, setDupMode]       = useState('ask')   // ask | keep | replace
  const [detecting, setDetecting]   = useState(false)

  // Review-step filters
  const [filterText, setFilterText]     = useState('')
  const [filterType, setFilterType]     = useState('all')   // all | withdrawal | deposit
  const [filterStatus, setFilterStatus] = useState('all')   // all | ready | invalid | included | excluded

  const [savedConfigs, setSavedConfigs] = useState([])
  const [selectedConfig, setSelectedConfig] = useState('')
  const [saveName, setSaveName]     = useState('')
  const [confirmDelete, setConfirmDelete] = useState(null)

  const [dragOver, setDragOver]     = useState(false)
  const [importing, setImporting]   = useState(false)
  const [progress, setProgress]     = useState(null)
  const fileInputRef = useRef(null)

  // ── Load asset accounts + saved templates ─────────────────────
  useEffect(() => {
    getAccounts('asset').then(res => {
      const list = res.data || []
      setAccounts(list)
      if (list.length === 1) setAccountId(list[0].id)
    }).catch(() => addToast('Failed to load accounts.', 'error'))
    refreshConfigs()
  }, [addToast])

  // ── Load existing Firefly objects for value-mapping ───────────
  useEffect(() => {
    const names = (res) => (res?.data || []).map(o => o.attributes?.name).filter(Boolean)
    Promise.all([
      getAccounts('expense').catch(() => null),
      getAccounts('revenue').catch(() => null),
      getCategories().catch(() => null),
      getBudgets().catch(() => null),
      getBills().catch(() => null),
      getCurrencies().catch(() => null),
      getTags().catch(() => null),
    ]).then(([exp, rev, cats, buds, bills, curs, tags]) => {
      const accountNames = [...new Set([...names(exp), ...names(rev)])].sort((a, b) => a.localeCompare(b))
      const toOpts = (arr) => arr.map(n => ({ value: n, label: n }))
      const tagNames = (tags?.data || []).map(t => t.attributes?.tag).filter(Boolean).sort((a, b) => a.localeCompare(b))
      setEntities({
        account:  toOpts(accountNames),
        category: toOpts(names(cats).sort((a, b) => a.localeCompare(b))),
        budget:   toOpts(names(buds).sort((a, b) => a.localeCompare(b))),
        bill:     toOpts(names(bills).sort((a, b) => a.localeCompare(b))),
        currency: (curs?.data || []).map(c => ({ value: c.attributes?.code, label: `${c.attributes?.code} — ${c.attributes?.name}` })),
        tag:      toOpts(tagNames),
      })
    })
  }, [])

  const refreshConfigs = useCallback(() => {
    listImportConfigs().then(setSavedConfigs).catch(() => {})
  }, [])

  // ── Re-parse whenever text or delimiter changes ───────────────
  useEffect(() => {
    if (!rawText) { setRows([]); return }
    const parsed = parseCSV(rawText, delimiterChar(delimiter))
    setRows(parsed)
    const cols = parsed[0]?.length || 0
    setMapping(prev => {
      const next = [...prev]
      next.length = cols
      for (let i = 0; i < cols; i++) if (!next[i]) next[i] = '_ignore'
      return next
    })
  }, [rawText, delimiter])

  const readFile = (file) => {
    if (!file) return
    setFileName(file.name)
    // Auto-detect delimiter from the first line of the file.
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = String(e.target.result || '')
      const firstLine = text.split(/\r?\n/)[0] || ''
      const guess = DELIMITERS
        .map(d => ({ id: d.id, count: firstLine.split(d.char).length }))
        .sort((a, b) => b.count - a.count)[0]
      if (guess && guess.count > 1) setDelimiter(guess.id)
      setRawText(text)
    }
    reader.readAsText(file)
  }

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false)
    readFile(e.dataTransfer.files?.[0])
  }

  // ── Headers + sample row for the mapping step ─────────────────
  const cols = rows[0]?.length || 0
  const headerRow = hasHeaders ? (rows[0] || []) : []
  const dataRows  = hasHeaders ? rows.slice(1) : rows
  const sampleRow = dataRows[0] || []
  const colLabel  = (i) => (hasHeaders ? (headerRow[i] || `Column ${i + 1}`) : `Column ${i + 1}`)

  const setRole = (i, role) => setMapping(prev => { const n = [...prev]; n[i] = role; return n })

  // Distinct CSV values per mappable role, for the "Map values" section.
  const valueMappings = useMemo(() => {
    const byRole = {}
    mapping.forEach((role, i) => {
      if (!MAPPABLE_ROLES[role]) return
      const set = byRole[role] || (byRole[role] = new Set())
      dataRows.forEach(r => {
        const v = (r[i] ?? '').trim()
        if (v) set.add(v)
      })
    })
    return Object.entries(byRole)
      .filter(([, set]) => set.size > 0)
      .map(([role, set]) => ({
        role,
        type: MAPPABLE_ROLES[role],
        values: [...set].sort((a, b) => a.localeCompare(b)),
      }))
  }, [mapping, dataRows])

  const setMappedValue = (role, raw, mapped) =>
    setValueMap(prev => ({ ...prev, [role]: { ...(prev[role] || {}), [raw]: mapped } }))

  // Lets a CreatableSelect accept an arbitrary typed value (Firefly creates
  // accounts/categories/etc. by name) instead of only existing options.
  const freeText = (val) => ({ value: val, label: val })

  // Asset accounts (the "own" side of every transaction), editable per row.
  const assetOptions = accounts.map(a => ({ value: a.attributes?.name, label: a.attributes?.name }))

  // ── Config templates ──────────────────────────────────────────
  const handleLoadConfig = async () => {
    if (!selectedConfig) return
    try {
      const cfg = await getImportConfig(selectedConfig)
      if (cfg.delimiter)  setDelimiter(cfg.delimiter)
      if (cfg.dateFormat) setDateFormat(cfg.dateFormat)
      if (cfg.currency != null) setCurrency(cfg.currency)
      setHasHeaders(cfg.hasHeaders !== 'false')
      setApplyRules(cfg.applyRules === 'true')
      if (cfg.roles) {
        const roles = cfg.roles.split(',')
        setMapping(prev => {
          const len = prev.length || roles.length
          const n = [...roles]; n.length = len
          for (let i = 0; i < len; i++) if (!n[i]) n[i] = '_ignore'
          return n
        })
      }
      setSaveName(selectedConfig)
      addToast(`Loaded template "${selectedConfig}".`, 'success')
    } catch { addToast('Failed to load template.', 'error') }
  }

  const handleSaveConfig = async () => {
    const name = saveName.trim()
    if (!name) return addToast('Enter a template name.', 'error')
    try {
      await saveImportConfig(name, {
        delimiter, dateFormat, currency,
        hasHeaders: String(hasHeaders),
        applyRules: String(applyRules),
        roles: mapping.map(r => r || '_ignore').join(','),
      })
      addToast(`Template "${name}" saved.`, 'success')
      refreshConfigs()
    } catch { addToast('Failed to save template.', 'error') }
  }

  const handleDeleteConfig = async () => {
    try {
      await deleteImportConfig(confirmDelete)
      addToast('Template deleted.', 'success')
      if (selectedConfig === confirmDelete) setSelectedConfig('')
      refreshConfigs()
    } catch { addToast('Failed to delete template.', 'error') }
    finally { setConfirmDelete(null) }
  }

  // ── Run the import ────────────────────────────────────────────
  const account = accounts.find(a => String(a.id) === String(accountId))
  const canMapNext = rawText && accountId
  const hasDate   = mapping.includes('date_transaction')
  const hasAmount = mapping.some(r => ['amount','amount_debit','amount_credit','amount_negated'].includes(r))

  // Signature used to match a draft against an existing Firefly transaction.
  const dupKey = (date, amount, description) =>
    `${date}|${Math.abs(parseFloat(amount) || 0).toFixed(2)}|${(description || '').trim().toLowerCase()}`

  // Fetch existing Firefly transactions over the drafts' date range and build a
  // lookup of dupKey → existing transaction-group id. Capped to ~20 pages.
  const detectDuplicates = async (built) => {
    const dates = built
      .map(b => b.tx.date)
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort()
    if (dates.length === 0) return {}
    const start = dates[0]
    const end   = dates[dates.length - 1]
    const lookup = {}
    let page = 1, totalPages = 1
    do {
      const res = await getTransactions({ start, end, limit: 50, page })
      ;(res.data || []).forEach(group => {
        ;(group.attributes?.transactions || []).forEach(t => {
          const key = dupKey((t.date || '').slice(0, 10), t.amount, t.description)
          if (!(key in lookup)) lookup[key] = group.id
        })
      })
      totalPages = res.meta?.pagination?.total_pages || 1
      page++
    } while (page <= totalPages && page <= 20)
    return lookup
  }

  // ── Build editable drafts and move to the review step ─────────
  const goReview = async () => {
    if (!hasDate)   return addToast('Map a column to "Transaction date".', 'error')
    if (!hasAmount) return addToast('Map a column to an amount role.', 'error')
    const opts = {
      dateFormat,
      currency: currency || account?.attributes?.currency_code || '',
      valueMap,
    }
    const ownName = account?.attributes?.name || ''
    const built = dataRows.map((cells, r) => {
      const { tx, error } = buildDraft(cells, mapping, opts)
      tx.account = ownName
      return {
        tx,
        include: true,
        initialError: error,
        lineNo: r + (hasHeaders ? 2 : 1),
        expanded: false,
        duplicateId: null,
        dupAction: 'new',
      }
    })

    // Detect duplicates against existing Firefly transactions.
    let withDups = built
    if (dupMode !== 'off') {
      setDetecting(true)
      try {
        const lookup = await detectDuplicates(built)
        withDups = built.map(b => {
          const id = lookup[dupKey(b.tx.date, b.tx.amount, b.tx.description)]
          if (!id) return b
          // replace → update existing (kept in import); keep/ask → skip by default.
          const dupAction = dupMode === 'replace' ? 'replace' : 'skip'
          return { ...b, duplicateId: id, dupAction, include: dupAction !== 'skip' }
        })
        const n = withDups.filter(b => b.duplicateId).length
        if (n) addToast(`${n} possible duplicate${n === 1 ? '' : 's'} found.`, n ? 'info' : 'success')
      } catch {
        addToast('Could not check for duplicates — importing without detection.', 'error')
      } finally {
        setDetecting(false)
      }
    }

    setDrafts(withDups)
    setProgress(null)
    setStep(3)
  }

  const updateDraft = (i, patch) =>
    setDrafts(prev => prev.map((d, idx) => idx === i ? { ...d, tx: { ...d.tx, ...patch } } : d))
  const toggleInclude = (i) =>
    setDrafts(prev => prev.map((d, idx) => idx === i ? { ...d, include: !d.include } : d))
  const toggleExpand = (i) =>
    setDrafts(prev => prev.map((d, idx) => idx === i ? { ...d, expanded: !d.expanded } : d))
  // For a duplicate row: skip it, import as new, or replace the existing tx.
  const setDupAction = (i, action) =>
    setDrafts(prev => prev.map((d, idx) => idx === i
      ? { ...d, dupAction: action, include: action === 'skip' ? false : true }
      : d))

  // ── Run the import over reviewed drafts ───────────────────────
  const includedDrafts = drafts.filter(d => d.include)
  const validCount   = includedDrafts.filter(d => draftValid(d.tx)).length
  const invalidCount = includedDrafts.length - validCount
  const excludedCount = drafts.length - includedDrafts.length
  const duplicateCount = drafts.filter(d => d.duplicateId).length

  // ── Review filters + select-all ───────────────────────────────
  const visibleDrafts = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    return drafts
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => {
        if (filterType !== 'all' && d.tx.type !== filterType) return false
        const valid = draftValid(d.tx)
        if (filterStatus === 'ready'    && !valid) return false
        if (filterStatus === 'invalid'  &&  valid) return false
        if (filterStatus === 'included' && !d.include) return false
        if (filterStatus === 'excluded' &&  d.include) return false
        if (filterStatus === 'duplicate' && !d.duplicateId) return false
        if (q) {
          const hay = `${d.tx.description} ${d.tx.opposing} ${d.tx.account} ${d.tx.category_name}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
  }, [drafts, filterText, filterType, filterStatus])

  const allVisibleIncluded = visibleDrafts.length > 0 && visibleDrafts.every(({ d }) => d.include)
  const toggleAllVisible = () => {
    const target = !allVisibleIncluded
    const idxs = new Set(visibleDrafts.map(v => v.i))
    setDrafts(prev => prev.map((d, idx) => idxs.has(idx) ? { ...d, include: target } : d))
  }

  const runImport = async () => {
    const queue = drafts
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.include)
    if (queue.length === 0) return addToast('No transactions selected to import.', 'error')
    setImporting(true)
    const opts = {
      assetAccounts: accounts.map(a => ({ id: a.id, name: a.attributes?.name })),
      applyRules,
    }
    const total = queue.length
    let done = 0, ok = 0, failed = 0
    const errors = []
    setProgress({ done, total, ok, failed, errors })

    let updated = 0
    for (const { d } of queue) {
      if (!draftValid(d.tx)) {
        failed++; errors.push(`Row ${d.lineNo}: ${d.initialError || 'invalid date or amount'}`)
      } else {
        const payload = draftToPayload(d.tx, opts)
        const replace = d.duplicateId && d.dupAction === 'replace'
        try {
          if (replace) {
            // Replacing: don't reject on the duplicate hash of the row being overwritten.
            await updateTransaction(d.duplicateId, { ...payload, error_if_duplicate_hash: false })
            updated++
          } else {
            await createTransaction(payload)
            ok++
          }
        } catch (e) {
          failed++
          errors.push(`Row ${d.lineNo}: ${e?.response?.data?.message || 'API error'}`)
        }
      }
      done++
      if (done % 5 === 0 || done === total) {
        setProgress({ done, total, ok, updated, failed, errors: [...errors] })
      }
    }
    setProgress({ done, total, ok, updated, failed, errors })
    setImporting(false)
    const parts = [`${ok} created`]
    if (updated) parts.push(`${updated} replaced`)
    parts.push(`${failed} failed`)
    addToast(`Import finished — ${parts.join(', ')}.`, failed ? 'error' : 'success')
  }

  // ════════════════════════════════════════════════════════════════
  return (
    <div>
      <Topbar
        title="Import"
        subtitle="Import transactions from a CSV file"
      />
      <div className={clsx('p-6 space-y-4', step === 1 ? 'max-w-4xl' : 'max-w-6xl')}>

        {/* Step indicator */}
        <div className="flex items-center gap-2 text-xs">
          <span className={clsx('px-2.5 py-1 rounded-full border', step === 1 ? 'bg-accent/15 border-accent/30 text-accent' : 'border-white/10 text-gray-500')}>1 · Setup</span>
          <span className="text-gray-600">→</span>
          <span className={clsx('px-2.5 py-1 rounded-full border', step === 2 ? 'bg-accent/15 border-accent/30 text-accent' : 'border-white/10 text-gray-500')}>2 · Map columns</span>
          <span className="text-gray-600">→</span>
          <span className={clsx('px-2.5 py-1 rounded-full border', step === 3 ? 'bg-accent/15 border-accent/30 text-accent' : 'border-white/10 text-gray-500')}>3 · Review</span>
        </div>

        {step === 1 && (
          <>
            <div className="p-3 rounded-xl bg-accent/[0.06] border border-accent/[0.15] text-xs text-accent/70">
              Upload a CSV exported from your bank, choose how it's formatted, then map its
              columns to Firefly III fields. Mapping follows the same column roles as Firefly's
              own data importer. Save your settings as a reusable template.
            </div>

            {/* Drop zone */}
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={clsx(
                'card flex flex-col items-center justify-center text-center py-10 cursor-pointer border-2 border-dashed transition-colors',
                dragOver ? 'border-accent/50 bg-accent/[0.05]' : 'border-white/10 hover:border-white/20'
              )}
            >
              <Icon name="download" size={26} className="text-gray-500 mb-2"/>
              {fileName ? (
                <>
                  <div className="text-sm font-semibold text-white">{fileName}</div>
                  <div className="text-xs text-gray-500 mt-1">{rows.length} rows detected — click to choose another</div>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-gray-300">Drop a CSV file here</div>
                  <div className="text-xs text-gray-500 mt-1">or click to browse</div>
                </>
              )}
              <input ref={fileInputRef} type="file" accept=".csv,text/csv,text/plain" className="hidden"
                onChange={e => readFile(e.target.files?.[0])}/>
            </div>

            {/* Saved templates */}
            <div className="card p-4">
              <label className="label">Load a saved template (optional)</label>
              <div className="flex gap-2">
                <select className="select flex-1" value={selectedConfig} onChange={e => setSelectedConfig(e.target.value)}>
                  <option value="">— none —</option>
                  {savedConfigs.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <button className="btn-secondary" onClick={handleLoadConfig} disabled={!selectedConfig}>Load</button>
                <button className="btn-secondary text-danger" onClick={() => selectedConfig && setConfirmDelete(selectedConfig)} disabled={!selectedConfig}>Delete</button>
              </div>
            </div>

            {/* Import options */}
            <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Import into account</label>
                <select className="select" value={accountId} onChange={e => setAccountId(e.target.value)}>
                  <option value="">— choose asset account —</option>
                  {accounts.map(a => <option key={a.id} value={a.id}>{a.attributes?.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Delimiter</label>
                <select className="select" value={delimiter} onChange={e => setDelimiter(e.target.value)}>
                  {DELIMITERS.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Date format</label>
                <select className="select" value={dateFormat} onChange={e => setDateFormat(e.target.value)}>
                  {DATE_FORMATS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Default currency code (optional)</label>
                <input className="input" value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} placeholder="e.g. EUR, USD, NOK" maxLength={3}/>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={hasHeaders} onChange={e => setHasHeaders(e.target.checked)} className="w-4 h-4 accent-accent"/>
                <span className="text-sm text-gray-300">First row is a header</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={applyRules} onChange={e => setApplyRules(e.target.checked)} className="w-4 h-4 accent-accent"/>
                <span className="text-sm text-gray-300">Apply Firefly rules on import</span>
              </label>
            </div>

            <div className="flex justify-end">
              <button className="btn-primary" disabled={!canMapNext} onClick={() => setStep(2)}>
                Next: map columns →
              </button>
            </div>
            {!canMapNext && (
              <div className="text-xs text-gray-500 text-right">Choose a file and an account to continue.</div>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div className="p-3 rounded-xl bg-accent/[0.06] border border-accent/[0.15] text-xs text-accent/70">
              Assign each column a role. At minimum, map a <b>Transaction date</b>, an <b>Amount</b>,
              and a <b>Description</b>. A negative amount becomes an expense; a positive amount becomes income.
            </div>

            {/* Column mapping */}
            <div>
              <div className="text-[10px] font-semibold text-white/30 uppercase tracking-widest mb-2">Columns</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Array.from({ length: cols }).map((_, i) => {
                  const active = mapping[i] && mapping[i] !== '_ignore'
                  return (
                    <div key={i} className={clsx(
                      'rounded-xl border p-3 transition-colors',
                      active ? 'border-accent/25 bg-accent/[0.04]' : 'border-white/[0.07] bg-white/[0.02]'
                    )}>
                      <div className="flex items-baseline justify-between gap-2 mb-2">
                        <div className="text-sm font-medium text-white/80 truncate">{colLabel(i)}</div>
                        <div className="text-[11px] text-white/30 font-mono truncate max-w-[55%]">{sampleRow[i] || '—'}</div>
                      </div>
                      <select className="select" value={mapping[i] || '_ignore'} onChange={e => setRole(i, e.target.value)}>
                        {ROLE_GROUPS.map(g => (
                          <optgroup key={g.group} label={g.group}>
                            {g.roles.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Value mapping — match CSV values to existing Firefly objects */}
            {valueMappings.length > 0 && (
              <div className="space-y-3">
                <div className="text-[10px] font-semibold text-white/30 uppercase tracking-widest">Map values to existing Firefly objects</div>
                {valueMappings.map(({ role, type, values }) => (
                  <div key={role} className="card p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium text-white/70">{roleLabel(role)}</span>
                      <span className="text-[11px] text-white/30">{values.length} distinct value{values.length === 1 ? '' : 's'}</span>
                    </div>
                    <div className="space-y-2">
                      {values.map(v => (
                        <div key={v} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                          <div className="text-sm text-white/60 font-mono truncate" title={v}>{v}</div>
                          <CreatableSelect
                            options={entities[type] || []}
                            value={valueMap[role]?.[v] || ''}
                            onChange={(val) => setMappedValue(role, v, val)}
                            placeholder="Keep as-is"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Preview */}
            <div className="card p-4 overflow-x-auto">
              <div className="text-[10px] font-semibold text-gray-600 uppercase tracking-widest mb-2">Preview (first 5 rows)</div>
              <table className="text-xs w-full">
                <thead>
                  <tr className="text-gray-500 text-left">
                    {Array.from({ length: cols }).map((_, i) => (
                      <th key={i} className="px-2 py-1 font-medium whitespace-nowrap">{colLabel(i)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataRows.slice(0, 5).map((r, ri) => (
                    <tr key={ri} className="border-t border-white/[0.05]">
                      {Array.from({ length: cols }).map((_, ci) => (
                        <td key={ci} className="px-2 py-1 text-gray-400 whitespace-nowrap font-mono">{r[ci] ?? ''}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Duplicate handling */}
            <div className="card p-4">
              <label className="label">Duplicate handling</label>
              <select className="select" value={dupMode} onChange={e => setDupMode(e.target.value)}>
                <option value="ask">Detect &amp; let me decide per row</option>
                <option value="keep">Keep existing (skip duplicates)</option>
                <option value="replace">Replace existing with imported</option>
                <option value="off">Don't check for duplicates</option>
              </select>
              <div className="text-[11px] text-white/30 mt-1.5">
                Matches existing transactions by date, amount and description over the imported date range.
              </div>
            </div>

            {/* Save template */}
            <div className="card p-4">
              <label className="label">Save these settings as a template</label>
              <div className="flex gap-2">
                <input className="input flex-1" value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="e.g. My Bank — Checking"/>
                <button className="btn-secondary" onClick={handleSaveConfig}>Save template</button>
              </div>
            </div>

            <div className="flex justify-between">
              <button className="btn-secondary" onClick={() => setStep(1)}>← Back</button>
              <button className="btn-primary" onClick={goReview} disabled={detecting}>
                {detecting ? 'Checking for duplicates…' : `Next: review ${dataRows.length} rows →`}
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="p-3 rounded-xl bg-accent/[0.06] border border-accent/[0.15] text-xs text-accent/70">
              Review every transaction before importing. Edit any field inline, expand a row for
              extra details, or untick a row to skip it. Rows highlighted in red can't be imported
              as-is — fix the date or amount, or they'll be skipped.
            </div>

            {/* Summary + filters */}
            <div className="card p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <span className="text-gray-300">{drafts.length} mapped</span>
                <span className="text-ok">{validCount} ready</span>
                <span className={invalidCount ? 'text-danger' : 'text-gray-500'}>{invalidCount} need fixing</span>
                <span className="text-gray-500">{excludedCount} skipped</span>
                {duplicateCount > 0 && <span className="text-warn">{duplicateCount} duplicate{duplicateCount === 1 ? '' : 's'}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
                <label className="flex items-center gap-2 cursor-pointer select-none pr-2">
                  <input type="checkbox" checked={allVisibleIncluded} onChange={toggleAllVisible}
                    className="w-4 h-4 accent-accent"/>
                  <span className="text-xs text-gray-300">Select all{filterText || filterType !== 'all' || filterStatus !== 'all' ? ' (filtered)' : ''}</span>
                </label>
                <input className="input flex-1 min-w-[160px]" placeholder="Search description, account, category…"
                  value={filterText} onChange={e => setFilterText(e.target.value)}/>
                <select className="select w-40" value={filterType} onChange={e => setFilterType(e.target.value)}>
                  <option value="all">All types</option>
                  <option value="withdrawal">Expense</option>
                  <option value="deposit">Income</option>
                </select>
                <select className="select w-44" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                  <option value="all">All rows</option>
                  <option value="ready">Ready</option>
                  <option value="invalid">Needs fixing</option>
                  <option value="included">Selected</option>
                  <option value="excluded">Skipped</option>
                  {duplicateCount > 0 && <option value="duplicate">Duplicates</option>}
                </select>
                <span className="text-xs text-gray-500 ml-auto">{visibleDrafts.length} shown</span>
              </div>
            </div>

            {/* Editable transaction list */}
            <div className="space-y-3">
              {visibleDrafts.length === 0 && (
                <div className="card p-6 text-center text-sm text-gray-500">No transactions match the current filters.</div>
              )}
              {visibleDrafts.map(({ d, i }) => {
                const valid = draftValid(d.tx)
                const bad = d.include && !valid
                const income = d.tx.type === 'deposit'
                return (
                  <div key={i} className={clsx(
                    'rounded-2xl border p-4 transition-colors',
                    !d.include ? 'opacity-50 border-white/[0.06] bg-white/[0.01]'
                      : bad ? 'border-danger/40 bg-danger/[0.04]' : 'border-white/[0.07] bg-white/[0.02]'
                  )}>
                    {/* Header row */}
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <input type="checkbox" checked={d.include} onChange={() => toggleInclude(i)}
                          className="w-4 h-4 accent-accent flex-shrink-0" title="Include in import"/>
                        <span className="text-[11px] text-white/30 font-mono flex-shrink-0">row {d.lineNo}</span>
                        <div className="flex gap-1">
                          {[['withdrawal', 'Expense'], ['deposit', 'Income']].map(([v, lbl]) => (
                            <button key={v} type="button" onClick={() => updateDraft(i, { type: v })}
                              className={clsx(
                                'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all',
                                d.tx.type === v
                                  ? (v === 'deposit' ? 'bg-ok/10 border-ok/30 text-ok' : 'bg-accent/10 border-accent/30 text-accent')
                                  : 'border-white/[0.07] text-white/30 hover:border-white/[0.16] hover:text-white/55'
                              )}>{lbl}</button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {d.duplicateId && (
                          <>
                            <span className="badge text-warn border-warn/30 bg-warn/10" title="Matches an existing Firefly transaction">Duplicate</span>
                            <select className="select !py-1 !text-[11px] w-32" value={d.dupAction}
                              onChange={e => setDupAction(i, e.target.value)}>
                              <option value="skip">Skip</option>
                              <option value="new">Import as new</option>
                              <option value="replace">Replace existing</option>
                            </select>
                          </>
                        )}
                        <button className="text-white/30 hover:text-white/70 text-xs flex items-center gap-1"
                          onClick={() => toggleExpand(i)}>
                          {d.expanded ? 'Less' : 'More'} {d.expanded ? '▴' : '▾'}
                        </button>
                      </div>
                    </div>

                    {/* Core fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-3">
                        <label className="label">Date</label>
                        <input className={clsx('input', bad && 'border-danger/40')} value={d.tx.date}
                          onChange={e => updateDraft(i, { date: e.target.value })} placeholder="YYYY-MM-DD"/>
                      </div>
                      <div className="lg:col-span-2">
                        <label className="label">Amount</label>
                        <input className={clsx('input text-right font-mono', bad && 'border-danger/40')} value={d.tx.amount}
                          onChange={e => updateDraft(i, { amount: e.target.value })} placeholder="0.00"/>
                      </div>
                      <div className="lg:col-span-7">
                        <label className="label">Description</label>
                        <input className="input" value={d.tx.description}
                          onChange={e => updateDraft(i, { description: e.target.value })} placeholder="Description"/>
                      </div>
                      <div className="lg:col-span-6">
                        <label className="label">From account {income ? '' : <span className="text-white/20 normal-case">(this asset account)</span>}</label>
                        {income ? (
                          <CreatableSelect options={entities.account} value={d.tx.opposing}
                            onChange={(val) => updateDraft(i, { opposing: val })} onCreateOption={freeText}
                            placeholder="Revenue account"/>
                        ) : (
                          <CreatableSelect options={assetOptions} value={d.tx.account}
                            onChange={(val) => updateDraft(i, { account: val })} onCreateOption={freeText}
                            placeholder="Asset account"/>
                        )}
                      </div>
                      <div className="lg:col-span-6">
                        <label className="label">To account {income ? <span className="text-white/20 normal-case">(this asset account)</span> : ''}</label>
                        {income ? (
                          <CreatableSelect options={assetOptions} value={d.tx.account}
                            onChange={(val) => updateDraft(i, { account: val })} onCreateOption={freeText}
                            placeholder="Asset account"/>
                        ) : (
                          <CreatableSelect options={entities.account} value={d.tx.opposing}
                            onChange={(val) => updateDraft(i, { opposing: val })} onCreateOption={freeText}
                            placeholder="Expense account"/>
                        )}
                      </div>
                    </div>

                    {bad && (
                      <div className="text-[11px] text-danger/80 mt-2">{d.initialError || 'invalid date or amount'}</div>
                    )}

                    {/* Extra fields */}
                    {d.expanded && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 pt-3 border-t border-white/[0.06]">
                        <div><label className="label">Category</label>
                          <CreatableSelect options={entities.category} value={d.tx.category_name}
                            onChange={(val) => updateDraft(i, { category_name: val })} onCreateOption={freeText} placeholder="Category"/></div>
                        <div><label className="label">Budget</label>
                          <CreatableSelect options={entities.budget} value={d.tx.budget_name}
                            onChange={(val) => updateDraft(i, { budget_name: val })} onCreateOption={freeText} placeholder="Budget"/></div>
                        <div><label className="label">Bill</label>
                          <CreatableSelect options={entities.bill} value={d.tx.bill_name}
                            onChange={(val) => updateDraft(i, { bill_name: val })} onCreateOption={freeText} placeholder="Bill"/></div>
                        <div><label className="label">Currency</label>
                          <CreatableSelect options={entities.currency} value={d.tx.currency_code}
                            onChange={(val) => updateDraft(i, { currency_code: (val || '').toUpperCase() })}
                            onCreateOption={(val) => freeText(val.toUpperCase())} placeholder="Currency"/></div>
                        <div className="sm:col-span-2"><label className="label">Tags</label>
                          <CreatableSelect options={entities.tag} value={d.tx.tags || []} multi
                            onChange={(val) => updateDraft(i, { tags: val })} onCreateOption={freeText}
                            placeholder="Add tags"/></div>
                        <div className="sm:col-span-2 lg:col-span-3"><label className="label">Notes</label>
                          <input className="input" value={d.tx.notes} onChange={e => updateDraft(i, { notes: e.target.value })}/></div>
                        <div><label className="label">External ID</label>
                          <input className="input" value={d.tx.external_id} onChange={e => updateDraft(i, { external_id: e.target.value })}/></div>
                        <div className="sm:col-span-2"><label className="label">External URL</label>
                          <input className="input" value={d.tx.external_url} onChange={e => updateDraft(i, { external_url: e.target.value })}/></div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Progress / results */}
            {progress && (
              <div className="card p-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-300">{progress.done} / {progress.total} processed</span>
                  <span className="text-gray-400"><span className="text-ok">{progress.ok} created</span>{progress.updated ? <> · <span className="text-warn">{progress.updated} replaced</span></> : null} · <span className={progress.failed ? 'text-danger' : 'text-gray-500'}>{progress.failed} failed</span></span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div className="h-full bg-accent transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}/>
                </div>
                {progress.errors.length > 0 && (
                  <div className="max-h-40 overflow-y-auto text-xs text-danger/80 space-y-0.5 font-mono">
                    {progress.errors.slice(0, 50).map((er, i) => <div key={i}>{er}</div>)}
                    {progress.errors.length > 50 && <div className="text-gray-500">…and {progress.errors.length - 50} more</div>}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between">
              <button className="btn-secondary" onClick={() => setStep(2)} disabled={importing}>← Back to mapping</button>
              <button className="btn-primary" onClick={runImport} disabled={importing || includedDrafts.length === 0}>
                {importing ? `Importing… ${progress?.done || 0}/${progress?.total || 0}` : `Import ${includedDrafts.length} selected`}
              </button>
            </div>
          </>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete template?"
          message={`The template "${confirmDelete}" will be removed.`}
          onConfirm={handleDeleteConfig}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  )
}
