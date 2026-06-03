import dayjs from 'dayjs'

// ── Date helpers ────────────────────────────────────────────────
export const today            = ()    => dayjs().format('YYYY-MM-DD')
export const startOfMonth     = (offset = 0) => dayjs().subtract(offset,'month').startOf('month').format('YYYY-MM-DD')
export const endOfMonth       = (offset = 0) => dayjs().subtract(offset,'month').endOf('month').format('YYYY-MM-DD')
export const startOfLastMonth = ()    => startOfMonth(1)
export const endOfLastMonth   = ()    => endOfMonth(1)
export const monthLabel       = (offset = 0) => dayjs().subtract(offset,'month').format('MMMM YYYY')

export const formatDate      = (d) => dayjs(d).format('MMM D, YYYY')
export const formatDateShort = (d) => dayjs(d).format('MMM D')

// ── Currency helpers ────────────────────────────────────────────
let _defaultSymbol = 'kr'
export const setDefaultSymbol = (symbol) => { _defaultSymbol = symbol || 'kr' }
export const getDefaultSymbol = ()        => _defaultSymbol

export const formatAmount = (amount, symbol) => {
  const sym = symbol !== undefined ? symbol : _defaultSymbol
  const num = parseFloat(amount) || 0
  const formatted = Math.abs(num).toLocaleString('nb-NO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${sym}\u00a0${formatted}`
}

export const formatAmountCompact = (amount, symbol) => {
  const sym = symbol !== undefined ? symbol : _defaultSymbol
  const num = Math.abs(parseFloat(amount) || 0)
  if (num >= 1_000_000) return `${sym}\u00a0${(num/1_000_000).toFixed(1)}M`
  if (num >= 1_000)     return `${sym}\u00a0${(num/1_000).toFixed(1)}k`
  return formatAmount(amount, sym)
}

// ── Category colors ─────────────────────────────────────────────
const PALETTE = [
  '#64748b','#00c4a0','#94a3b8','#475569',
  '#7dd3b0','#a8b8c8','#5a8a7a','#8899aa',
]
export const getCategoryColor = (index) => PALETTE[index % PALETTE.length]

// ── TX types ────────────────────────────────────────────────────
export const TX_TYPES = {
  withdrawal: { label: 'Expense',  color: 'text-danger',     sign: '−' },
  deposit:    { label: 'Income',   color: 'text-ok',         sign: '+' },
  transfer:   { label: 'Transfer', color: 'text-slate-400',  sign: '↔' },
}
export const getTxColor = (type) => TX_TYPES[type]?.color || 'text-gray-400'
export const getTxSign  = (type) => TX_TYPES[type]?.sign  || ''
export const getCatBadgeClass = () => 'bg-white/[0.06] text-gray-400'

// ── Budget helpers ──────────────────────────────────────────────
export const pct = (spent, limit) => {
  if (!limit || limit === 0) return 0
  return Math.min(100, Math.round((Math.abs(spent) / limit) * 100))
}
export const pctColor    = (p) => p >= 90 ? 'text-danger' : p >= 60 ? 'text-warn' : 'text-ok'
export const pctBarColor = (p) => p >= 90 ? 'bg-danger'   : p >= 60 ? 'bg-warn'   : 'bg-ok'

// ── Summary parser — handles all Firefly version response shapes ─
// /summary/basic keys vary by version and are currency-suffixed in v6:
//   v6:  "earned-in-period-in-1", "spent-in-period-in-1"
//   v5:  "earned-in-period", "spent-in-period"
//   old: "income-in-period", "expenses-in-period"
// When multiple currencies exist, sums all matching entries.
export const parseSummary = (summary) => {
  if (!summary) return { income: 0, expenses: 0 }

  const keys = Object.keys(summary)
  const sumByPrefix = (...prefixes) =>
    prefixes.reduce((total, prefix) => {
      const matching = keys.filter(k => k === prefix || k.startsWith(prefix + '-in-'))
      return total + matching.reduce((s, k) => {
        const entry = summary[k]
        return s + Math.abs(parseFloat(entry?.value || entry?.value_float || 0))
      }, 0)
    }, 0)

  const income   = sumByPrefix('earned-in-period', 'income-in-period', 'total-earned')
  const expenses = sumByPrefix('spent-in-period', 'expenses-in-period', 'total-spent')

  return { income, expenses }
}

// ── Insight total parser ────────────────────────────────────────
export const parseInsightTotal = (data) => {
  if (!data) return 0
  if (Array.isArray(data))
    return data.reduce((s, d) => s + Math.abs(parseFloat(d.difference_float || d.sum || 0)), 0)
  return Math.abs(parseFloat(data.value_float || data.value || data.sum || 0))
}

// ── Net worth chart normaliser ──────────────────────────────────
// Sums all accounts when given the /chart/account/overview response shape.
export const parseNetWorthEntries = (nw) => {
  if (!nw) return []
  const arr = Array.isArray(nw) ? nw : [nw]
  if (!arr.length) return []
  if (arr[0]?.entries && typeof arr[0].entries === 'object') {
    // Sum all accounts by date so result is total net worth over time
    const dateMap = {}
    for (const account of arr) {
      if (!account.entries) continue
      for (const [date, val] of Object.entries(account.entries)) {
        dateMap[date] = (dateMap[date] || 0) + parseFloat(val || 0)
      }
    }
    return Object.entries(dateMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date: formatDateShort(date), value }))
      .filter(d => !isNaN(d.value))
  }
  if (arr[0]?.date)
    return arr.map(d => ({ date: formatDateShort(d.date || d.key), value: parseFloat(d.value || d.sum || 0) }))
  if (arr[0]?.label) {
    const labels  = arr[0].label  || []
    const dataset = arr[0].datasets?.[0]?.data || []
    return labels.map((l, i) => ({ date: formatDateShort(l), value: parseFloat(dataset[i] || 0) }))
  }
  return []
}

