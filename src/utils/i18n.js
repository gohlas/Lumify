import { useI18nStore } from '../store/i18n'

export function useT() {
  const translations = useI18nStore(s => s.translations)
  return function t(key, vars) {
    const str = key.split('.').reduce((o, k) => o?.[k], translations)
    if (str === undefined) return key
    if (!vars || typeof str !== 'string') return str
    return str.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`)
  }
}
