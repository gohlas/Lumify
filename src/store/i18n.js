import { create } from 'zustand'
import defaultTranslations from '../../locales/en.json'

const DEFAULT_LANG = 'en'
const STORAGE_KEY  = 'lumify-lang'

export const useI18nStore = create((set, get) => ({
  lang:         localStorage.getItem(STORAGE_KEY) || DEFAULT_LANG,
  translations: defaultTranslations,
  langs:        [],

  async init() {
    const lang = get().lang
    await Promise.all([get()._loadIndex(), get()._loadLang(lang)])
  },

  async _loadIndex() {
    try {
      const res = await fetch('/locales/index.json')
      if (!res.ok) return
      set({ langs: await res.json() })
    } catch {}
  },

  async _loadLang(lang) {
    try {
      const res = await fetch(`/locales/${lang}.json`)
      if (!res.ok) throw new Error()
      set({ translations: await res.json(), lang })
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      if (lang !== DEFAULT_LANG) {
        set({ lang: DEFAULT_LANG, translations: defaultTranslations })
        localStorage.setItem(STORAGE_KEY, DEFAULT_LANG)
      }
    }
  },

  setLang(lang) {
    if (lang === DEFAULT_LANG) {
      set({ lang: DEFAULT_LANG, translations: defaultTranslations })
      localStorage.setItem(STORAGE_KEY, DEFAULT_LANG)
    } else {
      get()._loadLang(lang)
    }
  },
}))
