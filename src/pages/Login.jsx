import { useState, useEffect } from 'react'
import { useAuthStore } from '../store'
import Icon from '../components/Icon'
import { version as APP_VERSION } from '../../package.json'
import { useT } from '../utils/i18n'
import { getConfigStatus, verifyPassword, saveConfig } from '../api/config'
import axios from 'axios'
import clsx from 'clsx'

const GATE_PW_KEY = 'lumify_gate_pw'

function classifyError(e, url, t) {
  if (!e.response) {
    const code = e.code || ''
    const msg  = e.message || ''
    if (code === 'ECONNREFUSED')  return t('setup.errors.refused',   { url })
    if (code === 'ENOTFOUND')     return t('setup.errors.notFound',   { url })
    if (code === 'ETIMEDOUT' || code === 'ECONNABORTED') return t('setup.errors.timeout', { url })
    if (code === 'ERR_NETWORK' || msg.includes('Network Error')) return t('setup.errors.unreachable', { url })
    if (msg.includes('CORS') || msg.includes('cross-origin'))    return t('setup.errors.cors')
    return t('setup.errors.generic', { url })
  }
  const status = e.response.status
  if (status === 401) return t('setup.errors.invalidToken')
  if (status === 403) return t('setup.errors.accessDenied')
  if (status === 404) return t('setup.errors.notFound404', { url })
  if (status === 500) return t('setup.errors.serverError')
  return t('setup.errors.httpError', { status })
}

const LumifyLogo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="64" height="64">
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
)

function Shell({ children }) {
  const t = useT()
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4 relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 100% 50% at 50% -10%, rgba(201,168,76,0.1) 0%, transparent 100%)' }}
      />
      <div className="w-full max-w-[360px] relative z-10">
        <div className="flex flex-col items-center mb-10">
          <div className="mb-5"><LumifyLogo /></div>
          <div className="text-[22px] font-medium tracking-tight" style={{ color: '#c9a84c' }}>Lumify</div>
          <div className="text-[10px] text-white/25 uppercase tracking-[0.18em] mt-1.5">{t('setup.tagline')}</div>
        </div>
        <div
          className="rounded-2xl bg-white/[0.025] p-6 space-y-4"
          style={{ border: '1px solid rgba(201,168,76,0.12)' }}
        >
          {children}
        </div>
        <p className="text-center text-[10px] text-white/10 mt-5">v{APP_VERSION}</p>
      </div>
    </div>
  )
}

function RememberCheck({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer select-none text-[12px] text-white/45">
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="w-4 h-4 rounded accent-accent cursor-pointer"
      />
      {label}
    </label>
  )
}

function LoadingRow({ text }) {
  return (
    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/[0.05] text-white/35 text-[12px]">
      <div className="w-3 h-3 rounded-full border border-accent/40 border-t-accent animate-spin flex-shrink-0"/>
      {text}
    </div>
  )
}

function ErrorRow({ text }) {
  return (
    <div className="p-3 rounded-xl bg-danger/[0.06] border border-danger/15 text-danger/70 text-[12px] leading-relaxed whitespace-pre-line">
      <div className="flex items-start gap-2">
        <Icon name="alert" size={14} className="flex-shrink-0 mt-0.5 text-danger/50"/>
        <span>{text}</span>
      </div>
    </div>
  )
}

