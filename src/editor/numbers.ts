export function parseNumber(input: string): number | null {
  const compact = input.replace(/[\s\u00a0]/g, '')
  if (!/^-?\d+([.,]\d+)?$/.test(compact)) return null
  const value = Number(compact.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

export function formatNumber(value: number): string {
  return String(value).replace('.', ',')
}
