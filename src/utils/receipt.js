/** Receipt file rules. Mirrors the storage bucket (5 MB; JPEG, PNG, WebP); the bucket enforces them again. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const RECEIPT_ACCEPT = Object.keys(RECEIPT_TYPES).join(',')

/** Looks at the first bytes so a renamed file (e.g. a .exe called photo.jpg) is rejected. */
export function sniffImageType(bytes) {
  const b = bytes
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png'
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return null
}

/** Returns an error message, or null if the file is acceptable. Reads the file header. */
export async function validateReceipt(file) {
  if (!file) return null
  if (!(file.type in RECEIPT_TYPES)) return 'Receipts must be JPEG, PNG or WebP images.'
  if (file.size === 0) return 'That file is empty.'
  if (file.size > RECEIPT_MAX_BYTES) return 'That image is larger than 5 MB.'
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (sniffImageType(head) !== file.type) return 'That file doesn’t look like a real image of that type.'
  return null
}

/** `<flatId>/<random>.<ext>`: the first segment is what the storage policy checks. */
export const receiptPathFor = (flatId, mimeType, id = crypto.randomUUID()) => `${flatId}/${id}.${RECEIPT_TYPES[mimeType]}`
