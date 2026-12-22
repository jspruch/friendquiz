export function normalizeCode(code: string): string {
  return code.replace(/\s+/g, '').toUpperCase()
}
