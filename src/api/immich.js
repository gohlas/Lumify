// Immich API client — all requests are routed through the /immich-api nginx proxy
// so CORS is never an issue. The frontend sets X-Immich-URL and x-api-key headers;
// nginx strips them from the outgoing request to Immich and forwards x-api-key.

import axios from 'axios'

const client = (immichUrl, apiKey) =>
  axios.create({
    baseURL: '/immich-api',
    headers: {
      'x-api-key':    apiKey,
      'X-Immich-URL': immichUrl.replace(/\/$/, ''),
    },
    timeout: 15000,
  })

// Returns MemoryResponseDto[] for today
export const getImmichMemories = (immichUrl, apiKey) =>
  client(immichUrl, apiKey).get('/memories').then(r => r.data)

// Pings the Immich server to verify URL + API key are correct
export const checkImmichConnection = async (immichUrl, apiKey) => {
  const c = client(immichUrl, apiKey)
  // /server/ping works on Immich v1.90+; fall back to /server-info/ping for older
  try {
    const r = await c.get('/server/ping')
    return r.data
  } catch (e) {
    if (e.response?.status === 404) {
      const r = await c.get('/server-info/ping')
      return r.data
    }
    throw e
  }
}

// Fetches a thumbnail as a Blob URL. Caller must revoke the URL when done.
export const fetchImmichThumbnail = async (immichUrl, apiKey, assetId, signal) => {
  const base = immichUrl.replace(/\/$/, '')
  const res = await fetch(`/immich-api/assets/${assetId}/thumbnail?size=preview`, {
    headers: {
      'x-api-key':    apiKey,
      'X-Immich-URL': base,
    },
    signal,
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return URL.createObjectURL(await res.blob())
}
