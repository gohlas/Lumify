function send(payload) {
  try {
    fetch('/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, ts: new Date().toISOString() }),
    }).catch(() => {}) // fire-and-forget, never block the app
  } catch {}
}

export function logError(context, error, extra = {}) {
  const payload = {
    level:   'error',
    context,
    message: error?.message || String(error),
    status:  error?.response?.status,
    url:     error?.config?.url || error?.request?.responseURL,
    apiBody: error?.response?.data,
    ...extra,
  }
  Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k])
  console.error(`[${context}]`, payload)
  send(payload)
}

export function logWarn(context, message, extra = {}) {
  const payload = { level: 'warn', context, message, ...extra }
  Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k])
  console.warn(`[${context}]`, payload)
  send(payload)
}

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    logError('unhandledrejection', event.reason)
  })
  window.addEventListener('error', (event) => {
    logError('window.onerror', event.error || event.message, {
      source: event.filename,
      line:   event.lineno,
    })
  })
}
