import { categoryIndex } from '@/editor/category-colors'

export function categoryColor(position: number) {
  return `var(--color-category-${categoryIndex(position) + 1})`
}

export function teamColor(color: number) {
  return `var(--color-team-${(((color % 6) + 6) % 6) + 1})`
}

const numberFormat = new Intl.NumberFormat('pl-PL', {
  useGrouping: 'always',
  maximumFractionDigits: 6,
})

export function formatNumber(value: number) {
  return numberFormat.format(value)
}

export function roundOf(position: number) {
  return Math.min(3, Math.max(1, Math.ceil(position / 3)))
}

export function categoryTitle(position: number, name: string) {
  return name.trim() === '' ? `Kategoria ${position}` : name
}
