const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/
const WATCH_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const MAX_SECONDS = 99 * 3600 + 59 * 60 + 59

export function youTubeId(input: string): string | null {
  const text = input.trim()
  if (text === '') return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username !== '' || url.password !== '' || url.port !== '') return null
  if (WATCH_HOSTS.has(url.hostname)) {
    if (url.pathname !== '/watch') return null
    const value = url.searchParams.get('v')
    return value !== null && ID_PATTERN.test(value) ? value : null
  }
  if (url.hostname === 'youtu.be') {
    const match = /^\/([^/]+)\/?$/.exec(url.pathname)
    return match && ID_PATTERN.test(match[1]) ? match[1] : null
  }
  return null
}

export function canonicalYouTubeUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`
}

export function parseTime(input: string): number | null {
  const parts = /^(.+?)(?:[.,](\d))?$/.exec(input.trim())
  if (!parts) return null
  const whole = wholeSeconds(parts[1])
  if (whole === null) return null
  return (whole * 10 + Number(parts[2] ?? 0)) / 10
}

function wholeSeconds(text: string): number | null {
  let seconds: number
  let match: RegExpExecArray | null
  if (/^\d{1,7}$/.test(text)) {
    seconds = Number(text)
  } else if ((match = /^(\d{1,4}):([0-5]\d)$/.exec(text))) {
    seconds = Number(match[1]) * 60 + Number(match[2])
  } else if ((match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(text))) {
    seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
  } else {
    return null
  }
  return seconds <= MAX_SECONDS ? seconds : null
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
  return `${minutes}:${rest}`
}

export function formatClipTime(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10))
  const tenth = tenths % 10
  const whole = formatTime((tenths - tenth) / 10)
  return tenth === 0 ? whole : `${whole}.${tenth}`
}

export function formatSpan(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10))
  return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1)
}
