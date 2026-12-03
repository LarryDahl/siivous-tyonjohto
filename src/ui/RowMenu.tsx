import { useEffect, useState } from 'react'

interface Props {
  cleanerName: string
  alreadyAbsent: boolean
  onMarkAbsent: () => void
  onMarkAbsentWeek: () => void
  onCancelAbsence: () => void
  onShowInfo: () => void
}

/** Siivoojan nimi, jonka klikkaus avaa toimintovalikon. */
export function RowMenu({
  cleanerName,
  alreadyAbsent,
  onMarkAbsent,
  onMarkAbsentWeek,
  onCancelAbsence,
  onShowInfo,
}: Props) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const item = (label: string, action: () => void, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        setOpen(false)
        action()
      }}
      className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white"
    >
      {label}
    </button>
  )

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Toiminnot: ${cleanerName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded px-1 -mx-1 text-sm font-semibold text-slate-900 hover:bg-slate-100"
      >
        {cleanerName} <span className="text-slate-400">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute left-0 top-7 z-30 w-72 rounded-md border border-slate-200 bg-white py-1 shadow-lg"
          >
            {item('Näytä työntekijän tiedot', onShowInfo)}
            <div className="my-1 border-t border-slate-100" />
            {item(
              alreadyAbsent ? 'Poissa tällä päivällä' : 'Merkitse poissaolevaksi tälle päivälle',
              onMarkAbsent,
              alreadyAbsent,
            )}
            {item('Merkitse poissaolevaksi koko viikoksi (ma–pe)', onMarkAbsentWeek)}
            {item('Peru poissaolo tältä päivältä', onCancelAbsence, !alreadyAbsent)}
          </div>
        </>
      )}
    </div>
  )
}
