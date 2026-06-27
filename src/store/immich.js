import { create } from 'zustand'

export const useImmichStore = create((set, get) => ({
  url:    localStorage.getItem('immich_url')     || '',
  apiKey: localStorage.getItem('immich_api_key') || '',

  setUrl: (url) => {
    const clean = url.replace(/\/$/, '')
    localStorage.setItem('immich_url', clean)
    set({ url: clean })
  },

  setApiKey: (key) => {
    localStorage.setItem('immich_api_key', key)
    set({ apiKey: key })
  },

  clear: () => {
    localStorage.removeItem('immich_url')
    localStorage.removeItem('immich_api_key')
    set({ url: '', apiKey: '' })
  },

  isConfigured: () => !!(get().url && get().apiKey),
}))
