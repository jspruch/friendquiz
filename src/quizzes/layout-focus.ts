import { useEffect, useRef } from 'react'

type Place = { scope: string; label: string; element: HTMLElement }

const FIELDS = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]), [contenteditable="true"]'

function ownText(label: Element) {
  return Array.from(label.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? '')
    .join('')
    .trim()
}

function isField(target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && target.matches(FIELDS)
}

function scopeOf(field: HTMLElement) {
  return field.closest('section')?.querySelector('h2')?.textContent ?? ''
}

function labelOf(field: HTMLElement) {
  const own =
    field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.labels?.[0] : undefined
  const text = field.getAttribute('aria-label') ?? (own ? ownText(own) : '')
  return /nazwa/i.test(text) && /kategori/i.test(text) ? 'category-name' : text
}

export function questionNumberOf(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return null
  const match = /^Pytanie (\d+)$/.exec(scopeOf(target))
  return match ? Number(match[1]) : null
}

export function useKeepFocusAcrossLayouts(wide: boolean, onQuestion: (number: number) => void) {
  const place = useRef<Place | null>(null)
  const previous = useRef(wide)
  const report = useRef(onQuestion)

  useEffect(() => {
    report.current = onQuestion
  })

  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      const target = event.target
      if (!isField(target)) {
        place.current = null
        return
      }
      place.current = { scope: scopeOf(target), label: labelOf(target), element: target }
      const number = questionNumberOf(target)
      if (number !== null) report.current(number)
    }
    function onFocusOut(event: FocusEvent) {
      const target = event.target
      setTimeout(() => {
        if (place.current?.element === target && target instanceof Node && target.isConnected) {
          place.current = null
        }
      }, 0)
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  useEffect(() => {
    if (previous.current === wide) return
    previous.current = wide
    const remembered = place.current
    if (!remembered) return
    const found = Array.from(document.querySelectorAll<HTMLElement>(FIELDS)).find(
      (field) => scopeOf(field) === remembered.scope && labelOf(field) === remembered.label,
    )
    found?.focus()
  }, [wide])
}
