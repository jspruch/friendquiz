import { isBlank } from './blank'

export type RichPart = { text: string; bold: boolean }

const MARK = '**'

export function parseRich(value: string): RichPart[] {
  const pieces = value.split(MARK)
  const closed = pieces.length % 2 === 1 ? pieces : [...pieces.slice(0, -2), pieces.slice(-2).join(MARK)]
  return closed
    .map((text, index) => ({ text, bold: index % 2 === 1 }))
    .filter((part) => part.text !== '')
}

export function richToMarkup(parts: RichPart[]): string {
  const merged: RichPart[] = []
  for (const part of parts) {
    if (part.text === '') continue
    const last = merged.at(-1)
    if (last && last.bold === part.bold) last.text += part.text
    else merged.push({ ...part })
  }
  if (merged.every((part) => isBlank(part.text))) return ''
  return merged.map((part) => (part.bold && !isBlank(part.text) ? `${MARK}${part.text}${MARK}` : part.text)).join('')
}

export function plainAnswer(value: string): string {
  return parseRich(value)
    .map((part) => part.text)
    .join('')
}
