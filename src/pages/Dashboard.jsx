import { useState, useEffect, useCallback } from 'react'
import ImmichMemoriesCard from '../components/cards/ImmichMemoriesCard'
import { useNavigate } from 'react-router-dom'
import { useUIStore, usePeriodStore, useLayoutStore } from '../store'
import { useCurrencyStore } from '../store/currency'
import { useThemeStore } from '../store/theme'
import Topbar from '../components/layout/Topbar'
import DashboardCard from '../components/cards/DashboardCard'
import PeriodNav from '../components/PeriodNav'
import DrillDownPanel from '../components/DrillDownPanel'
import Icon from '../components/Icon'
import { tagStyle, getTagColor } from '../utils/tagColors'
import {
  getIncomeInsight, getExpenseInsight,
  getAccounts, getBudgets, getBudgetLimits,
  getTransactions, getExpenseByCategory,
  getBills, getPiggyBanks, getCategoryTransactions,
  getExpenseByTag,
} from '../api/firefly'
import {
  formatAmount, getCategoryColor,
  pct, pctColor, pctBarColor,
  parseInsightTotal, buildDailyAccountLines,
  startOfMonth, endOfMonth,
} from '../utils'
import {
  LineChart, Line, BarChart, Bar, Cell,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Legend,
} from 'recharts'
import clsx from 'clsx'
import dayjs from 'dayjs'
import { logError } from '../utils/logger'

const Sk = ({ className }) => <div className={clsx('bg-white/[0.05] rounded-lg animate-pulse', className)}/>

const ALL_KPIS = [
  { id: 'in_out',      label: 'In + Out' },
  { id: 'income',      label: 'Income' },
  { id: 'expenses',    label: 'Expenses' },
  { id: 'balance',     label: 'Balance' },
  { id: 'savings',     label: 'Savings Rate' },
  { id: 'bills_due',   label: 'Bills Due' },
  { id: 'net_worth',   label: 'Net Worth' },
  { id: 'budget_used', label: 'Budget Used' },
  { id: 'avg_daily',   label: 'Avg Daily' },
]
const DEFAULT_SUMMARY_TILES = ['in_out', 'bills_due', 'balance', 'net_worth']

// ── Account line chart colors ──────────────────────────────────
const ACC_COLORS = ['#00d4aa','#60a5fa','#f59e0b','#f87171','#a78bfa','#4ade80','#fb923c','#f472b6']

