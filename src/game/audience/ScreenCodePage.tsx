import { useState, type FormEvent } from 'react'
import { normalizeCode } from './screen-code'

export function ScreenCodePage({ onSubmit }: { onSubmit: (code: string) => void }) {
  const [value, setValue] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const code = normalizeCode(value)
    if (code !== '') onSubmit(code)
  }

  return (
    <form
      onSubmit={submit}
      className="fixed inset-0 flex flex-col items-center justify-center gap-6 bg-brand-dark px-8 text-white"
    >
      <label htmlFor="game-code" className="text-3xl font-bold">
        Wpisz kod gry
      </label>
      <input
        id="game-code"
        autoFocus
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="w-[16rem] rounded-lg bg-white px-4 py-3 text-center text-3xl font-bold tracking-[0.3em] text-black uppercase"
      />
      <button
        type="submit"
        className="rounded-lg bg-[#FBBF24] px-8 py-3 text-2xl font-bold text-[#1E1B4B]"
      >
        Pokaż grę
      </button>
    </form>
  )
}
