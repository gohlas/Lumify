import { create } from 'zustand'

export const LIGHT_IDS = new Set(['arctic', 'dawn', 'blossom', 'sage', 'personality', 'firefly-light'])

export const THEME_PAIRS = [
  { dark: 'personality-dark', light: 'personality',   label: 'Personality', preview: '#c9a84c' },
  { dark: 'firefly-dark',     light: 'firefly-light',  label: 'Firefly',     preview: '#3D9970' },
  { dark: 'midnight',         light: 'arctic',         label: 'Midnight',    preview: '#00d4aa' },
  { dark: 'forest',           light: 'sage',           label: 'Forest',      preview: '#4ade80' },
  { dark: 'nebula',           light: 'blossom',        label: 'Nebula',      preview: '#a78bfa' },
  { dark: 'ember',            light: 'dawn',           label: 'Ember',       preview: '#fb923c' },
]

export const THEME_PAIR_MAP = Object.fromEntries(
  THEME_PAIRS.flatMap(p => [[p.dark, p.light], [p.light, p.dark]])
)

export const THEME_GROUPS = [
  { label: 'Dark',  themes: THEME_PAIRS.map(p => ({ id: p.dark,  label: p.label, preview: p.preview })) },
  { label: 'Light', themes: THEME_PAIRS.map(p => ({ id: p.light, label: p.label, preview: p.preview })) },
]

export const FOLLOW_SYSTEM_KEY = 'ui_follow_system'

function resolveVariant(themeId) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const pair = THEME_PAIRS.find(p => p.dark === themeId || p.light === themeId)
  if (!pair) return themeId
  return prefersDark ? pair.dark : pair.light
}

function applyTheme(id) {
  document.documentElement.setAttribute('data-theme', id)
  document.documentElement.setAttribute('data-theme-mode', LIGHT_IDS.has(id) ? 'light' : 'dark')
}

const _ALL_IDS     = new Set(THEME_PAIRS.flatMap(p => [p.dark, p.light]))
const _stored      = localStorage.getItem('ui_theme')
const _rawSaved    = (_stored && _ALL_IDS.has(_stored)) ? _stored : 'personality-dark'
const _followSys   = localStorage.getItem(FOLLOW_SYSTEM_KEY) === 'true'
const _coloredIcons = localStorage.getItem('ui_colored_icons') !== 'false'
const _saved = _followSys ? resolveVariant(_rawSaved) : _rawSaved
applyTheme(_saved)

export const useThemeStore = create((set, get) => ({
  theme: _saved,
  followSystem: _followSys,
  coloredIcons: _coloredIcons,
  setTheme: (id) => {
    localStorage.setItem('ui_theme', id)
    applyTheme(id)
    set({ theme: id })
  },
  setFollowSystem: (val) => {
    localStorage.setItem(FOLLOW_SYSTEM_KEY, String(val))
    if (val) {
      const resolved = resolveVariant(get().theme)
      localStorage.setItem('ui_theme', resolved)
      applyTheme(resolved)
      set({ followSystem: true, theme: resolved })
    } else {
      set({ followSystem: false })
    }
  },
  setColoredIcons: (val) => {
    localStorage.setItem('ui_colored_icons', String(val))
    set({ coloredIcons: val })
  },
}))