// ── Category tooltip with per-transaction breakdown ────────────
function CatBarTooltip({ active, payload, label, catTxMap, symbol, loadingTxId }) {
  if (!active || !payload?.length) return null
  const d    = payload[0]
  const txs  = catTxMap?.[d.payload?.id] || []
  const isLoading = loadingTxId === d.payload?.id

  return (
    <div style={{
      background:'var(--tooltip-bg)', border:'1px solid var(--chart-grid)',
      borderRadius:10, padding:'12px 14px', minWidth:200, maxWidth:260,
      boxShadow:'0 8px 32px rgba(0,0,0,0.5)'
    }}>
      <div style={{ fontSize:11, color:'var(--chart-axis-strong)', marginBottom:6 }}>{label}</div>
      <div style={{ fontSize:14, fontFamily:'DM Mono,monospace', color:'var(--chart-value)', fontWeight:500, marginBottom:8 }}>
        {formatAmount(d.value, symbol)}
      </div>
      {isLoading ? (
        <div style={{ fontSize:10, color:'var(--chart-axis)' }}>Loading transactions…</div>
      ) : txs.length > 0 ? (
        <div style={{ borderTop:'1px solid var(--chart-grid)', paddingTop:8 }}>
          {txs.slice(0,6).map((tx, i) => {
            const t   = tx.attributes?.transactions?.[0]
            if (!t) return null
            const amt = parseFloat(t.amount || 0)
            return (
              <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:8, marginBottom:3 }}>
                <span style={{ fontSize:10, color:'var(--chart-axis-strong)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flex:1 }}>
                  {t.description}
                </span>
                <span style={{ fontSize:10, fontFamily:'DM Mono,monospace', color:'rgba(244,63,94,0.7)', flexShrink:0 }}>
                  {formatAmount(amt, t.currency_symbol || symbol)}
                </span>
              </div>
            )
          })}
          {txs.length > 6 && (
            <div style={{ fontSize:10, color:'var(--chart-axis)', marginTop:4 }}>
              +{txs.length - 6} more transactions
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function TagBarTooltip({ active, payload, label, symbol }) {
  if (!active || !payload?.length) return null
  const d = payload[0]
  return (
    <div style={{
      background:'var(--tooltip-bg)', border:'1px solid var(--chart-grid)',
      borderRadius:10, padding:'12px 14px', minWidth:160,
      boxShadow:'0 8px 32px rgba(0,0,0,0.5)'
    }}>
      <div style={{ fontSize:11, color:'var(--chart-axis-strong)', marginBottom:6 }}>{label}</div>
      <div style={{ fontSize:14, fontFamily:'DM Mono,monospace', color:'var(--chart-value)', fontWeight:500 }}>
        {formatAmount(d.value, symbol)}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const navigate    = useNavigate()
  const { openModal, txVersion }            = useUIStore()
  const { cards, toggleCard, resetLayout } = useLayoutStore()
  const { offset, setOffset }              = usePeriodStore()
  const { init: initCurrency, symbol }     = useCurrencyStore()
  const [loading,    setLoading]   = useState(true)
  const [income,     setIncome]    = useState(0)
  const [expenses,   setExpenses]  = useState(0)
  const [accounts,   setAccounts]  = useState([])
  const [budgets,    setBudgets]   = useState([])
  const [transactions, setTx]      = useState([])
  const [cats,       setCats]      = useState([])
  const [acctChart,  setAcctChart] = useState({ lines: [], data: [] })
  const [bills,      setBills]     = useState([])
  const [piggies,    setPiggies]   = useState([])
  // Category tooltip tx cache
  const [catTxMap,   setCatTxMap]  = useState({})
  const [loadingTxId,setLoadingTxId] = useState(null)
  // Drill-down panel
  const [drillDown,  setDrillDown] = useState(null) // { type, id, name, color }
  // Tag expenses + filters
  const [tagExpenses, setTagExpenses] = useState([])
  const [catFilter,   setCatFilter]   = useState(new Set())
  const [tagFilter,   setTagFilter]   = useState(new Set())
  const [acctFilter,   setAcctFilter]   = useState(new Set())
  const [budgetFilter, setBudgetFilter] = useState(new Set())
  const [billFilter,   setBillFilter]   = useState(new Set())
  const [txFilter,     setTxFilter]     = useState(new Set())
  const [acctChartFilter, setAcctChartFilter] = useState(new Set())
  const [summaryTiles, setSummaryTiles] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lumify-summary-tiles')) || DEFAULT_SUMMARY_TILES }
    catch { return DEFAULT_SUMMARY_TILES }
  })
  const [showKpiPicker, setShowKpiPicker] = useState(false)
  const coloredIcons = useThemeStore(s => s.coloredIcons)

  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)

  useEffect(() => { initCurrency() }, [initCurrency])

  const load = useCallback(async () => {
    setLoading(true)
    setCatTxMap({})
    try {
      const [incRes, expRes, accs, budg, txs, catRes, billsRes, piggyRes, tagRes] = await Promise.all([
        getIncomeInsight(start, end).catch(() => null),
        getExpenseInsight(start, end).catch(() => null),
        getAccounts('asset').catch(() => ({ data: [] })),
        getBudgets(start, end).catch(() => ({ data: [] })),
        getTransactions({ start, end, limit: 500 }).catch(() => ({ data: [] })),
        getExpenseByCategory(start, end).catch(() => []),
        getBills().catch(() => ({ data: [] })),
        getPiggyBanks().catch(() => ({ data: [] })),
        getExpenseByTag(start, end).catch(() => []),
      ])
      setIncome(parseInsightTotal(incRes))
      setExpenses(parseInsightTotal(expRes))
      const acctList = accs.data || []
      setAccounts(acctList)
      const budgetList = budg.data || []
      const enriched = await Promise.all(
        budgetList.map(async b => {
          try { const lim = await getBudgetLimits(b.id, start, end); return { ...b, limits: lim.data || [] } }
          catch { return { ...b, limits: [] } }
        })
      )
      setBudgets(enriched)
      const txList = txs.data || []
      setTx(txList)
      setCats(Array.isArray(catRes) ? catRes : [])
      setTagExpenses(Array.isArray(tagRes) ? tagRes : [])
      setBills(billsRes.data || [])
      setPiggies(piggyRes.data || [])

      // Per-account daily balance chart (capped at today)
      setAcctChart(buildDailyAccountLines(acctList, txList, start, end))
    } catch (e) { logError('Dashboard.load', e) }
    finally { setLoading(false) }
  }, [start, end])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (txVersion > 0) load() }, [txVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pre-fetch category transactions for tooltip
  const fetchCatTx = useCallback(async (catEntry) => {
    if (!catEntry?.id || catTxMap[catEntry.id]) return
    setLoadingTxId(catEntry.id)
    try {
      const res = await getCategoryTransactions(catEntry.id, start, end)
      setCatTxMap(prev => ({ ...prev, [catEntry.id]: res.data || [] }))
    } catch { /* silent */ }
    finally { setLoadingTxId(null) }
  }, [catTxMap, start, end])

  // Derived values
  const balance     = income - expenses
  const savingsRate = income > 0 ? Math.round((balance / income) * 100) : 0
  const netWorthVal = accounts.reduce((s, a) => s + parseFloat(a.attributes?.current_balance || 0), 0)
  const billsDue    = bills.filter(b => !b.attributes?.paid_dates?.length).length
  const totalBudgetLimit = budgets.reduce((s, b) => s + parseFloat(b.limits?.[0]?.attributes?.amount || 0), 0)
  const totalBudgetSpent = budgets.reduce((s, b) => s + Math.abs(parseFloat(b.attributes?.spent?.[0]?.sum || 0)), 0)
  const budgetUsedPct    = totalBudgetLimit > 0 ? Math.round((totalBudgetSpent / totalBudgetLimit) * 100) : 0
  const periodDays       = Math.max(1, dayjs(end).diff(dayjs(start), 'day') + 1)
  const avgDailySpend    = expenses / periodDays

  const catData = cats
    .filter(c => Math.abs(parseFloat(c.difference_float || 0)) > 0)
    .map((c, i) => ({
      id:    c.id,
      name:  c.name,
      value: Math.abs(parseFloat(c.difference_float || 0)),
      color: getCategoryColor(i),
    }))
    .sort((a, b) => b.value - a.value).slice(0, 8)

  const tagData = tagExpenses
    .filter(t => Math.abs(parseFloat(t.difference_float || 0)) > 0)
    .map(t => ({
      id:    t.id,
      name:  t.name,
      value: Math.abs(parseFloat(t.difference_float || 0)),
      color: getTagColor(t.name),
    }))
    .sort((a, b) => b.value - a.value).slice(0, 10)

  const filteredCatData  = catFilter.size === 0 ? catData  : catData.filter(c => catFilter.has(c.id))
  const filteredTagData  = tagFilter.size === 0 ? tagData  : tagData.filter(t => tagFilter.has(t.name))
  const filteredCatTotal = filteredCatData.reduce((s, c) => s + c.value, 0)
  const filteredTagTotal = filteredTagData.reduce((s, t) => s + t.value, 0)
  const filteredAccounts = acctFilter.size === 0 ? accounts : accounts.filter(a => acctFilter.has(a.id))
  const filteredBudgets  = budgetFilter.size === 0 ? budgets : budgets.filter(b => budgetFilter.has(b.id))
  const filteredBills    = billFilter.size === 0 ? bills : bills.filter(b => {
    const isPaid = (b.attributes?.paid_dates?.length || 0) > 0
    return billFilter.has(isPaid ? 'paid' : 'unpaid')
  })
  const filteredTx = txFilter.size === 0 ? transactions : transactions.filter(tx => txFilter.has(tx.attributes?.transactions?.[0]?.type))

  const toggleCatFilter = (id) => setCatFilter(prev => {
    const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next
  })
  const toggleTagFilter = (name) => setTagFilter(prev => {
    const next = new Set(prev); next.has(name) ? next.delete(name) : next.add(name); return next
  })
  const toggleAcctChartFilter = (key) => setAcctChartFilter(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n })
  const toggleSummaryTile = (id) => setSummaryTiles(prev => {
    const next = prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    localStorage.setItem('lumify-summary-tiles', JSON.stringify(next))
    return next
  })
  const toggleAcctFilter   = (id)   => setAcctFilter(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleBudgetFilter = (id)   => setBudgetFilter(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleBillFilter   = (s)    => setBillFilter(prev => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n })
  const toggleTxFilter     = (type) => setTxFilter(prev => { const n = new Set(prev); n.has(type) ? n.delete(type) : n.add(type); return n })

  const hiddenCards  = cards.filter(c => !c.visible)
  const visibleCards = cards.filter(c => c.visible)

  // ── Render card ────────────────────────────────────────────────
  const renderCard = (card, idx) => {
    const props   = { key: card.id, id: card.id, title: card.label, icon: CARD_ICONS[card.id] || 'dashboard' }

    switch (card.id) {

      // ── Summary KPI row ──────────────────────────────────────
      case 'summary': {
        const kpiValues = {
          in_out:      { value: formatAmount(income + expenses, symbol),   sub: `+${formatAmount(income,symbol)} −${formatAmount(expenses,symbol)}`, color: coloredIcons ? '#00d4aa' : undefined },
          income:      { value: formatAmount(income, symbol),              sub: 'this period',                   color: coloredIcons ? '#4ade80' : undefined },
          expenses:    { value: formatAmount(expenses, symbol),            sub: 'this period',                   color: coloredIcons ? '#f87171' : undefined },
          balance:     { value: `${balance >= 0 ? '+' : '−'}${formatAmount(Math.abs(balance), symbol)}`, sub: `${savingsRate}% savings rate`, color: coloredIcons ? (balance >= 0 ? '#00d4aa' : '#f87171') : undefined },
          savings:     { value: `${savingsRate}%`,                         sub: 'of income saved',               color: coloredIcons ? (savingsRate >= 20 ? '#4ade80' : savingsRate >= 10 ? '#f59e0b' : '#f87171') : undefined },
          bills_due:   { value: billsDue === 0 ? 'All paid' : `${billsDue} pending`, sub: 'this period',       color: coloredIcons ? (billsDue > 0 ? '#f87171' : '#4ade80') : undefined },
          net_worth:   { value: formatAmount(netWorthVal, symbol),         sub: 'all accounts',                  color: coloredIcons ? '#60a5fa' : undefined },
          budget_used: { value: totalBudgetLimit > 0 ? `${budgetUsedPct}%` : '—', sub: totalBudgetLimit > 0 ? `${formatAmount(totalBudgetSpent,symbol)} of ${formatAmount(totalBudgetLimit,symbol)}` : 'no budgets set', color: coloredIcons ? (budgetUsedPct >= 90 ? '#f87171' : budgetUsedPct >= 70 ? '#f59e0b' : '#4ade80') : undefined },
          avg_daily:   { value: formatAmount(avgDailySpend, symbol),       sub: 'per day this period',           color: undefined },
        }
        const activeTiles = summaryTiles.length > 0 ? summaryTiles : DEFAULT_SUMMARY_TILES
        const summaryCardColSpan = cards.find(c => c.id === 'summary')?.colSpan || 4
        return (
          <DashboardCard {...props} headerRight={
            <button onClick={(e) => { e.stopPropagation(); setShowKpiPicker(p => !p) }}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-white/25 hover:text-white/60 hover:bg-white/[0.05] transition-all"
              title="Configure tiles">
              <Icon name="options" size={11}/>
            </button>
          }>
            {showKpiPicker && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowKpiPicker(false)}/>
                <div className="absolute top-11 right-4 z-50 bg-bg2 border border-white/[0.1] rounded-xl shadow-xl p-3 w-44">
                  <div className="text-[10px] text-white/30 uppercase tracking-widest mb-2">Show tiles</div>
                  <div className="space-y-1.5">
                    {ALL_KPIS.map(k => (
                      <label key={k.id} className="flex items-center gap-2 cursor-pointer group/kpi">
                        <input type="checkbox" checked={activeTiles.includes(k.id)}
                          onChange={() => toggleSummaryTile(k.id)}
                          className="w-3 h-3 accent-accent flex-shrink-0"/>
                        <span className="text-[11px] text-white/50 group-hover/kpi:text-white/80 transition-colors">{k.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}
            {loading ? (
              <div className="summary-kpi-grid grid gap-3" style={{ '--kpi-cols': Math.min(activeTiles.length, 2), '--kpi-cols-lg': Math.min(activeTiles.length, summaryCardColSpan * 2) }}>
                {activeTiles.map((_,i) => <Sk key={i} className="h-16"/>)}
              </div>
            ) : (
              <div className="summary-kpi-grid grid gap-3" style={{ '--kpi-cols': Math.min(activeTiles.length, 2), '--kpi-cols-lg': Math.min(activeTiles.length, summaryCardColSpan * 2) }}>
                {activeTiles.map(id => {
                  const kpi = ALL_KPIS.find(k => k.id === id)
                  const v   = kpiValues[id]
                  if (!kpi || !v) return null
                  return <KpiCard key={id} label={kpi.label} value={v.value} sub={v.sub} color={v.color}/>
                })}
              </div>
            )}
          </DashboardCard>
        )
      }

      // ── Accounts line chart (replaces net worth sparkline) ───
      case 'accounts_chart': {
        const chartLines = (acctChart.lines || [])
        const visibleLines = acctChartFilter.size === 0 ? chartLines : chartLines.filter(l => acctChartFilter.has(l.key))
        return (
          <DashboardCard {...props}>
            {loading ? <Sk className="h-48 w-full"/> : acctChart.data?.length < 2 ? (
              <div className="h-44 flex items-center justify-center text-[11px] text-white/15 border border-dashed border-white/[0.04] rounded-xl">
                No account history for this period
              </div>
            ) : (
              <>
                {chartLines.length > 1 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {chartLines.map(l => {
                      const isActive = acctChartFilter.has(l.key)
                      const isDimmed = acctChartFilter.size > 0 && !isActive
                      return (
                        <button key={l.key} onClick={() => toggleAcctChartFilter(l.key)}
                          className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                          style={isActive
                            ? { color: l.color, background: l.color+'22', borderColor: l.color+'44' }
                            : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                          }>{l.key}</button>
                      )
                    })}
                    {acctChartFilter.size > 0 && (
                      <button onClick={() => setAcctChartFilter(new Set())}
                        className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                        Clear
                      </button>
                    )}
                  </div>
                )}
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={acctChart.data} margin={{ top:4, right:8, left:0, bottom:0 }}>
                    <XAxis dataKey="date" tick={{ fontSize:10, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false} interval="preserveStartEnd"/>
                    <YAxis tick={{ fontSize:10, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => `${symbol}${Math.abs(v) >= 1000 ? (v/1000).toFixed(0)+'k' : v}`}/>
                    <Tooltip
                      contentStyle={{ background:'var(--tooltip-bg)', border:'1px solid var(--chart-grid)', borderRadius:8, fontSize:11 }}
                      formatter={(v, name) => [formatAmount(v, symbol), name]}
                      labelStyle={{ color:'var(--chart-axis-strong)', marginBottom:4 }}
                    />
                    {visibleLines.length > 1 && (
                      <Legend wrapperStyle={{ fontSize:10, paddingTop:8 }} formatter={v => <span style={{ color:'var(--chart-axis-strong)' }}>{v}</span>}/>
                    )}
                    {visibleLines.map(acc => (
                      <Line key={acc.key} type="monotone" dataKey={acc.key}
                        stroke={acc.color} strokeWidth={1.5} dot={{ r:2, fill:acc.color, strokeWidth:0 }}
                        activeDot={{ r:4, fill:acc.color, strokeWidth:0 }}/>
                    ))}
                  </LineChart>
                </ResponsiveContainer>
                <div className="flex justify-end mt-1">
                  <a href="/accounts" className="text-[11px] text-white/25 hover:text-accent transition-colors">View accounts →</a>
                </div>
              </>
            )}
          </DashboardCard>
        )
      }

      // ── Cash Flow ────────────────────────────────────────────
      case 'cashflow': return (
        <DashboardCard {...props}>
          {loading ? <div className="space-y-3">{[...Array(4)].map((_,i) => <Sk key={i} className="h-5 w-full"/>)}</div> : (
            <>
              <div className="space-y-2.5 mb-5">
                <Row label="Income"   value={`+${formatAmount(income, symbol)}`}    valClass={coloredIcons ? 'text-ok/80' : 'text-white/50'}/>
                <Row label="Expenses" value={`−${formatAmount(expenses, symbol)}`}  valClass={coloredIcons ? 'text-danger/80' : 'text-white/50'}/>
                <div className="h-px bg-white/[0.05]"/>
                <Row label="Balance" value={`${balance>=0?'+':'−'}${formatAmount(Math.abs(balance),symbol)}`}
                  valClass={coloredIcons ? (balance >= 0 ? 'text-accent' : 'text-danger') : 'text-white/60'} bold/>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-white/30 mb-2">
                  <span>Savings rate</span>
                  <span className={coloredIcons ? pctColor(savingsRate) : 'text-white/40'}>{savingsRate}%</span>
                </div>
                <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
                  <div className={clsx('h-full rounded-full bar-fill', pctBarColor(100 - savingsRate))}
                    style={{ width:`${Math.min(100,Math.max(0,savingsRate))}%`, opacity:0.7 }}/>
                </div>
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Accounts list ────────────────────────────────────────
      case 'accounts': return (
        <DashboardCard {...props} headerRight={<a href="/accounts" className="text-[11px] text-white/30 hover:text-accent transition-colors">View all</a>}>
          {loading ? <div className="space-y-1.5">{[...Array(4)].map((_,i) => <Sk key={i} className="h-11 w-full rounded-xl"/>)}</div>
          : accounts.length === 0 ? <p className="text-sm text-white/20 text-center py-6">No accounts found.</p>
          : (
            <>
              <div className="flex flex-wrap gap-1 mb-3">
                {accounts.slice(0,8).map((acc, i) => {
                  const isActive = acctFilter.has(acc.id)
                  const isDimmed = acctFilter.size > 0 && !isActive
                  const color = ACC_COLORS[i % ACC_COLORS.length]
                  return (
                    <button key={acc.id} onClick={() => toggleAcctFilter(acc.id)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color, background: color+'22', borderColor: color+'44' }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{acc.attributes?.name}</button>
                  )
                })}
                {acctFilter.size > 0 && (
                  <button onClick={() => setAcctFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {filteredAccounts.slice(0,6).map((acc) => {
                  const origIdx = accounts.indexOf(acc)
                  const bal = parseFloat(acc.attributes?.current_balance || 0)
                  const sym = acc.attributes?.currency_symbol || symbol || 'kr'
                  return (
                    <button key={acc.id} onClick={() => navigate(`/accounts?id=${acc.id}`)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors text-left group/acc">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: ACC_COLORS[origIdx >= 0 ? origIdx % ACC_COLORS.length : 0] }}/>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] text-white/70 truncate">{acc.attributes?.name}</div>
                        <div className="text-[10px] text-white/25 capitalize">{acc.attributes?.account_role?.replace(/_/g,' ') || acc.attributes?.type}</div>
                      </div>
                      <div className={clsx('font-mono text-[12px] tabular-nums', bal < 0 ? 'text-danger/60' : 'text-white/50')}>
                        {bal < 0 ? '−' : ''}{formatAmount(Math.abs(bal), sym)}
                      </div>
                      <Icon name="chevright" size={11} className="text-white/15 group-hover/acc:text-white/40 transition-colors flex-shrink-0"/>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Budgets ──────────────────────────────────────────────
      case 'budgets': return (
        <DashboardCard {...props} headerRight={<a href="/budgets" className="text-[11px] text-white/30 hover:text-accent transition-colors">View all</a>}>
          {loading ? <div className="space-y-4">{[...Array(4)].map((_,i) => <Sk key={i} className="h-9 w-full"/>)}</div>
          : budgets.length === 0 ? <p className="text-sm text-white/20 text-center py-6">No budgets for this period.</p>
          : (
            <>
              <div className="flex flex-wrap gap-1 mb-3">
                {budgets.slice(0,8).map((b, i) => {
                  const colors = ['#f59e0b','#60a5fa','#4ade80','#f87171','#a78bfa','#fb923c','#34d399','#f472b6']
                  const color = colors[i % colors.length]
                  const isActive = budgetFilter.has(b.id)
                  const isDimmed = budgetFilter.size > 0 && !isActive
                  return (
                    <button key={b.id} onClick={() => toggleBudgetFilter(b.id)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color, background: color+'22', borderColor: color+'44' }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{b.attributes?.name}</button>
                  )
                })}
                {budgetFilter.size > 0 && (
                  <button onClick={() => setBudgetFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <div className="space-y-4">
                {filteredBudgets.slice(0,6).map(b => {
                  const limit    = b.limits?.[0]
                  const limitAmt = parseFloat(limit?.attributes?.amount || 0)
                  const spent    = Math.abs(parseFloat(b.attributes?.spent?.[0]?.sum || 0))
                  const p        = pct(spent, limitAmt)
                  return (
                    <div key={b.id}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[12px] text-white/60 truncate max-w-[150px]">{b.attributes?.name}</span>
                        <div className="flex items-center gap-2">
                          {limitAmt > 0 && <span className="text-[10px] text-white/25 font-mono tabular-nums">{formatAmount(spent,symbol)} / {formatAmount(limitAmt,symbol)}</span>}
                          {limitAmt > 0 && <span className={clsx('text-[11px] font-medium tabular-nums', coloredIcons ? pctColor(p) : 'text-white/40')}>{p}%</span>}
                        </div>
                      </div>
                      <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
                        <div className={clsx('h-full rounded-full bar-fill', pctBarColor(p))}
                          style={{ width: limitAmt > 0 ? `${Math.min(p,100)}%` : '0%', opacity:0.7 }}/>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Bills ────────────────────────────────────────────────
      case 'bills': return (
        <DashboardCard {...props} headerRight={<a href="/bills" className="text-[11px] text-white/30 hover:text-accent transition-colors">View all</a>}>
          {loading ? <div className="space-y-1.5">{[...Array(3)].map((_,i) => <Sk key={i} className="h-10 w-full rounded-xl"/>)}</div>
          : bills.length === 0 ? <p className="text-sm text-white/20 text-center py-6">No bills.</p>
          : (
            <>
              <div className="flex gap-1 mb-3">
                {[['paid','Paid','#4ade80'],['unpaid','Unpaid','#f87171']].map(([key, label, color]) => {
                  const isActive = billFilter.has(key)
                  const isDimmed = billFilter.size > 0 && !isActive
                  return (
                    <button key={key} onClick={() => toggleBillFilter(key)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color, background: color+'22', borderColor: color+'44' }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{label}</button>
                  )
                })}
                {billFilter.size > 0 && (
                  <button onClick={() => setBillFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {filteredBills.slice(0,5).map(b => {
                  const a = b.attributes || {}
                  const isPaid = a.paid_dates?.length > 0
                  const next   = a.next_expected_match
                  const isOver = next && dayjs(next).isBefore(dayjs())
                  return (
                    <div key={b.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors">
                      <div className={clsx('w-1.5 h-1.5 rounded-full flex-shrink-0', isPaid ? 'bg-ok/60' : isOver ? 'bg-danger/70' : 'bg-warn/60')}/>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] text-white/65 truncate">{a.name}</div>
                        <div className="text-[10px] text-white/25">{a.repeat_freq} · {next ? dayjs(next).format('MMM D') : '—'}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-[12px] text-white/50 tabular-nums">{formatAmount(a.amount_min, a.currency_symbol || symbol)}</div>
                        <div className={clsx('text-[10px]', isPaid ? (coloredIcons ? 'text-ok/60' : 'text-white/35') : 'text-white/25')}>{isPaid ? 'Paid' : 'Unpaid'}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Piggy banks ──────────────────────────────────────────
      case 'piggybanks': return (
        <DashboardCard {...props} headerRight={<a href="/piggy-banks" className="text-[11px] text-white/30 hover:text-accent transition-colors">View all</a>}>
          {loading ? <div className="space-y-3">{[...Array(3)].map((_,i) => <Sk key={i} className="h-8 w-full"/>)}</div>
          : piggies.length === 0 ? <p className="text-sm text-white/20 text-center py-6">No savings goals.</p>
          : (
            <div className="space-y-4">
              {piggies.slice(0,4).map(p => {
                const a      = p.attributes || {}
                const cur    = parseFloat(a.current_amount_for_diff || 0)
                const tgt    = parseFloat(a.target_amount || 0)
                const pctVal = tgt > 0 ? Math.min((cur/tgt)*100, 100) : 0
                return (
                  <div key={p.id}>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-[12px] text-white/60 truncate max-w-[150px]">{a.name}</span>
                      <span className="text-[10px] font-mono text-white/25 tabular-nums">{formatAmount(cur,symbol)} / {formatAmount(tgt,symbol)}</span>
                    </div>
                    <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
                      <div className="h-full rounded-full bar-fill bg-accent/60" style={{ width:`${pctVal}%` }}/>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </DashboardCard>
      )

      // ── Expenses by category — bar chart with tx tooltip ────
      case 'expenses': return (
        <DashboardCard {...props}>
          {loading ? <Sk className="h-52 w-full"/> : catData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-[11px] text-white/15">No expense data for this period</div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 mb-3">
                {catData.map(c => {
                  const isActive = catFilter.has(c.id)
                  const isDimmed = catFilter.size > 0 && !isActive
                  return (
                    <button key={c.id} onClick={() => toggleCatFilter(c.id)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color: c.color, background: c.color+'22', borderColor: c.color+'44' }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{c.name}</button>
                  )
                })}
                {catFilter.size > 0 && (
                  <button onClick={() => setCatFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={filteredCatData}
                  margin={{ top:4, right:4, left:0, bottom:48 }}
                  barSize={32}
                  onMouseMove={e => {
                    const bar = e?.activePayload?.[0]?.payload
                    if (bar?.id && !catTxMap[bar.id]) fetchCatTx(bar)
                  }}
                >
                  <XAxis dataKey="name"
                    tick={{ fontSize:10, fill:'var(--chart-axis)', fontFamily:'DM Sans' }}
                    axisLine={false} tickLine={false} angle={-35} textAnchor="end" interval={0}
                  />
                  <YAxis hide domain={[0,'auto']}/>
                  <Tooltip
                    content={<CatBarTooltip catTxMap={catTxMap} symbol={symbol} loadingTxId={loadingTxId}/>}
                    cursor={{ fill:'var(--chart-cursor)' }}
                  />
                  <Bar dataKey="value" radius={[3,3,0,0]}
                    onClick={bar => setDrillDown({ type:'category', id:bar.id, name:bar.name, color:bar.color })}>
                    {filteredCatData.map((c,i) => <Cell key={i} fill={c.color} fillOpacity={0.7}/>)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="flex justify-between items-center pt-1 border-t border-white/[0.04] mt-1">
                <span className="text-[10px] text-white/25">Total · click a bar to see transactions</span>
                <span className="font-mono text-[12px] text-white/50 tabular-nums">{formatAmount(filteredCatTotal, symbol)}</span>
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Recent transactions ──────────────────────────────────
      case 'recenttx': return (
        <DashboardCard {...props} headerRight={<a href="/transactions" className="text-[11px] text-white/30 hover:text-accent transition-colors">View all</a>}>
          {loading ? <div className="space-y-1.5">{[...Array(5)].map((_,i) => <Sk key={i} className="h-10 w-full rounded-xl"/>)}</div>
          : transactions.length === 0 ? <p className="text-sm text-white/20 text-center py-6">No transactions.</p>
          : (
            <>
              <div className="flex gap-1 mb-3">
                {[['withdrawal','Expense','#f87171'],['deposit','Income','#4ade80'],['transfer','Transfer','#60a5fa']].map(([type, label, color]) => {
                  const isActive = txFilter.has(type)
                  const isDimmed = txFilter.size > 0 && !isActive
                  return (
                    <button key={type} onClick={() => toggleTxFilter(type)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color, background: color+'22', borderColor: color+'44' }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{label}</button>
                  )
                })}
                {txFilter.size > 0 && (
                  <button onClick={() => setTxFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {filteredTx.slice(0,6).map(tx => {
                  const t = tx.attributes?.transactions?.[0]
                  if (!t) return null
                  const isCredit = t.type === 'deposit'
                  const isDebit  = t.type === 'withdrawal'
                  const amt = parseFloat(t.amount || 0)
                  const sym = t.currency_symbol || symbol || 'kr'
                  return (
                    <button key={tx.id} onClick={() => openModal('transaction', tx)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors text-left">
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] text-white/65 truncate">{t.description}</div>
                        <div className="text-[10px] text-white/25 flex flex-wrap gap-1.5">
                          <span>{dayjs(t.date).format('MMM D')}</span>
                          {t.source_name && (
                            <><span>·</span><span className="truncate max-w-[100px]">{t.source_name}</span></>
                          )}
                          {t.tags?.length > 0 && (
                            <>{t.tags.slice(0,2).map(tag => {
                              const s = tagStyle(tag)
                              return <span key={tag} className="px-1 rounded text-[9px] border" style={{ color:s.color, background:s.background, borderColor:s.border.replace('1px solid ','') }}>{tag}</span>
                            })}</>
                          )}
                        </div>
                      </div>
                      {t.category_name && <span className="text-[10px] text-white/20 truncate max-w-[70px]">{t.category_name}</span>}
                      <div className={clsx('font-mono text-[12px] font-medium flex-shrink-0 tabular-nums',
                        coloredIcons
                          ? (isCredit ? 'text-ok/70' : isDebit ? 'text-danger/60' : 'text-white/40')
                          : 'text-white/50'
                      )}>
                        {isCredit?'+':isDebit?'−':'↔'}{formatAmount(amt, sym)}
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Expenses by tag — bar chart ──────────────────────────
      case 'tags': return (
        <DashboardCard {...props}>
          {loading ? <Sk className="h-52 w-full"/> : tagData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-[11px] text-white/15">No tagged expenses for this period</div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 mb-3">
                {tagData.map(t => {
                  const s = tagStyle(t.name)
                  const isActive = tagFilter.has(t.name)
                  const isDimmed = tagFilter.size > 0 && !isActive
                  return (
                    <button key={t.name} onClick={() => toggleTagFilter(t.name)}
                      className={clsx('px-2 py-0.5 rounded-full text-[10px] transition-all border', isDimmed && 'opacity-25')}
                      style={isActive
                        ? { color: s.color, background: s.background, borderColor: s.border.replace('1px solid ','') }
                        : { color:'rgba(255,255,255,0.45)', borderColor:'rgba(255,255,255,0.08)' }
                      }>{t.name}</button>
                  )
                })}
                {tagFilter.size > 0 && (
                  <button onClick={() => setTagFilter(new Set())}
                    className="px-2 py-0.5 rounded-full text-[10px] text-white/30 hover:text-white/60 border border-white/[0.06] transition-all">
                    Clear
                  </button>
                )}
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={filteredTagData}
                  margin={{ top:4, right:4, left:0, bottom:48 }}
                  barSize={32}
                >
                  <XAxis dataKey="name"
                    tick={{ fontSize:10, fill:'var(--chart-axis)', fontFamily:'DM Sans' }}
                    axisLine={false} tickLine={false} angle={-35} textAnchor="end" interval={0}
                  />
                  <YAxis hide domain={[0,'auto']}/>
                  <Tooltip
                    content={<TagBarTooltip symbol={symbol}/>}
                    cursor={{ fill:'var(--chart-cursor)' }}
                  />
                  <Bar dataKey="value" radius={[3,3,0,0]}
                    onClick={bar => setDrillDown({ type:'tag', id:bar.id, name:bar.name, color:bar.color })}>
                    {filteredTagData.map((t,i) => <Cell key={i} fill={t.color} fillOpacity={0.7}/>)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="flex justify-between items-center pt-1 border-t border-white/[0.04] mt-1">
                <span className="text-[10px] text-white/25">Total · click a bar to see transactions</span>
                <span className="font-mono text-[12px] text-white/50 tabular-nums">{formatAmount(filteredTagTotal, symbol)}</span>
              </div>
            </>
          )}
        </DashboardCard>
      )

      case 'immich_memories': return <ImmichMemoriesCard key={card.id}/>

      default: return null
    }
  }

  return (
    <div>
      <Topbar
        title="Dashboard"
        subtitle={`Good ${greeting()}, Admin`}
        actions={
          <div className="flex items-center gap-2">
            <PeriodNav offset={offset} setOffset={setOffset}/>
            <button onClick={() => openModal('transaction')}
              className="w-7 h-7 flex items-center justify-center bg-accent/10 hover:bg-accent/20 border border-accent/20 text-accent rounded-xl transition-all">
              <Icon name="plus" size={13}/>
            </button>
            <button onClick={load} title="Refresh"
              className="w-8 h-8 flex items-center justify-center text-white/25 hover:text-white/60 hover:bg-white/[0.05] rounded-xl transition-all">
              <Icon name="refresh" size={14}/>
            </button>
          </div>
        }
      />

      <div className="p-5 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          {visibleCards.map((card, idx) => renderCard(card, idx))}
        </div>

        {hiddenCards.length > 0 && (
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-[10px] text-white/20 uppercase tracking-widest">Hidden cards</p>
              <button onClick={resetLayout} className="text-[10px] text-white/20 hover:text-white/40 transition-colors">Reset layout</button>
            </div>
            {hiddenCards.map(card => (
              <div key={card.id}
                className="flex items-center justify-between px-4 py-2 rounded-xl border border-dashed border-white/[0.05] text-white/20 hover:border-white/[0.1] hover:text-white/40 transition-all cursor-pointer"
                onClick={() => toggleCard(card.id)}>
                <span className="text-[11px]">{card.label}</span>
                <span className="text-[10px]">Show</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Drill-down panel */}
      {drillDown && (
        <DrillDownPanel
          type={drillDown.type}
          id={drillDown.id}
          name={drillDown.name}
          color={drillDown.color}
          start={start}
          end={end}
          onClose={() => setDrillDown(null)}
        />
      )}
    </div>
  )
}

// ── Card icons map ─────────────────────────────────────────────
const CARD_ICONS = {
  summary:        'summary',
  accounts_chart: 'chart',
  cashflow:       'wallet',
  accounts:       'accounts',
  budgets:        'target',
  bills:          'bills',
  piggybanks:     'piggybanks',
  expenses:        'categories',
  tags:            'tags',
  recenttx:        'transactions',
  immich_memories: 'photo',
}

// ── Sub-components ─────────────────────────────────────────────
function KpiCard({ label, value, sub, color }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 sm:px-4 py-3 min-w-0 overflow-hidden">
      <div className="text-[10px] text-white/25 uppercase tracking-widest mb-1 truncate">{label}</div>
      <div className={clsx('font-mono text-[0.85rem] sm:text-[1.05rem] font-medium tabular-nums leading-none truncate', !color && 'text-white/55')}
        style={color ? { color } : undefined}>{value}</div>
      {sub && <div className="text-[10px] text-white/20 mt-1 truncate">{sub}</div>}
    </div>
  )
}

function Row({ label, value, valClass = 'text-white/50', bold }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-[12px] text-white/35">{label}</span>
      <span className={clsx('font-mono text-[13px] tabular-nums', bold && 'font-medium', valClass)}>{value}</span>
    </div>
  )
}

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
}
