import { create } from 'zustand'
import { clearServerConfig } from '../api/config'

// ── Auto-login: runtime env (Docker) takes priority, then build-time (dev) ──
// Runtime: FIREFLY_URL + FIREFLY_TOKEN injected via /env-config.js at container start.
// Build-time: VITE_DEV_URL + VITE_DEV_TOKEN baked in by Vite (dev mode only).
const ENV_TOKEN = window.__LUMIFY_ENV__?.fireflyToken || import.meta.env.VITE_DEV_TOKEN || ''
const ENV_URL   = window.__LUMIFY_ENV__?.fireflyUrl   || import.meta.env.VITE_DEV_URL   || ''

if (ENV_TOKEN) localStorage.setItem('firefly_token', ENV_TOKEN)
if (ENV_URL)   localStorage.setItem('firefly_url',   ENV_URL.replace(/\/$/, ''))

// ── Dashboard Layout Store ──────────────────────────────────────
const DEFAULT_CARDS = [
  { id: 'summary',        label: 'Summary',              visible: true, colSpan: 4 },
  { id: 'accounts_chart', label: 'Accounts Overview',    visible: true, colSpan: 4 },
  { id: 'cashflow',       label: 'Cash Flow',            visible: true, colSpan: 2 },
  { id: 'accounts',       label: 'Accounts',             visible: true, colSpan: 2 },
  { id: 'budgets',        label: 'Budgets',              visible: true, colSpan: 2 },
  { id: 'bills',          label: 'Upcoming Bills',       visible: true, colSpan: 2 },
  { id: 'piggybanks',     label: 'Savings Goals',        visible: true, colSpan: 2 },
  { id: 'expenses',       label: 'Expenses by Category', visible: true, colSpan: 4 },
  { id: 'tags',           label: 'Expenses by Tag',      visible: true, colSpan: 4 },
  { id: 'recenttx',       label: 'Recent Transactions',  visible: true,  colSpan: 4 },
  { id: 'immich_memories', label: 'Memories',             visible: false, colSpan: 4 },
]

const loadLayout = () => {
  try {
    const saved = localStorage.getItem('dashboard_layout')
    if (!saved) return DEFAULT_CARDS
    const parsed   = JSON.parse(saved)
    const merged   = parsed.filter(c => DEFAULT_CARDS.find(d => d.id === c.id))
    const newCards = DEFAULT_CARDS.filter(d => !parsed.find(c => c.id === d.id))
    return [...merged, ...newCards]
  } catch { return DEFAULT_CARDS }
}

export const useLayoutStore = create((set, get) => ({
  cards: loadLayout(),

  _save: (cards) => {
    localStorage.setItem('dashboard_layout', JSON.stringify(cards))
    set({ cards })
  },

  toggleCard: (id) => {
    const cards = get().cards.map(c => c.id === id ? { ...c, visible: !c.visible } : c)
    get()._save(cards)
  },

  moveCardTo: (fromId, toId) => {
    if (fromId === toId) return
    const cards   = [...get().cards]
    const fromIdx = cards.findIndex(c => c.id === fromId)
    if (fromIdx < 0) return
    const [removed] = cards.splice(fromIdx, 1)
    const toIdx = cards.findIndex(c => c.id === toId)
    if (toIdx < 0) return
    cards.splice(toIdx, 0, removed)
    get()._save(cards)
  },

  resizeCard: (id, newSpan) => {
    const span  = Math.min(4, Math.max(1, newSpan))
    const cards = get().cards.map(c => c.id === id ? { ...c, colSpan: span } : c)
    get()._save(cards)
  },

  resetLayout: () => {
    localStorage.removeItem('dashboard_layout')
    set({ cards: DEFAULT_CARDS.map(c => ({ ...c })) })
  },
}))

// ── Reports Layout Store ────────────────────────────────────────
const DEFAULT_REPORT_CARDS = [
  { id: 'kpi',          label: 'Summary',              visible: true, colSpan: 4 },
  { id: 'networth',     label: 'Net Worth',             visible: true, colSpan: 4 },
  { id: 'cashflow',     label: 'Cash Flow',             visible: true, colSpan: 2 },
  { id: 'expenses_cat', label: 'Expenses by Category', visible: true, colSpan: 2 },
  { id: 'expenses_acc', label: 'Expenses by Account',  visible: true, colSpan: 2 },
  { id: 'expenses_bud', label: 'Expenses by Budget',   visible: true, colSpan: 2 },
  { id: 'income_cat',   label: 'Income by Category',   visible: true, colSpan: 4 },
]

