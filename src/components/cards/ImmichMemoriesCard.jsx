import { useState, useEffect, useRef } from 'react'
import DashboardCard from './DashboardCard'
import Icon from '../Icon'
import { useImmichStore } from '../../store/immich'
import { getImmichMemories, fetchImmichThumbnail } from '../../api/immich'
import dayjs from 'dayjs'
import clsx from 'clsx'

export default function ImmichMemoriesCard() {
  const { url, apiKey, isConfigured } = useImmichStore()
  const configured = isConfigured()

  const [memories, setMemories] = useState([])
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState(null)
  const [cursor,   setCursor]   = useState({ mem: 0, photo: 0 })
  const [thumbUrl, setThumbUrl] = useState(null)
  const blobCache = useRef({})

  // Load memories when config changes
  useEffect(() => {
    if (!configured) { setMemories([]); setError(null); return }
    setLoading(true)
    setError(null)
    getImmichMemories(url, apiKey)
      .then(data => {
        const mems = Array.isArray(data) ? data.filter(m => m.assets?.length > 0) : []
        setMemories(mems)
        setCursor({ mem: 0, photo: 0 })
      })
      .catch(e => {
        const msg = e.response?.data?.message || e.response?.data?.error || e.message || 'Failed to load'
        setError(msg)
      })
      .finally(() => setLoading(false))
  }, [url, apiKey, configured])

  const mem    = memories[cursor.mem]
  const assets = mem?.assets || []
  const asset  = assets[cursor.photo]

  // Fetch thumbnail for the current asset
  useEffect(() => {
    if (!asset?.id || !configured) { setThumbUrl(null); return }

    if (blobCache.current[asset.id]) {
      setThumbUrl(blobCache.current[asset.id])
      return
    }

    setThumbUrl(null)
    const ctrl = new AbortController()
    fetchImmichThumbnail(url, apiKey, asset.id, ctrl.signal)
      .then(blobUrl => {
        blobCache.current[asset.id] = blobUrl
        setThumbUrl(blobUrl)
      })
      .catch(() => {}) // aborted or network error — show placeholder
    return () => ctrl.abort()
  }, [asset?.id, url, apiKey, configured])

  // Revoke all blob URLs on unmount
  useEffect(() => {
    const cache = blobCache.current
    return () => { Object.values(cache).forEach(u => URL.revokeObjectURL(u)) }
  }, [])

  const totalPhotos = memories.reduce((s, m) => s + (m.assets?.length || 0), 0)
  const flatIdx     = memories.slice(0, cursor.mem).reduce((s, m) => s + (m.assets?.length || 0), 0) + cursor.photo + 1

  const isFirst = cursor.mem === 0 && cursor.photo === 0
  const isLast  = cursor.mem === memories.length - 1 && cursor.photo === assets.length - 1

  const prevPhoto = () => {
    if (cursor.photo > 0) {
      setCursor(c => ({ ...c, photo: c.photo - 1 }))
    } else if (cursor.mem > 0) {
      const newMem = cursor.mem - 1
      setCursor({ mem: newMem, photo: (memories[newMem]?.assets?.length || 1) - 1 })
    }
  }

  const nextPhoto = () => {
    if (cursor.photo < assets.length - 1) {
      setCursor(c => ({ ...c, photo: c.photo + 1 }))
    } else if (cursor.mem < memories.length - 1) {
      setCursor(c => ({ mem: c.mem + 1, photo: 0 }))
    }
  }

  // Year from memory.data.year (Immich v1.x) or fallback to parsing memoryAt
  const year     = mem?.data?.year || (mem?.memoryAt ? dayjs(mem.memoryAt).year() : null)
  const yearsAgo = year ? dayjs().year() - year : null

  const headerRight = !loading && totalPhotos > 0
    ? <span className="text-[10px] text-white/25">{totalPhotos} photo{totalPhotos !== 1 ? 's' : ''}</span>
    : null

  // ── Not configured ────────────────────────────────────────────
  if (!configured) {
    return (
      <DashboardCard id="immich_memories" title="Memories" icon="photo">
        <div className="flex flex-col items-center justify-center py-10 gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
            <Icon name="photo" size={22} className="text-white/20"/>
          </div>
          <p className="text-[11px] text-white/25 text-center leading-relaxed max-w-[220px]">
            Connect your Immich server to see memories from this day in past years.
          </p>
          <a href="/options" className="text-[11px] text-accent/70 hover:text-accent transition-colors">
            Configure in Options →
          </a>
        </div>
      </DashboardCard>
    )
  }

  return (
    <DashboardCard id="immich_memories" title="Memories" icon="photo" headerRight={headerRight}>

      {/* Loading skeleton */}
      {loading && (
        <div className="h-72 rounded-xl bg-white/[0.05] animate-pulse"/>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-danger/[0.06] border border-danger/15">
          <Icon name="alert" size={13} className="text-danger/60 flex-shrink-0 mt-0.5"/>
          <div>
            <div className="text-[12px] text-danger/70 font-medium">Connection failed</div>
            <div className="text-[11px] text-danger/50 mt-0.5 break-all">{error}</div>
          </div>
        </div>
      )}

      {/* No memories */}
      {!loading && !error && memories.length === 0 && (
        <div className="h-48 flex flex-col items-center justify-center gap-2 text-white/15">
          <Icon name="photo" size={24} className="opacity-30"/>
          <span className="text-[11px]">No memories for today</span>
        </div>
      )}

      {/* Photo carousel */}
      {!loading && !error && memories.length > 0 && (
        <div>
          {/* Photo frame */}
          <div className="relative rounded-xl overflow-hidden bg-white/[0.03]" style={{ height: 280 }}>

            {/* Year + "ago" badge */}
            {year && (
              <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm">
                <span className="text-[13px] font-semibold text-white/95">{year}</span>
                {yearsAgo && (
                  <span className="text-[10px] text-white/50">
                    · {yearsAgo} year{yearsAgo !== 1 ? 's' : ''} ago
                  </span>
                )}
              </div>
            )}

            {/* Photo counter */}
            {totalPhotos > 1 && (
              <div className="absolute top-3 right-3 z-10 px-2 py-1 rounded-full bg-black/55 backdrop-blur-sm text-[10px] text-white/55 tabular-nums">
                {flatIdx} / {totalPhotos}
              </div>
            )}

            {/* Image */}
            {thumbUrl ? (
              <img
                key={asset?.id}
                src={thumbUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-white/[0.03] animate-pulse"/>
            )}

            {/* Prev button */}
            {!isFirst && (
              <button onClick={prevPhoto}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-black/45 text-white/75 hover:bg-black/65 transition-all backdrop-blur-sm">
                <Icon name="chevleft" size={15}/>
              </button>
            )}

            {/* Next button */}
            {!isLast && (
              <button onClick={nextPhoto}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-black/45 text-white/75 hover:bg-black/65 transition-all backdrop-blur-sm">
                <Icon name="chevright" size={15}/>
              </button>
            )}
          </div>

          {/* Memory-year dots (one per memory group) */}
          {memories.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 mt-3">
              {memories.map((m, i) => (
                <button
                  key={m.id || i}
                  onClick={() => setCursor({ mem: i, photo: 0 })}
                  className={clsx(
                    'h-1 rounded-full transition-all',
                    i === cursor.mem ? 'bg-white/55 w-5' : 'bg-white/15 w-2 hover:bg-white/30'
                  )}
                />
              ))}
            </div>
          )}

          {/* Footer: filename + open link */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/[0.04]">
            <span className="text-[10px] text-white/20 truncate flex-1 mr-3">
              {asset?.originalFileName || ''}
            </span>
            {asset && (
              <a
                href={`${url}/photos/${asset.id}`}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] text-white/25 hover:text-accent transition-colors flex-shrink-0"
              >
                Open in Immich →
              </a>
            )}
          </div>
        </div>
      )}
    </DashboardCard>
  )
}
