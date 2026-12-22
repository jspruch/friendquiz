import { useRef, useState, type RefObject } from 'react'
import { useSaveTracker } from '@/editor/autosave'

export function parsePoints(input: string): number | null | 'invalid' {
  const trimmed = input.trim()
  if (trimmed === '') return null
  return /^[0-5]$/.test(trimmed) ? Number(trimmed) : 'invalid'
}

export function cellTarget(
  key: string,
  row: number,
  col: number,
  rows: number,
  cols: number,
): { row: number; col: number } | null {
  if (key === 'ArrowUp') return row > 0 ? { row: row - 1, col } : null
  if (key === 'ArrowDown') return row + 1 < rows ? { row: row + 1, col } : null
  if (key === 'ArrowLeft') return col > 0 ? { row, col: col - 1 } : null
  if (key === 'ArrowRight') return col + 1 < cols ? { row, col: col + 1 } : null
  if (key === 'Enter') {
    if (row + 1 < rows) return { row: row + 1, col }
    return col + 1 < cols ? { row: 0, col: col + 1 } : null
  }
  return null
}

export function focusCell(root: HTMLElement | null, row: number, col: number) {
  const input = root?.querySelector<HTMLInputElement>(`[data-row="${row}"][data-col="${col}"]`)
  if (!input) return
  input.focus()
  input.select()
}

export function useShow(onShow: () => Promise<void>, root: RefObject<HTMLElement | null>) {
  const tracker = useSaveTracker()
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function show() {
    if (running.current) return
    const invalid = root.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
    if (invalid) {
      invalid.focus()
      invalid.select()
      return
    }
    running.current = true
    setBusy(true)
    setFailed(false)
    try {
      await tracker.flushAll()
      if (tracker.getState() === 'failed') return
      await onShow()
    } catch {
      setFailed(true)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { busy, failed, show }
}
