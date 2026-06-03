import { useState, useRef, useEffect } from 'react'
import clsx from 'clsx'

/**
 * A dropdown that supports:
 *  - Search filtering
 *  - Single or multi select
 *  - "+ Create 'xyz'" option when no match found
 *  - Calls onCreateOption(inputValue) → should return the new option { value, label }
 *
 * Props:
 *   options:         [{ value, label }]
 *   value:           string | string[]  (single or multi)
 *   onChange:        (value) => void
 *   onCreateOption:  async (inputValue) => { value, label }
 *   multi:           boolean
 *   placeholder:     string
 *   loading:         boolean
 */
export default function CreatableSelect({
  options = [],
  value,
  onChange,
  onCreateOption,
  multi = false,
  placeholder = 'Select or type to create…',
  loading = false,
}) {
  const [open,    setOpen]    = useState(false)
  const [search,  setSearch]  = useState('')
  const [creating,setCreating]= useState(false)
  const inputRef = useRef(null)
  const wrapRef  = useRef(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Normalise value to array for easier handling
  const selected = multi
    ? (Array.isArray(value) ? value : (value ? [value] : []))
    : (value ? [value] : [])

  const filtered = options.filter(o =>
    o.label.toLowerCase().includes(search.toLowerCase()) &&
    !selected.includes(o.value)
  )

  const exactMatch = options.some(o => o.label.toLowerCase() === search.toLowerCase())
  const showCreate = search.trim().length > 0 && !exactMatch && !!onCreateOption

  const select = (val) => {
    if (multi) {
      onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val])
    } else {
      onChange(val)
      setOpen(false)
      setSearch('')
    }
  }

  const remove = (val) => {
    if (multi) onChange(selected.filter(v => v !== val))
    else onChange('')
  }

  const handleCreate = async () => {
    if (!search.trim() || creating) return
    setCreating(true)
    try {
      const newOpt = await onCreateOption(search.trim())
      if (newOpt) select(newOpt.value)
      setSearch('')
    } finally {
      setCreating(false)
    }
  }

  const getLabel = (val) => options.find(o => o.value === val)?.label || val

  return (
    <div ref={wrapRef} className="relative">
      {/* Trigger / input area */}
      <div
        className={clsx(
          'input min-h-[38px] flex flex-wrap gap-1 items-center cursor-text',
          open && 'border-accent/50 ring-1 ring-accent/20'
        )}
        onClick={() => { setOpen(true); inputRef.current?.focus() }}
      >
        {/* Selected pills */}
        {selected.map(val => (
          <span key={val} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 text-accent text-xs font-medium">
            {getLabel(val)}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); remove(val) }}
              className="hover:text-white transition-colors leading-none"
            >×</button>
          </span>
        ))}

        {/* Search input */}
        {(multi || selected.length === 0) && (
          <input
            ref={inputRef}
            className="flex-1 min-w-[80px] bg-transparent outline-none text-sm placeholder-gray-500"
            placeholder={selected.length === 0 ? placeholder : 'Add more…'}
            value={search}
            onChange={e => { setSearch(e.target.value); setOpen(true) }}
            onFocus={() => setOpen(true)}
            onKeyDown={e => {
              if (e.key === 'Enter' && showCreate) { e.preventDefault(); handleCreate() }
              if (e.key === 'Escape') { setOpen(false); setSearch('') }
              if (e.key === 'Backspace' && !search && selected.length > 0) {
                remove(selected[selected.length - 1])
              }
            }}
          />
        )}

        {/* Chevron */}
        {!multi && selected.length > 0 && (
          <div className="flex items-center gap-1 ml-auto">
            <button type="button" onClick={(e) => { e.stopPropagation(); remove(selected[0]); setOpen(true) }}
              className="text-gray-500 hover:text-white text-xs">×</button>
          </div>
        )}
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-bg2 border border-white/[0.12] rounded-xl shadow-xl overflow-hidden">
          <div className="max-h-52 overflow-y-auto">
            {loading ? (
              <div className="px-3 py-3 text-xs text-gray-500 text-center">Loading…</div>
            ) : (
              <>
                {filtered.length === 0 && !showCreate && (
                  <div className="px-3 py-3 text-xs text-gray-500 text-center">
                    {search ? 'No matches found' : 'No options available'}
                  </div>
                )}

                {filtered.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm hover:bg-white/[0.06] text-gray-200 hover:text-white transition-colors flex items-center gap-2"
                    onClick={() => select(opt.value)}
                  >
                    {multi && selected.includes(opt.value) && (
                      <span className="text-accent text-xs">✓</span>
                    )}
                    {opt.label}
                  </button>
                ))}

                {/* Inline create option */}
                {showCreate && (
                  <button
                    type="button"
                    className="w-full text-left px-3 py-2 text-sm text-accent hover:bg-accent/10 transition-colors flex items-center gap-2 border-t border-white/[0.07]"
                    onClick={handleCreate}
                    disabled={creating}
                  >
                    <span className="font-bold">+</span>
                    {creating ? `Creating "${search.trim()}"…` : `Create "${search.trim()}"`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
