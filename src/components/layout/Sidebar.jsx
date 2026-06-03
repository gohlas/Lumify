import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuthStore, useUIStore } from '../../store'
import { useThemeStore, THEME_PAIR_MAP, LIGHT_IDS } from '../../store/theme'
import Icon from '../Icon'
import { version as APP_VERSION } from '../../../package.json'
import { useT } from '../../utils/i18n'
import clsx from 'clsx'

function LogoutDialog({ onChangeServer, onLogout, onCancel, t }) {
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel}/>
      <div className="relative w-full max-w-sm bg-bg2 border border-white/[0.08] rounded-2xl z-10 animate-fade-up p-6">
        <h3 className="text-[14px] font-medium text-white/70 mb-2">{t('common.signOut')}</h3>
        <p className="text-[12px] text-white/35 mb-6 leading-relaxed">{t('common.signOutPrompt')}</p>
        <div className="flex flex-col gap-2.5">
          <button className="btn-secondary w-full" onClick={onChangeServer}>{t('common.changeServer')}</button>
          <button className="btn-primary w-full" onClick={onLogout}>{t('common.signOut')}</button>
          <button className="text-[12px] text-white/35 hover:text-white/60 transition-colors mt-1" onClick={onCancel}>{t('common.cancel')}</button>
        </div>
      </div>
    </div>
  )
}

const NAV = [
  { key: 'nav.overview', items: [
    { to: '/',             icon: 'dashboard',    key: 'nav.dashboard' },
    { to: '/reports',      icon: 'reports',      key: 'nav.reports' },
  ]},
  { key: 'nav.money', items: [
    { to: '/accounts',     icon: 'accounts',     key: 'nav.accounts' },
    { to: '/transactions', icon: 'transactions', key: 'nav.transactions' },
    { to: '/budgets',      icon: 'budgets',      key: 'nav.budgets' },
    { to: '/bills',        icon: 'bills',        key: 'nav.bills' },
    { to: '/piggy-banks',  icon: 'piggybanks',   key: 'nav.piggyBanks' },
    { to: '/recurrences',  icon: 'recurring',    key: 'nav.recurring' },
  ]},
  { key: 'nav.organise', items: [
    { to: '/categories',   icon: 'categories',   key: 'nav.categories' },
    { to: '/tags',         icon: 'tags',         key: 'nav.tags' },
    { to: '/rules',        icon: 'rules',        key: 'nav.rules' },
  ]},
  { key: 'nav.tools', items: [
    { to: '/import',       icon: 'import',       key: 'nav.import' },
  ]},
  { key: 'nav.system', items: [
    { to: '/currencies',   icon: 'currencies',   key: 'nav.currencies' },
    { to: '/webhooks',     icon: 'webhooks',     key: 'nav.webhooks' },
    { to: '/options',      icon: 'options',      key: 'nav.options' },
  ]},
]

export default function Sidebar() {
  const { logout, changeServer } = useAuthStore()
  const { sidebarOpen, toggleSidebar } = useUIStore()
  const { theme, setTheme } = useThemeStore()
  const isLight = LIGHT_IDS.has(theme)
  const t = useT()
  const [showLogout, setShowLogout] = useState(false)

  const toggleLightDark = () => {
    const paired = THEME_PAIR_MAP[theme]
    if (paired) setTheme(paired)
  }

  return (
    <aside className={clsx(
      'fixed left-0 top-0 h-full z-50 flex flex-col border-r transition-all duration-250 overflow-y-auto',
      'bg-bg border-white/[0.05]',
      sidebarOpen ? 'w-[220px]' : 'w-0 overflow-hidden'
    )}>
      {/* Logo + light/dark toggle */}
      <div className="flex items-center gap-3 px-5 py-5 flex-shrink-0">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="22" height="22" className="flex-shrink-0" aria-hidden="true">
          <rect width="400" height="400" rx="80" fill="#0a0e1a"/>
          <line x1="200" y1="40" x2="200" y2="360" stroke="#c9a84c" strokeWidth="4" strokeLinecap="round"/>
          <path d="M 200 200 C 188 158, 148 128, 106 134 C 64 140, 44 168, 44 200 C 44 232, 64 260, 106 266 C 148 272, 188 242, 200 200 Z"
            fill="none" stroke="#c9a84c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M 200 200 C 212 158, 252 128, 294 134 C 336 140, 356 168, 356 200"
            fill="none" stroke="#c9a84c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M 356 200 C 356 232, 336 260, 294 266 C 252 272, 212 242, 200 200"
            fill="none" stroke="#c9a84c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
          <line x1="200" y1="120" x2="200" y2="280" stroke="#0a0e1a" strokeWidth="50" strokeLinecap="butt"/>
          <line x1="200" y1="100" x2="200" y2="300" stroke="#c9a84c" strokeWidth="4" strokeLinecap="round"/>
        </svg>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium text-white/70 tracking-wide">Lumify</div>
          <div className="text-[10px] text-white/20 uppercase tracking-[0.12em]">{APP_VERSION}</div>
        </div>
        <button
          onClick={toggleLightDark}
          title={isLight ? t('nav.switchDark') : t('nav.switchLight')}
          className="w-6 h-6 flex items-center justify-center text-white/25 hover:text-white/60 transition-colors rounded-lg hover:bg-white/[0.07] flex-shrink-0"
        >
          {isLight ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5"/>
              <line x1="12" y1="1" x2="12" y2="3"/>
              <line x1="12" y1="21" x2="12" y2="23"/>
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
              <line x1="1" y1="12" x2="3" y2="12"/>
              <line x1="21" y1="12" x2="23" y2="12"/>
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
            </svg>
          )}
        </button>
      </div>

      <div className="h-px bg-white/[0.05] mx-5 flex-shrink-0"/>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3">
        {NAV.map(section => (
          <div key={section.key} className="mb-4">
            <div className="text-[9px] font-medium uppercase tracking-[0.14em] text-white/20 px-3 pb-1.5">
              {t(section.key)}
            </div>
            {section.items.map(item => (
              <NavLink
                key={item.to} to={item.to} end={item.to === '/'}
                className={({ isActive }) => clsx('nav-item', isActive && 'active')}
                onClick={() => { if (window.innerWidth < 768) toggleSidebar() }}
              >
                <Icon name={item.icon} size={14} strokeWidth={1.5} colored className="flex-shrink-0"/>
                <span>{t(item.key)}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 flex-shrink-0">
        <div className="h-px bg-white/[0.05] mb-3"/>
        <div className="flex items-center gap-2.5 px-3 py-2">
          <div className="w-6 h-6 rounded-full bg-white/[0.08] flex items-center justify-center text-[10px] font-medium text-white/50 flex-shrink-0">A</div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-medium text-white/50 truncate">Admin</div>
          </div>
          <button onClick={() => setShowLogout(true)} title={t('common.signOut')} className="text-white/20 hover:text-white/50 transition-colors">
            <Icon name="logout" size={13} colored/>
          </button>
        </div>
      </div>

      {showLogout && (
        <LogoutDialog
          t={t}
          onChangeServer={() => { setShowLogout(false); changeServer() }}
          onLogout={() => { setShowLogout(false); logout() }}
          onCancel={() => setShowLogout(false)}
        />
      )}
    </aside>
  )
}
