export const CATEGORIES_PER_ROUND = 3
export const MAX_TIE_BREAKERS = 3

export function firstCategoryOf(round: number): number {
  return (round - 1) * CATEGORIES_PER_ROUND + 1
}

export const LAST_ROUND_FIRST_CATEGORY = firstCategoryOf(3)
