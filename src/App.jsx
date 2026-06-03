import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore, useUIStore } from './store'
import { useThemeStore, THEME_PAIRS } from './store/theme'
import Sidebar from './components/layout/Sidebar'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'
import Accounts from './pages/Accounts'
import Budgets from './pages/Budgets'
import Tags from './pages/Tags'
import Bills from './pages/Bills'
import PiggyBanks from './pages/PiggyBanks'
import Rules from './pages/Rules'
import Recurrences from './pages/Recurrences'
import Webhooks from './pages/Webhooks'
import Categories from './pages/Categories'
import Currencies from './pages/Currencies'
import Reports from './pages/Reports'
import Import from './pages/Import'
import Options from './pages/Options'
import TransactionModal from './components/modals/TransactionModal'
import ErrorBoundary from './components/ErrorBoundary'
import clsx from 'clsx'

export default function App() {
  const token        = useAuthStore(s => s.token)
  const gatePassed   = useAuthStore(s => s.gatePassed)
  const setPwaPrompt = useUIStore(s => s.setPwaPrompt)

  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setPwaPrompt(e) }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [setPwaPrompt])

  // Listen for OS dark/light changes and re-apply when followSystem is enabled
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => {
      const { followSystem, theme, setTheme } = useThemeStore.getState()
      if (!followSystem) return
      const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      const pair = THEME_PAIRS.find(p => p.dark === theme || p.light === theme)
      if (!pair) return
      const wanted = isDark ? pair.dark : pair.light
      if (wanted !== theme) setTheme(wanted)
    }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])
  const sidebarOpen  = useUIStore(s => s.sidebarOpen)
  const toggleSidebar = useUIStore(s => s.toggleSidebar)
  const activeModal  = useUIStore(s => s.activeModal)

  if (!token || !gatePassed) return <Login />

  return (
    <BrowserRouter>
      <div className="flex min-h-screen">
        <Sidebar />
        {/* Tap-to-close backdrop — mobile only, below sidebar z-50 */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={toggleSidebar}/>
        )}
        <div className={clsx(
          'flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-250',
          sidebarOpen ? 'md:ml-[230px]' : 'md:ml-0'
        )}>
          <Routes>
            <Route path="/"             element={<ErrorBoundary><Dashboard /></ErrorBoundary>} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/accounts"     element={<Accounts />} />
            <Route path="/budgets"      element={<Budgets />} />
            <Route path="/tags"         element={<Tags />} />
            <Route path="/bills"        element={<Bills />} />
            <Route path="/piggy-banks"  element={<PiggyBanks />} />
            <Route path="/rules"        element={<Rules />} />
            <Route path="/recurrences"  element={<Recurrences />} />
            <Route path="/webhooks"     element={<Webhooks />} />
            <Route path="/categories"   element={<Categories />} />
            <Route path="/currencies"   element={<Currencies />} />
            <Route path="/reports"      element={<Reports />} />
            <Route path="/import"       element={<Import />} />
            <Route path="/options"      element={<Options />} />
            <Route path="*"             element={<Navigate to="/" replace />} />
          </Routes>
        </div>
        {activeModal === 'transaction' && <TransactionModal />}
      </div>
    </BrowserRouter>
  )
}
