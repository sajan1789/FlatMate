import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { useReceiptUrl } from '../../hooks/useReport'
import { RECEIPT_ACCEPT, validateReceipt } from '../../utils/receipt'

/**
 * Optional receipt photo, compact: one button plus a small thumbnail (tap it to open the full image).
 * `value` = { file, remove }. The chosen file is checked here (type, size, real image header) and again by the storage bucket.
 */
export default function ReceiptField({ value, onChange, existingPath, disabled }) {
  const input = useRef(null)
  const [error, setError] = useState(null)
  const existing = useReceiptUrl(existingPath && !value.remove && !value.file ? existingPath : null)

  const preview = useMemo(() => (value.file ? URL.createObjectURL(value.file) : null), [value.file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pick = async (event) => {
    const file = event.target.files?.[0] ?? null
    const problem = await validateReceipt(file)
    setError(problem)
    if (problem) { event.target.value = ''; onChange({ ...value, file: null }); return }
    onChange({ file, remove: false })
  }
  const clear = () => { if (input.current) input.current.value = ''; setError(null); onChange({ file: null, remove: Boolean(existingPath) }) }
  const showExisting = existingPath && !value.remove && !value.file
  const thumb = preview ?? (showExisting ? existing.data : null)
  const has = Boolean(value.file || showExisting)

  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium text-slate-700 max-sm:sr-only">
        Receipt <span className="font-normal text-slate-500">(optional)</span>
      </p>
      <div className="relative flex items-center gap-2">
        <input ref={input} id="receipt-input" type="file" accept={RECEIPT_ACCEPT} onChange={pick} disabled={disabled} className="peer sr-only" />
        {has ? (
          <>
            {thumb
              ? <a href={thumb} target="_blank" rel="noreferrer noopener" className="shrink-0" aria-label="Open the receipt image">
                <img src={thumb} alt="" className="size-11 rounded-lg border border-slate-200 object-cover sm:size-10" />
              </a>
              : <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500 sm:size-10">{existing.isError ? '!' : '…'}</span>}
            <label htmlFor="receipt-input" className="flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl px-2 text-sm font-medium text-brand-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 sm:h-10">
              Replace
            </label>
            <button type="button" onClick={clear} disabled={disabled} aria-label="Remove the receipt"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-700 sm:size-10">
              <X className="size-5" aria-hidden />
            </button>
          </>
        ) : (
          <label htmlFor="receipt-input" className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 sm:h-10 sm:w-auto sm:justify-start">
            <ImagePlus className="size-4 shrink-0" aria-hidden /><span className="truncate">Add receipt</span>
          </label>
        )}
      </div>
      {value.remove && existingPath && <p className="mt-1 text-xs text-slate-500">Removed when you save.</p>}
      {existing.isError && <p className="mt-1 text-xs text-slate-500">Couldn’t load the current receipt.</p>}
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
      <p className="sr-only">JPEG, PNG or WebP, up to 5 MB.</p>
    </div>
  )
}
