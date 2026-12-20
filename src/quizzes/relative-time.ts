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
  if (days === 1) return 'wczoraj'
  if (days >= 60) return `${Math.floor(days / 30)} mies. temu`
  if (days >= 30) return 'miesiąc temu'
  if (days >= 14) return `${Math.floor(days / 7)} tyg. temu`
  if (days >= 7) return 'tydzień temu'
  if (days >= 2) return `${days} dni temu`
  if (elapsed < hour) return formatter.format(-Math.floor(elapsed / minute), 'minute')
  return formatter.format(-Math.floor(elapsed / hour), 'hour')
}
