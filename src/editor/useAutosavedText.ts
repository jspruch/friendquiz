import { useState, type ChangeEvent } from 'react'
import { useAutosave } from './autosave'

export function useAutosavedText(value: string, onSave: (value: string) => Promise<void>) {
  const [text, setText] = useState(value)
  const [known, setKnown] = useState(value)

  if (value !== known) {
    setKnown(value)
    if (text.trim() === known.trim()) setText(value)
  }

  const { flush } = useAutosave(text.trim(), onSave)

  return {
    value: text,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setText(event.target.value),
    onBlur: () => {
      void flush()
    },
  }
}
