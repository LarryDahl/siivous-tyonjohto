import { useEffect, useState } from 'react'

interface Props {
  cleanerName: string
  alreadyAbsent: boolean
  onMarkAbsent: () => void
}

/** Siivoojan rivin toimintovalikko. */
export function RowMenu({ cleanerName, alreadyAbsent, onMarkAbsent }: Props) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Toiminnot: ${cleanerName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 w-8 items-center justify-center rounded-md text-lg leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        ⋯
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 top-9 z-30 w-64 rounded-md border border-slate-200 bg-white py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              disabled={alreadyAbsent}
              onClick={() => {
                setOpen(false)
                onMarkAbsent()
              }}
              className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white"
            >
              {alreadyAbsent ? 'Poissa tällä päivällä' : 'Merkitse poissaolevaksi tälle päivälle'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
