import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useAutosavedValue } from './autosave'
import { parseRich, richToMarkup, type RichPart } from './rich-answer'

export const RICH_ANSWER_MAX = 200

function isBold(element: HTMLElement): boolean | null {
  if (element.tagName === 'B' || element.tagName === 'STRONG') return true
  const weight = element.style.fontWeight
  if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) return true
  if (weight === 'normal' || weight === 'lighter' || (Number(weight) > 0 && Number(weight) < 600)) return false
  return null
}

function readParts(root: HTMLElement): RichPart[] {
  const parts: RichPart[] = []
  const walk = (node: Node, bold: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push({ text: (node.textContent ?? '').replace(/[\n\r]+/g, ' '), bold })
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.tagName === 'BR') {
      parts.push({ text: ' ', bold })
      return
    }
    const own = isBold(node)
    node.childNodes.forEach((child) => walk(child, own ?? bold))
  }
  root.childNodes.forEach((child) => walk(child, false))
  return parts
}

function markupOf(root: HTMLElement): string {
  return richToMarkup(readParts(root))
}

function writeParts(root: HTMLElement, value: string) {
  root.replaceChildren(
    ...parseRich(value).map((part) => {
      if (!part.bold) return document.createTextNode(part.text)
      const bold = document.createElement('b')
      bold.textContent = part.text
      return bold
    }),
  )
}

function sameTrimmed(a: string, b: string) {
  return a.trim() === b.trim()
}

function boldAtCaret(): boolean {
  return typeof document.queryCommandState === 'function' && document.queryCommandState('bold')
}

export function RichAnswerField({
  fieldKey,
  value: cached,
  label,
  onSave,
  className,
}: {
  fieldKey: string
  value: string
  label: string
  onSave: (value: string) => Promise<void>
  className: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const [bold, setBold] = useState(false)
  const { value, setValue, flush } = useAutosavedValue(fieldKey, cached, (text) => onSave(text.trim()), {
    equals: sameTrimmed,
  })

  useLayoutEffect(() => {
    const element = root.current
    if (element && markupOf(element) !== richToMarkup(parseRich(value))) writeParts(element, value)
  }, [value])

  useEffect(() => {
    const element = root.current
    if (!element) return
    function onBeforeInput(event: InputEvent) {
      if (!element || !event.inputType.startsWith('insert')) return
      if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
        event.preventDefault()
        return
      }
      const selection = window.getSelection()
      const replacing = selection && !selection.isCollapsed
      if (!replacing && markupOf(element).length + (event.data?.length ?? 0) > RICH_ANSWER_MAX) event.preventDefault()
    }
    function onSelection() {
      const selection = window.getSelection()
      if (element && selection?.anchorNode && element.contains(selection.anchorNode)) setBold(boldAtCaret())
    }
    element.addEventListener('beforeinput', onBeforeInput)
    document.addEventListener('selectionchange', onSelection)
    return () => {
      element.removeEventListener('beforeinput', onBeforeInput)
      document.removeEventListener('selectionchange', onSelection)
    }
  }, [])

  function sync() {
    const element = root.current
    if (!element) return
    setValue(markupOf(element))
    setBold(boldAtCaret())
  }

  function toggleBold() {
    const element = root.current
    if (!element) return
    if (document.activeElement !== element) element.focus()
    document.execCommand('bold')
    sync()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter') event.preventDefault()
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault()
    const element = root.current
    if (!element) return
    const room = RICH_ANSWER_MAX - markupOf(element).length
    const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ').slice(0, Math.max(0, room))
    if (text) document.execCommand('insertText', false, text)
    sync()
  }

  return (
    <div className="flex items-start gap-2">
      <div
        ref={root}
        role="textbox"
        aria-label={label}
        aria-multiline="false"
        contentEditable
        suppressContentEditableWarning
        onInput={sync}
        onBlur={() => void flush()}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onDrop={(event) => event.preventDefault()}
        className={`min-w-0 flex-1 cursor-text rounded-[10px] border text-base font-normal leading-[22px] whitespace-pre-wrap text-foreground outline-none wrap-anywhere focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 xl:text-[15px] ${className}`}
      />
      <Button
        type="button"
        variant="outline"
        aria-label="Pogrubienie"
        aria-pressed={bold}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleBold}
        className={`size-11 flex-none rounded-[8px] p-0 text-base font-bold xl:size-10 ${
          bold ? 'border-primary bg-primary text-white hover:bg-primary hover:text-white' : 'border-border bg-card text-secondary-foreground'
        }`}
      >
        B
      </Button>
    </div>
  )
}