const CHART_COLORS = ['#00d4aa','#60a5fa','#f59e0b','#f87171','#a78bfa','#4ade80','#fb923c','#f472b6']

// ── Daily total net worth (for Reports chart) ────────────────────
// Sums all accounts into a single { date, value } series.
// Caps end at today so the line doesn't extend into the future.
export const buildDailyNetWorth = (accounts, transactions, start, end) => {
  const todayStr = dayjs().format('YYYY-MM-DD')
  const capEnd   = end > todayStr ? todayStr : end
  if (start > capEnd) return []

  const currentNW = accounts.reduce((s, a) => s + parseFloat(a.attributes?.current_balance || 0), 0)
  const dailyDelta = {}
  let periodIncome = 0, periodExpense = 0

  for (const tx of transactions) {
    const t = tx.attributes?.transactions?.[0]
    if (!t) continue
    const date = (t.date || '').split('T')[0]
    if (!date || date < start || date > capEnd) continue
    const amt = parseFloat(t.amount || 0)
    if (t.type === 'deposit')    { dailyDelta[date] = (dailyDelta[date] || 0) + amt; periodIncome  += amt }
    else if (t.type === 'withdrawal') { dailyDelta[date] = (dailyDelta[date] || 0) - amt; periodExpense += amt }
  }

  let running = currentNW - periodIncome + periodExpense
  const result = []
  let d = dayjs(start)
  while (!d.isAfter(dayjs(capEnd))) {
    const ds = d.format('YYYY-MM-DD')
    running += (dailyDelta[ds] || 0)
    result.push({ date: formatDateShort(ds), value: running })
    d = d.add(1, 'day')
  }
  return result
}

// ── Daily per-account balance lines (for Dashboard accounts chart) ─
// Returns { lines: [{ key, color }], data: [{ date, AccountName, ... }] }
// One line per asset account. Caps end at today.
export const buildDailyAccountLines = (accounts, transactions, start, end) => {
  if (!accounts.length) return { lines: [], data: [] }

  const todayStr = dayjs().format('YYYY-MM-DD')
  const capEnd   = end > todayStr ? todayStr : end
  if (start > capEnd) return { lines: [], data: [] }

  // Map string ID → { name, currentBalance }
  const acctInfo = new Map(accounts.map(a => [String(a.id), {
    name:    a.attributes?.name || `Account ${a.id}`,
    balance: parseFloat(a.attributes?.current_balance || 0),
  }]))

  // Per-account daily deltas + period totals to estimate start balance
  const deltas  = new Map([...acctInfo.keys()].map(id => [id, {}]))
  const totals  = new Map([...acctInfo.keys()].map(id => [id, { in: 0, out: 0 }]))

  for (const tx of transactions) {
    const t = tx.attributes?.transactions?.[0]
    if (!t) continue
    const date  = (t.date || '').split('T')[0]
    if (!date || date < start || date > capEnd) continue
    const amt   = parseFloat(t.amount || 0)
    const srcId = String(t.source_id)
    const dstId = String(t.destination_id)

    if (t.type === 'withdrawal' && deltas.has(srcId)) {
      deltas.get(srcId)[date] = (deltas.get(srcId)[date] || 0) - amt
      totals.get(srcId).out += amt
    } else if (t.type === 'deposit' && deltas.has(dstId)) {
      deltas.get(dstId)[date] = (deltas.get(dstId)[date] || 0) + amt
      totals.get(dstId).in += amt
    } else if (t.type === 'transfer') {
      if (deltas.has(srcId)) { deltas.get(srcId)[date] = (deltas.get(srcId)[date] || 0) - amt; totals.get(srcId).out += amt }
      if (deltas.has(dstId)) { deltas.get(dstId)[date] = (deltas.get(dstId)[date] || 0) + amt; totals.get(dstId).in  += amt }
    }
  }

  // Estimate start-of-period balance per account
  const running = new Map([...acctInfo.entries()].map(([id, info]) => {
    const t = totals.get(id)
    return [id, info.balance - t.in + t.out]
  }))

  // Build daily data
  const ids   = accounts.map(a => String(a.id))
  const dates = []
  let d = dayjs(start)
  while (!d.isAfter(dayjs(capEnd))) { dates.push(d.format('YYYY-MM-DD')); d = d.add(1, 'day') }

  const data = dates.map(ds => {
    const point = { date: dayjs(ds).format('MMM D') }
    for (const id of ids) {
      const name = acctInfo.get(id).name
      const bal  = running.get(id) + (deltas.get(id)[ds] || 0)
      running.set(id, bal)
      point[name] = bal
    }
    return point
  })

  const lines = accounts.map((a, i) => ({
    key:   acctInfo.get(String(a.id)).name,
    color: CHART_COLORS[i % CHART_COLORS.length],
  }))

  return { lines, data }
}

// ── Tooltip style (dark, matches app theme) ─────────────────────
export const TOOLTIP_STYLE = {
  background: 'var(--tooltip-bg)',
  border:     '1px solid var(--chart-grid)',
  borderRadius: 8,
  fontSize: 11,
  color: 'var(--chart-value)',
}
