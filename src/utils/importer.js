import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'

dayjs.extend(customParseFormat)

// ── Delimiters ──────────────────────────────────────────────────
export const DELIMITERS = [
  { id: 'comma',     label: 'Comma  ( , )',     char: ',' },
  { id: 'semicolon', label: 'Semicolon  ( ; )', char: ';' },
  { id: 'tab',       label: 'Tab',              char: '\t' },
  { id: 'pipe',      label: 'Pipe  ( | )',      char: '|' },
]
export const delimiterChar = (id) => (DELIMITERS.find(d => d.id === id) || DELIMITERS[0]).char

// ── Date formats (dayjs tokens, matching Firefly's common presets) ─
export const DATE_FORMATS = [
  { id: 'YYYY-MM-DD',  label: '2024-12-31  (YYYY-MM-DD)' },
  { id: 'DD-MM-YYYY',  label: '31-12-2024  (DD-MM-YYYY)' },
  { id: 'MM-DD-YYYY',  label: '12-31-2024  (MM-DD-YYYY)' },
  { id: 'DD/MM/YYYY',  label: '31/12/2024  (DD/MM/YYYY)' },
  { id: 'MM/DD/YYYY',  label: '12/31/2024  (MM/DD/YYYY)' },
  { id: 'YYYY/MM/DD',  label: '2024/12/31  (YYYY/MM/DD)' },
  { id: 'DD.MM.YYYY',  label: '31.12.2024  (DD.MM.YYYY)' },
  { id: 'YYYYMMDD',    label: '20241231  (YYYYMMDD)' },
]

// ── Column roles ────────────────────────────────────────────────
// Subset of Firefly III's import roles that Lumify can act on when
// building transactions. Grouped for the mapping dropdown.
// Ref: https://docs.firefly-iii.org/how-to/data-importer/import/map-data/
export const ROLE_GROUPS = [
  { group: 'Skip', roles: [
    { id: '_ignore', label: 'Ignore this column' },
  ]},
  { group: 'Core', roles: [
    { id: 'date_transaction', label: 'Transaction date' },
    { id: 'description',      label: 'Description' },
    { id: 'amount',           label: 'Amount' },
    { id: 'amount_debit',     label: 'Amount (debit / negative)' },
    { id: 'amount_credit',    label: 'Amount (credit / positive)' },
    { id: 'amount_negated',   label: 'Amount (sign reversed)' },
    { id: 'amount_foreign',   label: 'Foreign amount' },
  ]},
  { group: 'Accounts', roles: [
    { id: 'opposing-name',   label: 'Opposing account name' },
    { id: 'opposing-iban',   label: 'Opposing account IBAN' },
    { id: 'opposing-number', label: 'Opposing account number' },
  ]},
  { group: 'Meta', roles: [
    { id: 'category-name', label: 'Category' },
    { id: 'budget-name',   label: 'Budget' },
    { id: 'bill-name',     label: 'Bill' },
    { id: 'tags-comma',    label: 'Tags (comma separated)' },
    { id: 'tags-space',    label: 'Tags (space separated)' },
    { id: 'note',          label: 'Notes' },
    { id: 'currency-code', label: 'Currency code' },
    { id: 'external-id',   label: 'External ID' },
    { id: 'external-url',  label: 'External URL' },
  ]},
  { group: 'Other dates', roles: [
    { id: 'date_book',    label: 'Book date' },
    { id: 'date_process', label: 'Process date' },
    { id: 'date_due',     label: 'Due date' },
    { id: 'date_payment', label: 'Payment date' },
  ]},
]

export const ALL_ROLES = ROLE_GROUPS.flatMap(g => g.roles)
export const roleLabel = (id) => (ALL_ROLES.find(r => r.id === id) || {}).label || id

// ── CSV parser ──────────────────────────────────────────────────
// Delimiter-aware, handles quoted fields with embedded delimiters,
// newlines, and escaped quotes (""). Returns an array of rows,
// each row an array of string cells.
export function parseCSV(text, delimiter = ',') {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  // Strip a leading UTF-8 BOM if present.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ }
        else inQuotes = false
      } else field += c
    } else if (c === '"') {
      inQuotes = true
    } else if (c === delimiter) {
      row.push(field); field = ''
    } else if (c === '\n') {
      row.push(field); field = ''
      rows.push(row); row = []
    } else if (c === '\r') {
      // swallow; \n handles the row break (or next char does)
      if (text[i + 1] !== '\n') { row.push(field); field = ''; rows.push(row); row = [] }
    } else {
      field += c
    }
  }
  // Flush the trailing field/row if the file has no final newline.
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row) }
  // Drop fully-empty rows (e.g. trailing blank line).
  return rows.filter(r => r.some(c => c.trim() !== ''))
}

// ── Amount parsing ──────────────────────────────────────────────
// Handles thousands/decimal separators in either order, currency
// symbols, spaces, and parentheses-as-negative.
export function parseAmount(raw) {
  if (raw == null) return NaN
  let s = String(raw).trim()
  if (!s) return NaN
  const negative = /^\(.*\)$/.test(s) || s.includes('-')
  s = s.replace(/[()]/g, '').replace(/[^\d.,-]/g, '').replace(/-/g, '')
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  if (lastDot !== -1 && lastComma !== -1) {
    // The right-most separator is the decimal point.
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.')
    else                     s = s.replace(/,/g, '')
  } else if (lastComma !== -1) {
    // Only commas: treat as decimal if it looks like one (1-2 trailing digits).
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
    else                     s = s.replace(/,/g, '')
  }
  const n = parseFloat(s)
  if (isNaN(n)) return NaN
  return negative ? -Math.abs(n) : n
}

