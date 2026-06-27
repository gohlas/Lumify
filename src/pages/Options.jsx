import { useState, useEffect, useCallback } from 'react'
import { useUIStore } from '../store'
import { useThemeStore, THEME_PAIRS, LIGHT_IDS, THEME_PAIR_MAP } from '../store/theme'
import { useI18nStore } from '../store/i18n'
import { useT } from '../utils/i18n'
import Topbar from '../components/layout/Topbar'
import Icon from '../components/Icon'
import { getConfiguration, updateConfiguration, getAbout, getAboutUser, getExportUrl, triggerCron } from '../api/firefly'
import { checkImmichConnection } from '../api/immich'
import { useImmichStore } from '../store/immich'
import { version as APP_VERSION } from '../../package.json'
import clsx from 'clsx'

export default function Options() {
  const { addToast, pwaPrompt, setPwaPrompt } = useUIStore()
  const { theme, setTheme, followSystem, setFollowSystem, coloredIcons, setColoredIcons } = useThemeStore()
  const { lang, langs, setLang } = useI18nStore()
  const { url: immichUrl, apiKey: immichApiKey, setUrl: setImmichUrl, setApiKey: setImmichApiKey, clear: clearImmich, isConfigured: immichIsConfigured } = useImmichStore()
  const isLight = LIGHT_IDS.has(theme)
  const toggleLightDark = () => { const p = THEME_PAIR_MAP[theme]; if (p) setTheme(p) }
  const t = useT()

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream
  const showInstall = !isStandalone && (pwaPrompt || isIOS)

  const [config,    setConfig]    = useState([])
  const [about,     setAbout]     = useState(null)
  const [user,      setUser]      = useState(null)
  const [loading,   setLoading]   = useState(true)
  const [saving,    setSaving]    = useState(null)
  const [cronToken, setCronToken] = useState('')
  const [cronResult,setCronResult]= useState(null)
  const [firingCron,setFiringCron]= useState(false)
  const [edits,     setEdits]     = useState({})

  // Immich configuration local edit state
  const [immichUrlDraft,    setImmichUrlDraft]    = useState(immichUrl)
  const [immichApiKeyDraft, setImmichApiKeyDraft] = useState(immichApiKey)
  const [immichTesting,     setImmichTesting]     = useState(false)
  const [immichTestResult,  setImmichTestResult]  = useState(null) // null | 'ok' | 'error'
  const [immichTestMsg,     setImmichTestMsg]     = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [cfgRes, aboutRes, userRes] = await Promise.all([
        getConfiguration().catch(() => null),
        getAbout().catch(() => null),
        getAboutUser().catch(() => null),
      ])

      if (cfgRes) {
        if (Array.isArray(cfgRes)) setConfig(cfgRes)
        else if (cfgRes.data && Array.isArray(cfgRes.data)) setConfig(cfgRes.data)
        else setConfig(Object.entries(cfgRes).map(([k,v]) => ({ name:k, data:{ value:v } })))
      }

      const aboutAttrs = aboutRes?.data?.attributes || aboutRes?.attributes || aboutRes
      setAbout(aboutAttrs)

      const userAttrs = userRes?.data?.attributes || userRes?.attributes || userRes
      setUser(userAttrs)

    } catch { addToast('Failed to load configuration.', 'error') }
    finally { setLoading(false) }
  }, [addToast])

  useEffect(() => { load() }, [load])

  const handleSave = async (name, value) => {
    setSaving(name)
    try {
      await updateConfiguration(name, value)
      addToast(t('options.configUpdated', { name }), 'success')
      setEdits(prev => { const n = {...prev}; delete n[name]; return n })
      load()
    } catch { addToast(t('options.configFailed'), 'error') }
    finally { setSaving(null) }
  }

  const handleCron = async () => {
    if (!cronToken.trim()) return addToast(t('options.cronPlaceholder'), 'error')
    setFiringCron(true)
    try {
      await triggerCron(cronToken.trim())
      setCronResult('success')
      addToast(t('options.cronSuccess'), 'success')
    } catch {
      setCronResult('error')
      addToast(t('options.cronError'), 'error')
    }
    finally { setFiringCron(false) }
  }

  const handleExport = (type) => {
    const url = getExportUrl(type)
    window.open(url, '_blank')
    addToast(`Downloading ${type} export…`, 'info')
  }

  const handleInstall = async () => {
    if (!pwaPrompt) return
    pwaPrompt.prompt()
    const { outcome } = await pwaPrompt.userChoice
    if (outcome === 'accepted') setPwaPrompt(null)
  }

  const handleImmichSave = () => {
    setImmichUrl(immichUrlDraft.trim())
    setImmichApiKey(immichApiKeyDraft.trim())
    setImmichTestResult(null)
    addToast('Immich settings saved.', 'success')
  }

  const handleImmichTest = async () => {
    const url    = immichUrlDraft.trim()
    const apiKey = immichApiKeyDraft.trim()
    if (!url || !apiKey) { addToast('Enter a URL and API key first.', 'error'); return }
    setImmichTesting(true)
    setImmichTestResult(null)
    try {
      await checkImmichConnection(url, apiKey)
      setImmichTestResult('ok')
      setImmichTestMsg('Connected successfully.')
    } catch (e) {
      setImmichTestResult('error')
      const msg = e.response?.data?.message || e.response?.data?.error || e.message || 'Connection failed'
      setImmichTestMsg(msg)
    } finally { setImmichTesting(false) }
  }

  const handleImmichDisconnect = () => {
    clearImmich()
    setImmichUrlDraft('')
    setImmichApiKeyDraft('')
    setImmichTestResult(null)
    addToast('Immich disconnected.', 'success')
  }

  const grouped = config.reduce((acc, item) => {
    const key   = item.name || item.title || ''
    const group = key.split('_')[0] || 'general'
    if (!acc[group]) acc[group] = []
    acc[group].push(item)
    return acc
  }, {})

  const infoRows = [
    { label: t('options.infoRows.fireflyVersion'), value: about?.version },
    { label: t('options.infoRows.apiVersion'),     value: about?.api_version },
    { label: t('options.infoRows.phpVersion'),     value: about?.php_version },
    { label: t('options.infoRows.os'),             value: about?.os },
    { label: t('options.infoRows.driver'),         value: about?.driver },
    { label: t('options.infoRows.userEmail'),      value: user?.email },
    { label: t('options.infoRows.userRole'),       value: user?.role },
  ].filter(r => r.value)

  return (
    <div>
      <Topbar title={t('options.title')} subtitle={t('options.subtitle')}/>
      <div className="p-5 space-y-4">

        {/* Install app */}
        {showInstall && (
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <div className="icon-box text-white/30"><Icon name="download" size={13} colored/></div>
              <span className="card-title">Install App</span>
            </div>
            {isIOS ? (
              <div className="space-y-3">
                <p className="text-[11px] text-white/35 leading-relaxed">
                  Install Lumify on your iPhone or iPad for a full-screen experience with no browser UI.
                </p>
                <ol className="space-y-2.5 text-[11px] text-white/30 leading-relaxed">
                  {[
                    'Tap the Share button at the bottom of Safari',
                    'Scroll down and tap "Add to Home Screen"',
                    'Tap "Add" to confirm',
                  ].map((step, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="flex-shrink-0 w-4 h-4 rounded-full bg-white/[0.06] text-white/35 text-[9px] font-medium flex items-center justify-center mt-0.5">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-white/35 leading-relaxed">
                  Install Lumify as an app for quick access and a full-screen experience.
                </p>
                <button onClick={handleInstall} className="btn-primary px-4 text-[12px]">
                  Install Lumify
                </button>
              </div>
            )}
          </div>
        )}

        {/* Language — shown only when community locales are mounted (more than 1 language) */}
        {langs.length > 1 && (
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <div className="icon-box text-white/30"><Icon name="globe" size={13} colored/></div>
              <span className="card-title">{t('options.language')}</span>
            </div>
            <p className="text-[10px] text-white/25 mb-3">{t('options.languageHint')}</p>
            <div className="space-y-1.5">
              {langs.map(l => (
                <button key={l.code} onClick={() => setLang(l.code)}
                  className={clsx(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all',
                    lang === l.code
                      ? 'border-accent/40 bg-accent/10'
                      : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14] hover:bg-white/[0.04]'
                  )}>
                  <span className={clsx('text-[12px] font-medium', lang === l.code ? 'text-accent' : 'text-white/50')}>
                    {l.nativeName}
                  </span>
                  <span className={clsx('text-[10px]', lang === l.code ? 'text-accent/50' : 'text-white/20')}>
                    {l.name !== l.nativeName ? l.name : ''}
                  </span>
                  {lang === l.code && <span className="ml-auto text-[9px] text-accent/60 font-mono">✓</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Theme */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <div className="icon-box text-white/30"><Icon name="options" size={13} colored/></div>
            <span className="card-title">{t('options.theme')}</span>
            <button onClick={toggleLightDark} title={isLight ? t('options.switchDark') : t('options.switchLight')}
              className="ml-auto w-7 h-7 flex items-center justify-center text-white/30 hover:text-white/70 rounded-lg hover:bg-white/[0.07] transition-colors">
              {isLight ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5"/>
                  <line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                  <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
                </svg>
              )}
            </button>
          </div>
          <div className="space-y-1.5">
            <p className="text-[10px] text-white/25 mb-3">{t('options.themeHint')}</p>
            {THEME_PAIRS.map(pair => {
              const isLight = LIGHT_IDS.has(theme)
              const isActive = theme === pair.dark || theme === pair.light
              return (
                <button key={pair.dark} onClick={() => setTheme(isLight ? pair.light : pair.dark)}
                  className={clsx(
                    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all',
                    isActive
                      ? 'border-accent/40 bg-accent/10'
                      : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14] hover:bg-white/[0.04]'
                  )}>
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: pair.preview }}/>
                  <span className={clsx('text-[12px] font-medium', isActive ? 'text-accent' : 'text-white/50')}>
                    {pair.label}
                  </span>
                  {isActive && (
                    <span className="ml-auto text-[9px] text-accent/60 font-mono">
                      {theme === pair.light ? `☀ ${t('options.lightSuffix')}` : `🌙 ${t('options.darkSuffix')}`}
                    </span>
                  )}
                </button>
              )
            })}
            <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] text-white/55">{t('options.followSystem')}</div>
                  <div className="text-[10px] text-white/25 mt-0.5">{t('options.followSystemHint')}</div>
                </div>
                <button onClick={() => setFollowSystem(!followSystem)}
                  className={clsx('w-9 h-5 rounded-full transition-all relative flex-shrink-0',
                    followSystem ? 'bg-accent/60' : 'bg-white/[0.1]'
                  )}>
                  <div className={clsx('w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all shadow-sm',
                    followSystem ? 'right-0.5' : 'left-0.5'
                  )}/>
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] text-white/55">{t('options.colouredIcons')}</div>
                  <div className="text-[10px] text-white/25 mt-0.5">{t('options.colouredIconsHint')}</div>
                </div>
                <button onClick={() => setColoredIcons(!coloredIcons)}
                  className={clsx('w-9 h-5 rounded-full transition-all relative flex-shrink-0',
                    coloredIcons ? 'bg-accent/60' : 'bg-white/[0.1]'
                  )}>
                  <div className={clsx('w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all shadow-sm',
                    coloredIcons ? 'right-0.5' : 'left-0.5'
                  )}/>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Immich — Memories integration */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <div className="icon-box text-white/30"><Icon name="photo" size={13} colored/></div>
            <span className="card-title">Immich</span>
            {immichIsConfigured() && (
              <span className="ml-1 text-[10px] text-ok/60 bg-ok/[0.08] border border-ok/15 px-2 py-0.5 rounded-full">Connected</span>
            )}
          </div>
          <p className="text-[11px] text-white/25 mb-4 leading-relaxed">
            Connect your Immich photo server to show an "On This Day" Memories card on your dashboard.
            After saving, enable the card from the Dashboard's hidden-cards section.
          </p>
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] text-white/30 mb-1.5">Immich server URL</label>
              <input
                className="input text-[12px]"
                placeholder="http://immich:2283"
                value={immichUrlDraft}
                onChange={e => { setImmichUrlDraft(e.target.value); setImmichTestResult(null) }}
              />
            </div>
            <div>
              <label className="block text-[10px] text-white/30 mb-1.5">API key</label>
              <input
                className="input text-[12px]"
                type="password"
                placeholder="Your Immich API key"
                value={immichApiKeyDraft}
                onChange={e => { setImmichApiKeyDraft(e.target.value); setImmichTestResult(null) }}
              />
            </div>

            {immichTestResult && (
              <div className={clsx(
                'text-[11px] p-2.5 rounded-xl flex items-start gap-2',
                immichTestResult === 'ok'
                  ? 'text-ok/70 bg-ok/[0.06] border border-ok/15'
                  : 'text-danger/70 bg-danger/[0.06] border border-danger/15'
              )}>
                <Icon name={immichTestResult === 'ok' ? 'check' : 'alert'} size={12} className="flex-shrink-0 mt-0.5"/>
                {immichTestMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button onClick={handleImmichTest} disabled={immichTesting}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[12px] text-white/50 hover:bg-white/[0.07] hover:text-white/80 transition-all disabled:opacity-40">
                <Icon name={immichTesting ? 'refresh' : 'link'} size={12}/>
                {immichTesting ? 'Testing…' : 'Test connection'}
              </button>
              <button onClick={handleImmichSave}
                className="btn-primary px-4 text-[12px]">
                Save
              </button>
              {immichIsConfigured() && (
                <button onClick={handleImmichDisconnect}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-danger/[0.06] border border-danger/15 text-[12px] text-danger/60 hover:bg-danger/[0.12] hover:text-danger/80 transition-all">
                  <Icon name="logout" size={12}/>
                  Disconnect
                </button>
              )}
            </div>
          </div>
        </div>

        {/* System Info */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <div className="icon-box text-white/30"><Icon name="info" size={13} colored/></div>
            <span className="card-title">{t('options.systemInfo')}</span>
          </div>
          {loading ? (
            <div className="space-y-2">{[...Array(5)].map((_,i) => <div key={i} className="h-5 bg-white/[0.05] rounded animate-pulse"/>)}</div>
          ) : infoRows.length === 0 ? (
            <div className="text-[12px] text-white/25">{t('options.systemInfoError')}</div>
          ) : (
            <div className="space-y-0">
              {infoRows.map(row => (
                <div key={row.label} className="flex justify-between items-center py-2 border-b border-white/[0.04] last:border-0">
                  <span className="text-[11px] text-white/35">{row.label}</span>
                  <span className="font-mono text-[11px] text-white/55">{row.value}</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-2 border-b border-white/[0.04]">
                <span className="text-[11px] text-white/35">{t('options.infoRows.uiVersion')}</span>
                <span className="font-mono text-[11px] text-accent/60">{APP_VERSION}</span>
              </div>
            </div>
          )}
        </div>

        {/* Export */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <div className="icon-box text-white/30"><Icon name="download" size={13} colored/></div>
            <span className="card-title">{t('options.exportData')}</span>
          </div>
          <p className="text-[11px] text-white/25 mb-4">{t('options.exportHint')}</p>
          <div className="flex flex-wrap gap-3">
            {[
              { type:'transactions', key:'options.exportTransactions' },
              { type:'accounts',     key:'options.exportAccounts' },
              { type:'budgets',      key:'options.exportBudgets' },
            ].map(ex => (
              <button key={ex.type} onClick={() => handleExport(ex.type)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[12px] text-white/50 hover:bg-white/[0.07] hover:text-white/80 transition-all">
                <Icon name="download" size={12}/> {t(ex.key)}
              </button>
            ))}
          </div>
        </div>

        {/* Cron */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <div className="icon-box text-white/30"><Icon name="refresh" size={13} colored/></div>
            <span className="card-title">{t('options.cronJob')}</span>
          </div>
          <p className="text-[11px] text-white/25 mb-3 leading-relaxed">{t('options.cronHint')}</p>
          <div className="flex gap-2">
            <input className="input flex-1 text-[12px]" placeholder={t('options.cronPlaceholder')} value={cronToken} onChange={e => setCronToken(e.target.value)} type="password"/>
            <button onClick={handleCron} disabled={firingCron} className="btn-primary px-4 text-[12px] whitespace-nowrap">
              {firingCron ? t('options.cronRunning') : t('options.cronRun')}
            </button>
          </div>
          {cronResult && (
            <div className={clsx('mt-2 text-[11px] p-2.5 rounded-xl', cronResult === 'success' ? 'text-ok/70 bg-ok/[0.06] border border-ok/15' : 'text-danger/70 bg-danger/[0.06] border border-danger/15')}>
              {cronResult === 'success' ? t('options.cronSuccess') : t('options.cronError')}
            </div>
          )}
        </div>

        {/* Configuration */}
        {!loading && Object.keys(grouped).length > 0 && (
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <div className="icon-box text-white/30"><Icon name="options" size={13} colored/></div>
              <span className="card-title">{t('options.systemConfig')}</span>
            </div>
            <p className="text-[11px] text-white/25 mb-4">{t('options.systemConfigHint')}</p>
            <div className="space-y-5">
              {Object.entries(grouped).map(([group, items]) => (
                <div key={group}>
                  <div className="text-[10px] font-medium text-white/20 uppercase tracking-widest mb-2 capitalize">{group}</div>
                  <div className="space-y-2.5">
                    {items.map(item => {
                      const key   = item.name || item.title || ''
                      const cur   = item.data?.value ?? item.value ?? ''
                      const val   = edits[key] !== undefined ? edits[key] : String(cur)
                      const dirty = edits[key] !== undefined
                      return (
                        <div key={key} className="flex items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="text-[10px] text-white/25 font-mono mb-1 truncate">{key}</div>
                            <input className="input text-[11px]" value={val} onChange={e => setEdits(prev => ({ ...prev, [key]: e.target.value }))}/>
                          </div>
                          {dirty && (
                            <button onClick={() => handleSave(key, edits[key])} disabled={saving === key}
                              className="btn-primary text-[11px] px-3 py-1.5 flex-shrink-0 mt-4">
                              {saving === key ? '…' : t('common.save')}
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
