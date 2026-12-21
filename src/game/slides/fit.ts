export function fitSize(fits: (size: number) => boolean, max: number, min: number): number {
  let high = Math.floor(max)
  let low = Math.ceil(min)
  if (fits(high)) return high
  if (!fits(low)) return low
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle
  }
  return low
}