const loadReportsLayout = () => {
  try {
    const saved   = localStorage.getItem('reports_layout')
    if (!saved) return DEFAULT_REPORT_CARDS
    const parsed  = JSON.parse(saved)
    const merged  = parsed.filter(c => DEFAULT_REPORT_CARDS.find(d => d.id === c.id))
    const newCards = DEFAULT_REPORT_CARDS.filter(d => !parsed.find(c => c.id === d.id))
    return [...merged, ...newCards]
  } catch { return DEFAULT_REPORT_CARDS }
}

export const useReportsStore = create((set, get) => ({
  cards: loadReportsLayout(),
  _save: (cards) => { localStorage.setItem('reports_layout', JSON.stringify(cards)); set({ cards }) },
  toggleCard: (id) => {
    get()._save(get().cards.map(c => c.id === id ? { ...c, visible: !c.visible } : c))
  },
  moveCardTo: (fromId, toId) => {
    if (fromId === toId) return
    const cards = [...get().cards]
    const fromIdx = cards.findIndex(c => c.id === fromId)
    if (fromIdx < 0) return
    const [removed] = cards.splice(fromIdx, 1)
    const toIdx = cards.findIndex(c => c.id === toId)
    if (toIdx < 0) return
    cards.splice(toIdx, 0, removed)
    get()._save(cards)
  },
  resizeCard: (id, newSpan) => {
    get()._save(get().cards.map(c => c.id === id ? { ...c, colSpan: Math.min(4, Math.max(1, newSpan)) } : c))
  },
  resetLayout: () => {
    localStorage.removeItem('reports_layout')
    set({ cards: DEFAULT_REPORT_CARDS.map(c => ({ ...c })) })
  },
}))

// ── Auth Store ──────────────────────────────────────────────────
export const useAuthStore = create((set, get) => ({
  token:      ENV_TOKEN || localStorage.getItem('firefly_token') || '',
  fireflyUrl: ENV_URL   || localStorage.getItem('firefly_url')   || 'http://localhost:6182',
  // Password gate — the app only renders once the login flow sets this true.
  gatePassed: false,
  // Set when the user picks "change server" on logout, so Login jumps
  // straight to the server/token step instead of the password prompt.
  serverChange: false,

  setToken: (token) => {
    localStorage.setItem('firefly_token', token)
    set({ token })
  },

  setFireflyUrl: (url) => {
    const clean = url.replace(/\/$/, '')
    localStorage.setItem('firefly_url', clean)
    set({ fireflyUrl: clean })
  },

  setGatePassed: (v) => set({ gatePassed: v }),

  logout: () => {
    localStorage.removeItem('firefly_token')
    localStorage.removeItem('lumify_gate_pw')
    set({ token: '', gatePassed: false, serverChange: false })
  },

  // Sign out but keep the gate password, and ask Login to show the
  // server/token step so the user can point Lumify at a different server.
  // Also drops server+token from the config file so nothing carries over.
  changeServer: () => {
    clearServerConfig().catch(() => {})
    localStorage.removeItem('firefly_token')
    localStorage.removeItem('firefly_url')
    set({ token: '', fireflyUrl: '', gatePassed: false, serverChange: true })
  },

  clearServerChange: () => set({ serverChange: false }),

  isAuthenticated: () => !!get().token,
}))

// ── UI Store ────────────────────────────────────────────────────
export const useUIStore = create((set) => ({
  sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  activeModal: null,
  modalData:   null,
  openModal:   (modal, data = null) => set({ activeModal: modal, modalData: data }),
  closeModal:  () => set({ activeModal: null, modalData: null }),

  txVersion: 0,
  bumpTxVersion: () => set(s => ({ txVersion: s.txVersion + 1 })),

  pwaPrompt: null,
  setPwaPrompt: (prompt) => set({ pwaPrompt: prompt }),

  txPatch: null,
  setTxPatch: (patch) => set({ txPatch: patch }),

  toasts: [],
  addToast: (message, type = 'success', duration = 3500) => {
    const id = Date.now()
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }))
    if (duration > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
      }, duration)
    }
    return id
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

// ── Period Store — shared across all pages ─────────────────────
// Changing the period on any page updates it globally.
// Offset is persisted to localStorage so F5 keeps the selected month.
export const usePeriodStore = create((set) => ({
  offset: (() => { try { return parseInt(localStorage.getItem('period_offset') || '0', 10) } catch { return 0 } })(),
  setOffset: (offset) => { localStorage.setItem('period_offset', String(offset)); set({ offset }) },
}))
