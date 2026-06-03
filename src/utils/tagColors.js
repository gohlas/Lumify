const STORAGE_KEY = 'tag_colors'

export const TAG_COLOR_PRESETS = [
  { hex: '#10b981', label: 'Green'  },
  { hex: '#06b6d4', label: 'Cyan'   },
  { hex: '#60a5fa', label: 'Blue'   },
  { hex: '#a78bfa', label: 'Purple' },
  { hex: '#f472b6', label: 'Pink'   },
  { hex: '#f59e0b', label: 'Amber'  },
  { hex: '#fb923c', label: 'Orange' },
  { hex: '#f87171', label: 'Red'    },
  { hex: '#a3e635', label: 'Lime'   },
  { hex: '#94a3b8', label: 'Slate'  },
]

export const DEFAULT_TAG_COLOR = '#10b981'

export function getTagColors() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } catch { return {} }
}

export function getTagColor(name) {
  return getTagColors()[name] || DEFAULT_TAG_COLOR
}

export function setTagColor(name, color) {
  const all = getTagColors()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [name]: color }))
}

export function tagStyle(name) {
  const hex = getTagColor(name)
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return {
    color: hex,
    background: `rgba(${r},${g},${b},0.12)`,
    border: `1px solid rgba(${r},${g},${b},0.28)`,
  }
}
