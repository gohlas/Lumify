const KEY      = 'lumify-desc-cache'
const MAX_ITEMS = 150

export const readDescCache = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || [] }
  catch { return [] }
}

export const addToDescCache = (description) => {
  if (!description?.trim()) return
  const desc  = description.trim()
  const cache = readDescCache().filter(d => d !== desc)
  cache.unshift(desc)
  localStorage.setItem(KEY, JSON.stringify(cache.slice(0, MAX_ITEMS)))
}

export const batchAddToDescCache = (descriptions) => {
  const unique = [...new Set(descriptions.map(d => d?.trim()).filter(Boolean))]
  if (!unique.length) return
  let cache = readDescCache()
  unique.forEach(desc => { cache = cache.filter(d => d !== desc) })
  // unique[0] = newest (first in API result), ends up at front
  localStorage.setItem(KEY, JSON.stringify([...unique, ...cache].slice(0, MAX_ITEMS)))
}
