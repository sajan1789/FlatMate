/** Escapes % _ \ so user text is matched literally inside a SQL LIKE pattern, and trims/limits it. */
export const escapeLike = (text) => String(text).trim().slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`)

/** PostgREST filter values break on , ( ) : so those are replaced with spaces. */
export const searchPattern = (text) => {
  const clean = escapeLike(String(text).replace(/[,()]/g, ' ').replace(/\s+/g, ' '))
  return clean ? `%${clean}%` : null
}