// ── Build an editable draft transaction from one CSV row ─────────
// mapping: array where mapping[colIndex] = roleId
// opts: { dateFormat, currency }
// Returns { tx, error } where tx is always populated as far as possible
// (so the user can review/fix it) and error explains why it can't import
// as-is (missing/invalid date or amount), or null when it's ready.
export function buildDraft(cells, mapping, opts) {
  const vals = {}
  const valueMap = opts.valueMap || {}
  mapping.forEach((role, i) => {
    if (!role || role === '_ignore') return
    let v = (cells[i] ?? '').trim()
    if (v === '') return
    // If this role has a value-mapping (e.g. a CSV payee → a Firefly account),
    // substitute the mapped target. Empty mapping means "keep the raw value".
    const mapped = valueMap[role]?.[v]
    if (mapped) v = mapped
    // Description can span several columns; join them.
    vals[role] = vals[role] != null ? `${vals[role]} ${v}` : v
  })

  // Amount + direction
  let amount = NaN
  if (vals.amount != null)              amount = parseAmount(vals.amount)
  else if (vals.amount_negated != null) amount = -parseAmount(vals.amount_negated)
  else if (vals.amount_debit != null)   amount = -Math.abs(parseAmount(vals.amount_debit))
  else if (vals.amount_credit != null)  amount =  Math.abs(parseAmount(vals.amount_credit))

  const tx = {
    type:          amount < 0 ? 'withdrawal' : 'deposit',
    date:          '',
    amount:        isNaN(amount) ? '' : Math.abs(amount).toFixed(2),
    description:   vals.description || '',
    opposing:      vals['opposing-name'] || vals['opposing-iban'] || vals['opposing-number'] || '',
    category_name: vals['category-name'] || '',
    budget_name:   vals['budget-name'] || '',
    bill_name:     vals['bill-name'] || '',
    notes:         vals.note || '',
    currency_code: vals['currency-code'] || opts.currency || '',
    external_id:   vals['external-id'] || '',
    external_url:  vals['external-url'] || '',
    tags:          [],
  }
  if (vals['tags-comma'])      tx.tags = vals['tags-comma'].split(',').map(t => t.trim()).filter(Boolean)
  else if (vals['tags-space']) tx.tags = vals['tags-space'].split(/\s+/).map(t => t.trim()).filter(Boolean)

  // Date
  let error = null
  const rawDate = vals.date_transaction
  if (!rawDate) {
    error = 'no transaction date'
  } else {
    const parsed = dayjs(rawDate, opts.dateFormat, true)
    if (parsed.isValid()) tx.date = parsed.format('YYYY-MM-DD')
    else { error = `bad date "${rawDate}"`; tx.date = rawDate }
  }
  if (isNaN(amount))     error = error || 'no valid amount'
  else if (amount === 0) error = error || 'amount is zero'

  return { tx, error }
}

// A draft can be imported once it has a real date and a positive amount.
export function draftValid(tx) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) return false
  const amt = parseFloat(tx.amount)
  return !isNaN(amt) && amt > 0
}

// ── Turn a reviewed draft into a Firefly transaction payload ─────
// opts: { assetAccounts: [{ id, name }], applyRules }
// The "own" side of the transaction is tx.account (an asset account name).
// If it matches a known asset account we send its id, otherwise its name.
export function draftToPayload(tx, opts) {
  const opposing = (tx.opposing || '').trim()
  const ownName  = (tx.account  || '').trim()
  const ownMatch = (opts.assetAccounts || []).find(a => a.name === ownName)
  const t = {
    type:        tx.type,
    date:        tx.date,
    amount:      Math.abs(parseFloat(tx.amount) || 0).toFixed(2),
    description: (tx.description || '').trim() || '(no description)',
  }

  if (tx.type === 'withdrawal') {
    if (ownMatch) t.source_id = String(ownMatch.id)
    else          t.source_name = ownName || '(unknown asset account)'
    t.destination_name = opposing || '(unknown expense account)'
  } else {
    t.source_name = opposing || '(unknown revenue account)'
    if (ownMatch) t.destination_id = String(ownMatch.id)
    else          t.destination_name = ownName || '(unknown asset account)'
  }

  if (tx.category_name) t.category_name = tx.category_name
  if (tx.budget_name)   t.budget_name   = tx.budget_name
  if (tx.bill_name)     t.bill_name     = tx.bill_name
  if (tx.notes)         t.notes         = tx.notes
  if (tx.external_id)   t.external_id   = tx.external_id
  if (tx.external_url)  t.external_url  = tx.external_url
  if (tx.currency_code) t.currency_code = tx.currency_code
  if (tx.tags && tx.tags.length) t.tags = tx.tags

  return {
    error_if_duplicate_hash: true,
    apply_rules: !!opts.applyRules,
    fire_webhooks: false,
    transactions: [t],
  }
}
