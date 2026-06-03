import { useState, useEffect, useCallback } from 'react'
import { useUIStore } from '../store'
import Topbar from '../components/layout/Topbar'
import { getCurrencies, enableCurrency, disableCurrency, setDefaultCurrency } from '../api/firefly'
import clsx from 'clsx'

export default function Currencies() {
  const { addToast } = useUIStore()
  const [currencies, setCurrencies] = useState([])
  const [loading,    setLoading]    = useState(true)
  const [search,     setSearch]     = useState('')
  const [acting,     setActing]     = useState(null)
  const [filter,     setFilter]     = useState('enabled') // all | enabled | disabled

  const load = useCallback(async () => {
    setLoading(true)
    try { const res = await getCurrencies(); setCurrencies(res.data || []) }
    catch { addToast('Failed to load currencies.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const handleEnable = async (code) => {
    setActing(code)
    try { await enableCurrency(code); addToast(`${code} enabled.`, 'success'); load() }
    catch { addToast('Failed to enable currency.', 'error') }
    finally { setActing(null) }
  }

  const handleDisable = async (code) => {
    setActing(code)
    try { await disableCurrency(code); addToast(`${code} disabled.`, 'success'); load() }
    catch { addToast('Cannot disable the default currency.', 'error') }
    finally { setActing(null) }
  }

  const handleSetDefault = async (code) => {
    setActing(code)
    try { await setDefaultCurrency(code); addToast(`${code} set as default currency.`, 'success'); load() }
    catch { addToast('Failed to set default.', 'error') }
    finally { setActing(null) }
  }

  const filtered = currencies.filter(c => {
    const a    = c.attributes || {}
    const term = search.toLowerCase()
    const match = (a.name || '').toLowerCase().includes(term) || (a.code || '').toLowerCase().includes(term)
    if (!match) return false
    if (filter === 'enabled')  return a.enabled
    if (filter === 'disabled') return !a.enabled
    return true
  })

  const enabledCount  = currencies.filter(c => c.attributes?.enabled).length
  const defaultCode   = currencies.find(c => c.attributes?.default)?.attributes?.code

  return (
    <div>
      <Topbar
        title="Currencies"
        subtitle={`${enabledCount} enabled · Default: ${defaultCode || '—'}`}
      />
      <div className="p-6 space-y-4">

        {/* Info */}
        <div className="p-3 rounded-xl bg-accent/[0.06] border border-accent/[0.15] text-xs text-accent">
          Enable the currencies you use. The default currency is used for new accounts and transactions. Disabling a currency with existing transactions is not recommended.
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <input className="input w-56" placeholder="🔍 Search currency…" value={search} onChange={e => setSearch(e.target.value)}/>
          <div className="flex bg-white/[0.05] border border-white/[0.08] rounded-xl p-1 gap-1">
            {['all','enabled','disabled'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={clsx('px-3 py-1 rounded-lg text-xs font-medium capitalize transition-all',
                  filter === f ? 'bg-white/[0.1] text-white' : 'text-gray-500 hover:text-gray-300'
                )}>{f}</button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.07]">
                {['Currency','Code','Symbol','Status',''].map(h => (
                  <th key={h} className="text-left text-[11px] font-medium uppercase tracking-widest text-gray-500 px-4 py-3 first:pl-5 last:pr-5 last:text-right">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_,i) => (
                  <tr key={i}>
                    {[...Array(5)].map((_,j) => <td key={j} className="px-4 py-3"><div className="h-4 bg-white/[0.05] rounded animate-pulse"/></td>)}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-12 text-sm text-gray-500">No currencies found.</td></tr>
              ) : (
                filtered.map(c => {
                  const a       = c.attributes || {}
                  const isActing = acting === a.code
                  return (
                    <tr key={c.id} className="table-row-hover border-b border-white/[0.04] last:border-0">
                      <td className="px-4 py-3 pl-5">
                        <div className="flex items-center gap-2">
                          {a.default && <span className="badge bg-accent/10 text-accent border border-accent/20 text-[10px]">Default</span>}
                          <span className="text-sm font-medium">{a.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-sm text-gray-300">{a.code}</td>
                      <td className="px-4 py-3 font-mono text-sm text-gray-400">{a.symbol}</td>
                      <td className="px-4 py-3">
                        <span className={clsx('badge text-[10px]', a.enabled ? 'bg-ok/10 text-ok' : 'bg-gray-500/10 text-gray-500')}>
                          {a.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {!a.default && a.enabled && (
                            <button onClick={() => handleSetDefault(a.code)} disabled={isActing}
                              className="px-2 py-1 rounded-lg bg-accent/10 border border-accent/20 text-accent text-[10px] font-semibold hover:bg-accent/20 transition-all whitespace-nowrap">
                              Set default
                            </button>
                          )}
                          {a.enabled ? (
                            <button onClick={() => handleDisable(a.code)} disabled={isActing || a.default}
                              className="px-2 py-1 rounded-lg bg-danger/10 border border-danger/20 text-danger text-[10px] font-semibold hover:bg-danger/20 transition-all disabled:opacity-40">
                              {isActing ? '…' : 'Disable'}
                            </button>
                          ) : (
                            <button onClick={() => handleEnable(a.code)} disabled={isActing}
                              className="px-2 py-1 rounded-lg bg-ok/10 border border-ok/20 text-ok text-[10px] font-semibold hover:bg-ok/20 transition-all">
                              {isActing ? '…' : 'Enable'}
                            </button>
                          )}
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
    </div>
  )
}
