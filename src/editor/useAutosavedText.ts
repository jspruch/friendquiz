import type { ChangeEvent } from 'react'
import { useAutosavedValue } from './autosave'

function sameTrimmed(a: string, b: string) {
  return a.trim() === b.trim()
}

export function useAutosavedText(
  key: string,
  cached: string,
  onSave: (value: string) => Promise<void>,
) {
  const { value, setValue, flush } = useAutosavedValue(
    key,
    cached,
    (text) => onSave(text.trim()),
    { equals: sameTrimmed },
  )

  return {
    value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValue(event.target.value),
    onBlur: () => {
      void flush()
    },
  }
}
