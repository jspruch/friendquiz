import { useEffect, useRef, useState } from 'react'
import { useSaveTracker } from '@/editor/autosave'

export const ENTRY_SAVE_DELAY_MS = 3000

export function useBatchedSave(): () => void {
  const tracker = useSaveTracker()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      void tracker.flushAll()
    }, ENTRY_SAVE_DELAY_MS)
  }
}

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

export function nextCell(
  row: number,
  col: number,
  rows: number,
  cols: number,
): { row: number; col: number } | null {
  if (col + 1 < cols) return { row, col: col + 1 }
  return row + 1 < rows ? { row: row + 1, col: 0 } : null
}

export function focusCell(root: HTMLElement | null, row: number, col: number) {
  const input = root?.querySelector<HTMLInputElement>(`[data-row="${row}"][data-col="${col}"]`)
  if (!input) return
  input.focus()
  input.select()
}

export function useShow(onShow: () => Promise<void>) {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)

  async function show() {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await onShow()
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { busy, show }
}
