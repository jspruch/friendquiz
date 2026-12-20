export const categoryBadgeClasses = [
  'bg-category-1',
  'bg-category-2',
  'bg-category-3',
  'bg-category-4',
  'bg-category-5',
  'bg-category-6',
  'bg-category-7',
  'bg-category-8',
  'bg-category-9',
]

export const categoryBarClasses = [
  'border-l-category-1',
  'border-l-category-2',
  'border-l-category-3',
  'border-l-category-4',
  'border-l-category-5',
  'border-l-category-6',
  'border-l-category-7',
  'border-l-category-8',
  'border-l-category-9',
]

export function categoryIndex(position: number) {
  return (((position - 1) % 9) + 9) % 9
}
