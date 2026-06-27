/**
 * Minimal SVG line icons — outline only, no fill.
 * Usage: <Icon name="accounts" size={16} />
 *        <Icon name="accounts" size={16} colored />   ← uses page accent color
 *        <Icon name="accounts" size={16} className="text-blue-400" />
 */

import { useThemeStore } from '../store/theme'

// Per-icon accent colors (outline stroke only)
export const ICON_COLORS = {
  dashboard:    '#00d4aa99',
  reports:      '#94a3b877',
  accounts:     '#60a5fa99',
  transactions: '#00d4aa99',
  budgets:      '#f59e0b88',
  bills:        '#f8717188',
  piggybanks:   '#4ade8088',
  recurring:    '#a78bfa88',
  categories:   '#fb923c88',
  tags:         '#f472b688',
  rules:        '#facc1580',
  currencies:   '#34d39988',
  webhooks:     '#818cf888',
  options:      '#94a3b877',
  import:       '#34d39988',
  globe:        '#60a5fa99',
  trending:     '#00d4aa99',
  wallet:       '#60a5fa99',
  target:       '#f59e0b88',
  calendar:     '#f8717188',
  alert:        '#f8717188',
  info:         '#60a5fa99',
  download:     '#34d39988',
  play:         '#00d4aa99',
  link:         '#818cf888',
  check:        '#4ade8088',
  refresh:      '#94a3b877',
  plus:         '#00d4aa99',
  edit:         '#94a3b877',
  trash:        '#f8717188',
  eye:          '#94a3b877',
  'eye-off':    '#94a3b877',
  arrowup:      '#94a3b877',
  arrowdown:    '#94a3b877',
  chevleft:     '#94a3b877',
  chevright:    '#94a3b877',
  menu:         '#94a3b877',
  logout:       '#f8717188',
  butterfly:    '#c9a84c99',
  photo:        '#a78bfa88',
}

const icons = {
  dashboard:     <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  reports:       <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
  accounts:      <><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></>,
  transactions:  <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
  budgets:       <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
  bills:         <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></>,
  piggybanks:    <><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-2.5c1.2-.8 3-2 3-4.5 0-.9-.3-1.7-.8-2.5z"/><path d="M9 14.5V18"/><circle cx="18.5" cy="8.5" r=".5"/></>,
  recurring:     <><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></>,
  categories:    <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
  tags:          <><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></>,
  rules:         <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
  currencies:    <><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
  webhooks:      <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
  options:       <><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M12 2v2M12 20v2M4.93 19.07l1.41-1.41M19.07 19.07l-1.41-1.41M2 12h2M20 12h2"/></>,
  globe:         <><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
  eye:           <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
  'eye-off':     <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>,
  arrowup:       <><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></>,
  arrowdown:     <><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></>,
  chevleft:      <><polyline points="15 18 9 12 15 6"/></>,
  chevright:     <><polyline points="9 18 15 12 9 6"/></>,
  plus:          <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
  edit:          <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
  trash:         <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
  menu:          <><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></>,
  logout:        <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></>,
  refresh:       <><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-.08-6"/></>,
  trending:      <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
  wallet:        <><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/></>,
  info:          <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
  download:      <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
  play:          <><polygon points="5 3 19 12 5 21 5 3"/></>,
  target:        <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
  calendar:      <><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
  link:          <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
  check:         <><polyline points="20 6 9 17 4 12"/></>,
  alert:         <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
  butterfly:     <><path d="M12 12c-2-2.5-4-4-6-4-2.5 0-4 2-4 4s1.5 4 4 4c2 0 4-1.5 6-4z"/><path d="M12 12c2-2.5 4-4 6-4 2.5 0 4 2 4 4s-1.5 4-4 4c-2 0-4-1.5-6-4z"/><line x1="12" y1="4" x2="12" y2="20" strokeWidth="1.5"/></>,
  photo:         <><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></>,
  chart:         <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>,
  summary:       <><rect x="2" y="3" width="6" height="5" rx="1"/><rect x="9" y="3" width="6" height="5" rx="1"/><rect x="16" y="3" width="6" height="5" rx="1"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="17" x2="22" y2="17"/></>,
  import:        <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="8 11 12 15 16 11"/><line x1="12" y1="3" x2="12" y2="15"/></>,
}

export default function Icon({ name, size = 16, className = '', strokeWidth = 1.5, colored = false, forceColor = false }) {
  const coloredIcons = useThemeStore(s => s.coloredIcons)
  const color = (colored && (coloredIcons || forceColor)) ? (ICON_COLORS[name] || '#94a3b877') : undefined
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size} height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color || 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {icons[name] || icons.info}
    </svg>
  )
}
