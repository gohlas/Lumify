import { create } from 'zustand'
import { setDefaultSymbol } from '../utils'
// Direct import — no dynamic import() which can fail in some bundler setups
import { getCurrencies } from '../api/firefly'

export const useCurrencyStore = create((set, get) => ({
  symbol:  null,
  code:    null,
  loading: false,

  init: async () => {
    if (get().symbol || get().loading) return
    set({ loading: true })
    try {
      const res  = await getCurrencies()
      const list = res.data || []
      const def  = list.find(c => c.attributes?.default) || list[0]
      const sym  = def?.attributes?.symbol || 'kr'
      const code = def?.attributes?.code   || 'NOK'
      setDefaultSymbol(sym)
      set({ symbol: sym, code, loading: false })
    } catch {
      setDefaultSymbol('kr')
      set({ symbol: 'kr', code: 'NOK', loading: false })
    }
  },
}))
