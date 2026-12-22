import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 768px)'

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => undefined
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function read() {
  return typeof window.matchMedia === 'function' ? window.matchMedia(QUERY).matches : true
}

export function useWideScreen() {
  return useSyncExternalStore(subscribe, read, () => true)
}
