const formatter = new Intl.RelativeTimeFormat('pl', {
  numeric: 'auto',
  style: 'short',
})

const justNow = 'przed chwilą'
const minute = 60_000
const hour = 60 * minute

function calendarDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

export function relativeTime(iso: string, now: Date): string {
  const then = new Date(iso)
  const elapsed = now.getTime() - then.getTime()
  if (elapsed < minute) return justNow
  const days = Math.round((calendarDay(now) - calendarDay(then)) / 86_400_000)
  if (days >= 1) return formatter.format(-days, 'day')
  if (elapsed < hour) return formatter.format(-Math.floor(elapsed / minute), 'minute')
  return formatter.format(-Math.floor(elapsed / hour), 'hour')
}
