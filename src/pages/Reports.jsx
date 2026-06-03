import { useState, useEffect, useCallback } from 'react'
import Topbar from '../components/layout/Topbar'
import Icon from '../components/Icon'
import DashboardCard from '../components/cards/DashboardCard'
import { useCurrencyStore } from '../store/currency'
import { usePeriodStore, useReportsStore } from '../store'
import PeriodNav from '../components/PeriodNav'
import {
  getIncomeInsight, getExpenseInsight, getExpenseByCategory,
  getIncomeByCategory, getExpenseByAccount, getExpenseByBudget,
  getAccounts, getTransactions, getCategoryTransactions,
} from '../api/firefly'
import {
  formatAmount, getCategoryColor, parseInsightTotal, buildDailyNetWorth,
  startOfMonth, endOfMonth, TOOLTIP_STYLE,
} from '../utils'
import {
  AreaChart, Area, BarChart, Bar, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts'
import clsx from 'clsx'
import DrillDownPanel from '../components/DrillDownPanel'
import { logError } from '../utils/logger'

const TT = TOOLTIP_STYLE
const Sk = ({ className }) => <div className={clsx('bg-white/[0.05] rounded-lg animate-pulse', className)}/>

function FilterChips({ items, active, onToggle, colorFn }) {
  if (!items.length) return null
  const allActive = active.size === 0
  return (
    <div className="flex flex-wrap gap-1.5 mb-3">
      {items.map((name, i) => {
        const isActive = allActive || active.has(name)
        const color = colorFn ? colorFn(i) : null
        return (
          <button key={name} onClick={() => onToggle(name)}
            style={color ? { borderColor: color + '55', color: isActive ? color : undefined } : undefined}
            className={clsx('px-2 py-0.5 rounded-full border text-[10px] font-medium transition-all',
              isActive ? 'bg-white/[0.05] border-white/[0.12] text-white/55' : 'border-white/[0.05] text-white/20 opacity-40',
              !color && isActive && 'border-white/[0.12] text-white/55'
            )}>
            {name}
          </button>
        )
      })}
      {active.size > 0 && (
        <button onClick={() => onToggle(null)}
          className="px-2 py-0.5 rounded-full border border-white/[0.06] text-[10px] text-white/25 hover:text-white/50 transition-colors">
          Clear
        </button>
      )}
    </div>
  )
}

const CARD_ICONS = {
  kpi:          'summary',
  networth:     'trending',
  cashflow:     'wallet',
  expenses_cat: 'categories',
  expenses_acc: 'accounts',
  expenses_bud: 'target',
  income_cat:   'categories',
}

// ── Cash Flow tooltip: shows amount + % of income ───────────────
function CashFlowTooltip({ active, payload, label, incomeRef }) {
  if (!active || !payload?.length) return null
  const val = Math.abs(payload[0]?.value || 0)
  const pct = incomeRef > 0 && label !== 'Income' ? Math.round((val / incomeRef) * 100) : null
  return (
    <div style={{ ...TT, padding:'10px 14px', minWidth:160 }}>
      <div style={{ color:'var(--chart-axis-strong)', marginBottom:5, fontSize:10 }}>{label}</div>
      <div style={{ color:'var(--chart-value)', fontFamily:'DM Mono,monospace', fontSize:14, fontWeight:500 }}>
        {formatAmount(val)}
      </div>
      {pct !== null && (
        <div style={{ color:'var(--chart-axis-strong)', fontSize:10, marginTop:4 }}>
          {pct}% of income
        </div>
      )}
    </div>
  )
}

// ── Category bar tooltip: shows per-transaction breakdown ───────
function CatBarTooltip({ active, payload, label, catTxMap, symbol, loadingTxId }) {
  if (!active || !payload?.length) return null
  const d    = payload[0]
  const txs  = catTxMap?.[d.payload?.id] || []
  const isLoading = loadingTxId === d.payload?.id
  return (
    <div style={{ ...TT, padding:'12px 14px', minWidth:200, maxWidth:260, boxShadow:'0 8px 32px rgba(0,0,0,0.5)' }}>
      <div style={{ fontSize:11, color:'var(--chart-axis-strong)', marginBottom:6 }}>{label}</div>
      <div style={{ fontSize:14, fontFamily:'DM Mono,monospace', color:'var(--chart-value)', fontWeight:500, marginBottom:8 }}>
        {formatAmount(d.value)}
      </div>
      {isLoading ? (
        <div style={{ fontSize:10, color:'var(--chart-axis)' }}>Loading transactions…</div>
      ) : txs.length > 0 ? (
        <div style={{ borderTop:'1px solid var(--chart-grid)', paddingTop:8 }}>
          {txs.slice(0,6).map((tx, i) => {
            const t = tx.attributes?.transactions?.[0]
            if (!t) return null
            return (
              <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:8, marginBottom:3 }}>
                <span style={{ fontSize:10, color:'var(--chart-axis-strong)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flex:1 }}>
                  {t.description}
                </span>
                <span style={{ fontSize:10, fontFamily:'DM Mono,monospace', color:'rgba(244,63,94,0.7)', flexShrink:0 }}>
                  {formatAmount(parseFloat(t.amount || 0), t.currency_symbol || symbol)}
                </span>
              </div>
            )
          })}
          {txs.length > 6 && (
            <div style={{ fontSize:10, color:'var(--chart-axis)', marginTop:4 }}>+{txs.length - 6} more</div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default function Reports() {
  const { init: initCurrency, symbol } = useCurrencyStore()
  const { offset, setOffset }          = usePeriodStore()
  const layout                         = useReportsStore()
  const [loading, setLoading]   = useState(true)
  const [income,   setIncome]   = useState(0)
  const [expenses, setExp]      = useState(0)
  const [expByCat, setExpCat]   = useState([])
  const [incByCat, setIncCat]   = useState([])
  const [expByAcc, setExpAcc]   = useState([])
  const [expByBud, setExpBud]   = useState([])
  const [nwData,   setNW]       = useState([])
  const [drillDown,  setDrillDown]  = useState(null)
  const [catTxMap,   setCatTxMap]   = useState({})
  const [loadingTxId,setLoadingTxId]= useState(null)
  const [repCatFilter,    setRepCatFilter]    = useState(new Set())
  const [repAccFilter,    setRepAccFilter]    = useState(new Set())
  const [repBudFilter,    setRepBudFilter]    = useState(new Set())
  const [repIncCatFilter, setRepIncCatFilter] = useState(new Set())

  useEffect(() => { initCurrency() }, [initCurrency])

  const start = startOfMonth(offset)
  const end   = endOfMonth(offset)

  const load = useCallback(async () => {
    setLoading(true)
    setCatTxMap({})
    try {
      const [inc, exp, eCat, iCat, eAcc, eBud, accs, txs] = await Promise.all([
        getIncomeInsight(start, end).catch(() => null),
        getExpenseInsight(start, end).catch(() => null),
        getExpenseByCategory(start, end).catch(() => []),
        getIncomeByCategory(start, end).catch(() => []),
        getExpenseByAccount(start, end).catch(() => []),
        getExpenseByBudget(start, end).catch(() => []),
        getAccounts('asset').catch(() => ({ data: [] })),
        getTransactions({ start, end, limit: 500 }).catch(() => ({ data: [] })),
      ])
      setIncome(parseInsightTotal(inc))
      setExp(parseInsightTotal(exp))
      setExpCat((Array.isArray(eCat) ? eCat : []).filter(c => Math.abs(parseFloat(c.difference_float||0)) > 0))
      setIncCat((Array.isArray(iCat) ? iCat : []).filter(c => parseFloat(c.difference_float||0)  > 0))
      setExpAcc((Array.isArray(eAcc) ? eAcc : []).filter(a => Math.abs(parseFloat(a.difference_float||0)) > 0))
      setExpBud((Array.isArray(eBud) ? eBud : []).filter(b => Math.abs(parseFloat(b.difference_float||0)) > 0))
      setNW(buildDailyNetWorth(accs.data || [], txs.data || [], start, end))
    } catch (e) { logError('Reports.load', e) }
    finally { setLoading(false) }
  }, [start, end])

  useEffect(() => { load() }, [load])

  const fetchCatTx = useCallback(async (catEntry) => {
    if (!catEntry?.id || catTxMap[catEntry.id]) return
    setLoadingTxId(catEntry.id)
    try {
      const res = await getCategoryTransactions(catEntry.id, start, end)
      setCatTxMap(prev => ({ ...prev, [catEntry.id]: res.data || [] }))
    } catch {}
    finally { setLoadingTxId(null) }
  }, [catTxMap, start, end])

  const balance     = income - expenses
  const savingsRate = income > 0 ? Math.round((balance / income) * 100) : 0
  const catTotal    = expByCat.reduce((s,c) => s + Math.abs(parseFloat(c.difference_float||0)), 0)
  const catBarData  = expByCat.slice(0,8).map((c,i) => ({
    id: c.id, name: c.name, value: Math.abs(parseFloat(c.difference_float||0)), color: getCategoryColor(i),
  }))
  const flowData = [
    { name: 'Income',   value: income,   color: 'rgba(16,185,129,0.7)' },
    { name: 'Expenses', value: expenses,  color: 'rgba(244,63,94,0.7)' },
    { name: 'Balance',  value: Math.abs(balance), color: balance >= 0 ? 'rgba(0,212,170,0.7)' : 'rgba(245,158,11,0.7)' },
  ]

  const toggleFilter = (setter) => (name) => setter(prev => {
    if (name === null) return new Set()
    const s = new Set(prev); s.has(name) ? s.delete(name) : s.add(name); return s
  })

  const filtCatBarData = repCatFilter.size > 0 ? catBarData.filter(c => repCatFilter.has(c.name)) : catBarData
  const filtExpAcc     = repAccFilter.size > 0  ? expByAcc.filter(a => repAccFilter.has(a.name))  : expByAcc
  const filtExpBud     = repBudFilter.size > 0  ? expByBud.filter(b => repBudFilter.has(b.name))  : expByBud
  const filtIncCat     = repIncCatFilter.size > 0 ? incByCat.filter(c => repIncCatFilter.has(c.name)) : incByCat

  const visibleCards = layout.cards.filter(c => c.visible)
  const hiddenCards  = layout.cards.filter(c => !c.visible)

  const renderCard = (card) => {
    const props = { key: card.id, id: card.id, title: card.label, icon: CARD_ICONS[card.id] || 'reports', layoutStore: layout }

    switch (card.id) {

      // ── KPI summary ──────────────────────────────────────────
      case 'kpi': return (
        <DashboardCard {...props}>
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[...Array(4)].map((_,i) => <Sk key={i} className="h-14"/>)}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label:'Income',       v: formatAmount(income),   c:'text-ok/80' },
                { label:'Expenses',     v: formatAmount(expenses),  c:'text-danger/70' },
                { label:'Balance',      v:`${balance>=0?'+':'−'}${formatAmount(Math.abs(balance))}`, c: balance>=0?'text-accent':'text-warn' },
                { label:'Savings rate', v:`${savingsRate}%`, c: savingsRate>=20?'text-ok/80':'text-warn' },
              ].map(k => (
                <div key={k.label} className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-3">
                  <div className={clsx('font-mono text-[1.1rem] font-medium tabular-nums leading-none', k.c)}>{k.v}</div>
                  <div className="text-[10px] text-white/25 mt-1.5">{k.label}</div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      )

      // ── Net Worth ────────────────────────────────────────────
      case 'networth': return (
        <DashboardCard {...props}>
          {loading ? <Sk className="h-44"/> : nwData.length < 2 ? (
            <div className="h-44 flex items-center justify-center text-[11px] text-white/20">No chart data for this period</div>
          ) : (
            <ResponsiveContainer width="100%" height={168}>
              <AreaChart data={nwData} margin={{ top:4, right:0, left:0, bottom:0 }}>
                <defs>
                  <linearGradient id="rNwG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="rgb(var(--color-accent))" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="rgb(var(--color-accent))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fontSize:10, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize:10, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false} tickFormatter={v => formatAmount(v/1000)+'k'}/>
                <Tooltip contentStyle={TT} labelStyle={{ color:'var(--chart-axis-strong)' }} itemStyle={{ color:'var(--chart-value)' }} formatter={v => [formatAmount(v), 'Net Worth']}/>
                <Area type="monotone" dataKey="value" stroke="rgb(var(--color-accent))" strokeWidth={1.5} fill="url(#rNwG)" dot={false} strokeOpacity={0.7}/>
              </AreaChart>
            </ResponsiveContainer>
          )}
        </DashboardCard>
      )

      // ── Cash Flow ────────────────────────────────────────────
      case 'cashflow': return (
        <DashboardCard {...props}>
          {loading ? <Sk className="h-36"/> : (
            <ResponsiveContainer width="100%" height={148}>
              <BarChart data={flowData} margin={{ top:4, right:0, left:0, bottom:0 }} barSize={44}>
                <XAxis dataKey="name" tick={{ fontSize:10, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false}/>
                <YAxis hide/>
                <Tooltip content={<CashFlowTooltip incomeRef={income}/>} cursor={{ fill:'var(--chart-cursor)' }}/>
                <Bar dataKey="value" radius={[3,3,0,0]}>
                  {flowData.map((f,i) => <Cell key={i} fill={f.color}/>)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </DashboardCard>
      )

      // ── Expenses by category ─────────────────────────────────
      case 'expenses_cat': return (
        <DashboardCard {...props}>
          {loading ? <Sk className="h-36"/> : catBarData.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-[11px] text-white/20">No data</div>
          ) : (
            <>
              <FilterChips
                items={catBarData.map(c => c.name)}
                active={repCatFilter}
                onToggle={toggleFilter(setRepCatFilter)}
                colorFn={i => catBarData[i]?.color}
              />
              <ResponsiveContainer width="100%" height={148}>
                <BarChart
                  data={filtCatBarData}
                  margin={{ top:4, right:0, left:0, bottom:36 }}
                  barSize={22}
                  onMouseMove={e => {
                    const bar = e?.activePayload?.[0]?.payload
                    if (bar?.id && !catTxMap[bar.id]) fetchCatTx(bar)
                  }}
                >
                  <XAxis dataKey="name" tick={{ fontSize:9, fill:'var(--chart-axis)' }} axisLine={false} tickLine={false} angle={-35} textAnchor="end" interval={0}/>
                  <YAxis hide/>
                  <Tooltip content={<CatBarTooltip catTxMap={catTxMap} symbol={symbol} loadingTxId={loadingTxId}/>} cursor={{ fill:'var(--chart-cursor)' }}/>
                  <Bar dataKey="value" radius={[2,2,0,0]}
                    onClick={bar => setDrillDown({ type:'category', id:bar.id, name:bar.name, color:bar.color })}>
                    {filtCatBarData.map((c,i) => <Cell key={i} fill={c.color} fillOpacity={0.7}/>)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="flex justify-between items-center pt-1 border-t border-white/[0.04] mt-1">
                <span className="text-[10px] text-white/25">Click a bar to drill down</span>
                <span className="font-mono text-[12px] text-white/50 tabular-nums">{formatAmount(catTotal)}</span>
              </div>
            </>
          )}
        </DashboardCard>
      )

      // ── Expenses by account ──────────────────────────────────
      case 'expenses_acc': return (
        <DashboardCard {...props}>
          {!loading && expByAcc.length > 0 && (
            <FilterChips
              items={expByAcc.map(a => a.name)}
              active={repAccFilter}
              onToggle={toggleFilter(setRepAccFilter)}
            />
          )}
          <BarListContent data={filtExpAcc} loading={loading} barColor="rgba(139,92,246,0.55)"/>
        </DashboardCard>
      )

      // ── Expenses by budget ───────────────────────────────────
      case 'expenses_bud': return (
        <DashboardCard {...props}>
          {!loading && expByBud.length > 0 && (
            <FilterChips
              items={expByBud.map(b => b.name)}
              active={repBudFilter}
              onToggle={toggleFilter(setRepBudFilter)}
            />
          )}
          <BarListContent data={filtExpBud} loading={loading} barColor="rgba(245,158,11,0.55)"/>
        </DashboardCard>
      )

      // ── Income by category ───────────────────────────────────
      case 'income_cat': return (
        <DashboardCard {...props}>
          {!loading && incByCat.length > 0 && (
            <FilterChips
              items={incByCat.map(c => c.name)}
              active={repIncCatFilter}
              onToggle={toggleFilter(setRepIncCatFilter)}
            />
          )}
          <BarListContent data={filtIncCat} loading={loading} barColor="rgba(16,185,129,0.55)" income/>
        </DashboardCard>
      )

      default: return null
    }
  }

  return (
    <div>
      <Topbar title="Reports" subtitle="Financial overview" actions={<PeriodNav offset={offset} setOffset={setOffset}/>}/>
      <div className="p-5 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          {visibleCards.map(card => renderCard(card))}
        </div>

        {hiddenCards.length > 0 && (
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-[10px] text-white/20 uppercase tracking-widest">Hidden cards</p>
              <button onClick={layout.resetLayout} className="text-[10px] text-white/20 hover:text-white/40 transition-colors">Reset layout</button>
            </div>
            {hiddenCards.map(card => (
              <div key={card.id}
                className="flex items-center justify-between px-4 py-2 rounded-xl border border-dashed border-white/[0.05] text-white/20 hover:border-white/[0.1] hover:text-white/40 transition-all cursor-pointer"
                onClick={() => layout.toggleCard(card.id)}>
                <span className="text-[11px]">{card.label}</span>
                <span className="text-[10px]">Show</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {drillDown && (
        <DrillDownPanel
          type="category"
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

function BarListContent({ data, loading, barColor }) {
  const max = data.reduce((m, d) => Math.max(m, Math.abs(parseFloat(d.difference_float||0))), 0)
  if (loading) return <Sk className="h-28"/>
  if (data.length === 0) return <div className="text-[11px] text-white/20 text-center py-8">No data for this period</div>
  return (
    <div className="space-y-3">
      {data.slice(0,5).map((d,i) => {
        const val = Math.abs(parseFloat(d.difference_float||0))
        const pct = max > 0 ? (val/max)*100 : 0
        return (
          <div key={i}>
            <div className="flex justify-between text-[11px] mb-1.5">
              <span className="text-white/50 truncate max-w-[180px]">{d.name}</span>
              <span className="font-mono text-white/40 tabular-nums">{formatAmount(val)}</span>
            </div>
            <div className="h-[3px] bg-white/[0.05] rounded-full overflow-hidden">
              <div style={{ width:`${pct}%`, background: barColor, transition:'width 1s ease' }} className="h-full rounded-full"/>
            </div>
          </div>
        )
      })}
    </div>
  )
}