export default function Login() {
  const { setToken, setFireflyUrl, fireflyUrl, setGatePassed } = useAuthStore()
  const t = useT()

  const [step,    setStep]    = useState('loading') // loading | create | enter | creds
  const [error,   setError]   = useState('')
  const [loading, setLoading] = useState(false)

  // Password gate
  const [pw,         setPw]         = useState('')
  const [pwConfirm,  setPwConfirm]  = useState('')
  const [rememberPw, setRememberPw] = useState(true)

  // Credentials
  const [url,           setUrl]           = useState(fireflyUrl)
  const [token,         setTokenLocal]    = useState('')
  const [rememberCreds, setRememberCreds] = useState(true)
  const [showTokenHelp, setShowTokenHelp] = useState(false)

  const finishWithCreds = (server, tok) => {
    // Server-saved creds are the source of truth.
    if (server && tok) {
      setFireflyUrl(server)
      setToken(tok)
      setGatePassed(true)
      return
    }
    // Env-based auto-login when FIREFLY_URL + FIREFLY_TOKEN are both set on
    // the container — both must be present, otherwise stale localStorage from
    // a previous session would slip past the gate with a bad upstream URL.
    const envUrl   = window.__LUMIFY_ENV__?.fireflyUrl
    const envToken = window.__LUMIFY_ENV__?.fireflyToken
    if (envUrl && envToken) {
      setFireflyUrl(envUrl)
      setToken(envToken)
      setGatePassed(true)
      return
    }
    // Half-configured (password set, but no server/token). Send the user to
    // the creds step and clear any stale URL/token so the proxy isn't called
    // with leftovers from a previous setup.
    localStorage.removeItem('firefly_url')
    localStorage.removeItem('firefly_token')
    setFireflyUrl('')
    setToken('')
    if (server) setUrl(server)
    setStep('creds')
  }

  useEffect(() => {
    // Came from "change server" on logout — skip the gate, go straight to creds.
    const { serverChange, clearServerChange } = useAuthStore.getState()
    if (serverChange) {
      clearServerChange()
      setStep('creds')
      return
    }
    (async () => {
      try {
        const status = await getConfigStatus()
        if (!status.hasPassword) { setStep('create'); return }
        const remembered = localStorage.getItem(GATE_PW_KEY)
        if (remembered) {
          try {
            const r = await verifyPassword(remembered)
            if (r.ok) { finishWithCreds(r.server, r.token); return }
          } catch { /* fall through to manual entry */ }
          localStorage.removeItem(GATE_PW_KEY)
        }
        setStep('enter')
      } catch {
        // Config service unreachable — degrade gracefully.
        const existing = useAuthStore.getState().token
        if (existing) setGatePassed(true)
        else setStep('creds')
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleCreate = async () => {
    if (!pw)               return setError('Choose a password.')
    if (pw !== pwConfirm)  return setError('Passwords do not match.')
    setLoading(true); setError('')
    try {
      await saveConfig({ password: pw })
      if (rememberPw) localStorage.setItem(GATE_PW_KEY, pw)
      else            localStorage.removeItem(GATE_PW_KEY)
      setPwConfirm('')
      // If credentials already came from env/localStorage, skip the creds step.
      const existing = useAuthStore.getState().token
      if (existing) setGatePassed(true)
      else          setStep('creds')
    } catch {
      setError('Could not save the password. Is the config service running?')
    } finally { setLoading(false) }
  }

  const handleEnter = async () => {
    if (!pw) return setError('Enter your password.')
    setLoading(true); setError('')
    try {
      const r = await verifyPassword(pw)
      if (!r.ok) { setError('Incorrect password.'); setLoading(false); return }
      if (rememberPw) localStorage.setItem(GATE_PW_KEY, pw)
      else            localStorage.removeItem(GATE_PW_KEY)
      finishWithCreds(r.server, r.token)
    } catch {
      setError('Could not verify the password. Is the config service running?')
    } finally { setLoading(false) }
  }

  const handleConnect = async () => {
    if (!url.trim())   return setError(t('setup.errors.urlRequired'))
    if (!token.trim()) return setError(t('setup.errors.tokenRequired'))
    setLoading(true); setError('')
    try {
      const cleanUrl = url.trim().replace(/\/$/, '')
      await axios.get('/ff/api/v1/about', {
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          Accept: 'application/json',
          'X-Firefly-URL': cleanUrl,
        },
        timeout: 10000,
      })
      if (rememberCreds) {
        try { await saveConfig({ server: cleanUrl, token: token.trim() }) } catch { /* best effort */ }
      }
      setFireflyUrl(cleanUrl)
      setToken(token.trim())
      setGatePassed(true)
    } catch (e) {
      setError(classifyError(e, url.trim(), t))
    } finally { setLoading(false) }
  }

  // ── Render ────────────────────────────────────────────────────
  if (step === 'loading') {
    return <Shell><LoadingRow text="Loading…" /></Shell>
  }

  if (step === 'create' || step === 'enter') {
    const creating = step === 'create'
    const submit   = creating ? handleCreate : handleEnter
    return (
      <Shell>
        <div>
          <label className="label">{creating ? 'Create a password' : 'Password'}</label>
          <input
            type="password"
            className="input"
            value={pw}
            autoFocus
            onChange={e => { setPw(e.target.value); setError('') }}
            onKeyDown={e => e.key === 'Enter' && !creating && submit()}
            placeholder={creating ? 'Choose a password' : 'Enter your password'}
          />
          <p className="text-[10px] text-white/20 mt-1.5">
            {creating
              ? 'This password protects access to Lumify on this server.'
              : 'Enter the password you set when you first opened Lumify.'}
          </p>
        </div>

        {creating && (
          <div>
            <label className="label">Confirm password</label>
            <input
              type="password"
              className="input"
              value={pwConfirm}
              onChange={e => { setPwConfirm(e.target.value); setError('') }}
              onKeyDown={e => e.key === 'Enter' && submit()}
              placeholder="Re-enter the password"
            />
          </div>
        )}

        <RememberCheck
          checked={rememberPw}
          onChange={setRememberPw}
          label="Remember on this device"
        />

        {loading && <LoadingRow text={creating ? 'Saving…' : 'Verifying…'} />}
        {error && <ErrorRow text={error} />}

        <button className="btn-primary w-full" onClick={submit} disabled={loading}>
          {creating ? 'Create password' : 'Unlock'}
        </button>
      </Shell>
    )
  }

  // step === 'creds'
  return (
    <Shell>
      <div>
        <label className="label">{t('setup.fireflyUrl')}</label>
        <input
          className="input"
          value={url}
          onChange={e => { setUrl(e.target.value); setError('') }}
          onKeyDown={e => e.key === 'Enter' && handleConnect()}
          placeholder="http://localhost:6182"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="label mb-0">{t('setup.token')}</label>
          <button
            onClick={() => setShowTokenHelp(v => !v)}
            title={t('setup.howToGetTitle')}
            className={clsx(
              'flex items-center gap-1 text-[10px] transition-all px-1.5 py-0.5 rounded-md',
              showTokenHelp
                ? 'text-accent/80 bg-accent/10'
                : 'text-white/25 hover:text-white/50 hover:bg-white/[0.05]'
            )}
          >
            <Icon name="info" size={11}/>
            <span>{t('setup.howToGet')}</span>
          </button>
        </div>

        {showTokenHelp && (
          <div
            className="rounded-xl p-4 mb-3 space-y-3 text-[12px]"
            style={{ background: 'rgba(201,168,76,0.04)', border: '1px solid rgba(201,168,76,0.14)' }}
          >
            <p className="text-white/55 font-medium">{t('setup.howToGetTitle')}</p>
            <ol className="space-y-2.5 text-white/35 leading-relaxed">
              {[1,2,3,4,5].map(n => (
                <li key={n} className="flex gap-2.5">
                  <span className="flex-shrink-0 w-4 h-4 rounded-full bg-white/[0.06] text-white/35 text-[9px] font-medium flex items-center justify-center mt-0.5">{n}</span>
                  <span>{t(`setup.step${n}`)}</span>
                </li>
              ))}
            </ol>
            <div className="pt-2.5 border-t border-white/[0.05] text-[11px] text-white/20 leading-relaxed">
              {t('setup.tokenOnce')}
            </div>
          </div>
        )}

        <textarea
          className="input h-20 resize-none font-mono text-[11px] text-white/50"
          value={token}
          onChange={e => { setTokenLocal(e.target.value); setError('') }}
          placeholder={t('setup.tokenPlaceholder')}
        />
        <p className="text-[10px] text-white/20 mt-1.5">{t('setup.tokenNote')}</p>
      </div>

      <RememberCheck
        checked={rememberCreds}
        onChange={setRememberCreds}
        label="Remember server and token on this server"
      />

      {loading && <LoadingRow text={t('setup.connecting', { url })} />}
      {error && <ErrorRow text={error} />}

      <button className="btn-primary w-full" onClick={handleConnect} disabled={loading}>
        {loading ? t('setup.connecting', { url }) : t('setup.connect')}
      </button>
    </Shell>
  )
}
