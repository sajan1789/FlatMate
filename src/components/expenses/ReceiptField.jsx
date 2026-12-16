import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Paperclip, Trash2 } from 'lucide-react'
import Button from '../common/Button'
import { useReceiptUrl } from '../../hooks/useReport'
import { RECEIPT_ACCEPT, validateReceipt } from '../../utils/receipt'

/**
 * Optional receipt photo. `value` = { file, remove }. The chosen file is checked
 * here (type, size, real image header) and again by the storage bucket.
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

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-slate-700">Receipt <span className="font-normal text-slate-500">(optional, JPEG/PNG/WebP up to 5 MB)</span></p>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} id="receipt-input" type="file" accept={RECEIPT_ACCEPT} onChange={pick} disabled={disabled} className="sr-only" />
        <label htmlFor="receipt-input" className="inline-flex h-11 cursor-pointer sm:h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus-within:ring-2">
          <ImagePlus className="size-4" aria-hidden />{value.file || showExisting ? 'Replace image' : 'Choose image'}
        </label>
        {(value.file || showExisting) && <Button variant="ghost" size="sm" icon={Trash2} onClick={clear} disabled={disabled}>Remove</Button>}
        {value.file && <span className="min-w-0 truncate text-sm text-slate-600"><Paperclip className="mr-1 inline size-4" aria-hidden />{value.file.name}</span>}
      </div>
      {preview && <img src={preview} alt="Selected receipt preview" className="mt-3 max-h-48 rounded-xl border border-slate-200 object-contain" />}
      {showExisting && (
        <div className="mt-3">
          {existing.data
            ? <a href={existing.data} target="_blank" rel="noreferrer noopener"><img src={existing.data} alt="Current receipt" className="max-h-48 rounded-xl border border-slate-200 object-contain" /></a>
            : <p className="text-sm text-slate-500">{existing.isError ? 'Couldn’t load the current receipt.' : 'Loading current receipt…'}</p>}
        </div>
      )}
      {value.remove && existingPath && <p className="mt-2 text-sm text-slate-500">The current receipt will be removed when you save.</p>}
      {error && <p role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
