import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TYPING_SAVE_DELAY_MS } from './autosave'
import { QuestionCard } from './QuestionCard'
import { makeQuestion } from './test-helpers'
import type { Question, QuestionPatch } from './types'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

type Props = {
  question?: Question
  canMoveUp?: boolean
  canMoveDown?: boolean
  onChange?: (patch: QuestionPatch) => Promise<void>
  media?: ReactNode
}

function setup(props: Props = {}) {
  const onChange = props.onChange ?? vi.fn().mockResolvedValue(undefined)
  const onMove = vi.fn()
  const onClear = vi.fn()
  const element = (question: Question) => (
    <QuestionCard
      question={question}
      number={1}
      canMoveUp={props.canMoveUp ?? true}
      canMoveDown={props.canMoveDown ?? true}
      onChange={onChange}
      onMove={onMove}
      onClear={onClear}
      media={props.media}
    />
  )
  const view = render(element(props.question ?? makeQuestion()))
  return { onChange, onMove, onClear, rerenderWith: (question: Question) => view.rerender(element(question)), ...view }
}

const text = () => screen.getByLabelText('Treść pytania') as HTMLTextAreaElement
const answer = () => screen.getByLabelText('Poprawna odpowiedź')

function typeAnswer(html: string) {
  answer().innerHTML = html
  fireEvent.input(answer())
}

test('shows the question and the answer', () => {
  setup()
  expect(screen.getByRole('heading', { name: 'Pytanie 1' })).toBeTruthy()
  expect(text().value).toBe('Z jakiego filmu pochodzi ten kadr?')
  expect(answer().textContent).toBe('Kevin sam w domu')
})

test('shows the bold parts of a saved answer in bold', () => {
  setup({ question: makeQuestion({ answer: 'Lampa **naftowa**' }) })
  expect(answer().textContent).toBe('Lampa naftowa')
  expect(answer().querySelector('b')?.textContent).toBe('naftowa')
})

test('saves the bold parts of the answer between double stars', async () => {
  const { onChange } = setup()
  typeAnswer('Lampa <b>naftowa</b> Łukasiewicza')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer: 'Lampa **naftowa** Łukasiewicza' })
})

test('reads bold made by a style or a strong tag, and regular text inside bold', async () => {
  const { onChange } = setup()
  typeAnswer('<span style="font-weight: 700">Ala</span> ma <strong>kota <span style="font-weight: normal">i</span> psa</strong>')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer: '**Ala** ma **kota **i** psa**' })
})

test('keeps line breaks out of the answer', async () => {
  const { onChange } = setup()
  typeAnswer('Pierwsza<br>druga')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer: 'Pierwsza druga' })
  const enter = fireEvent.keyDown(answer(), { key: 'Enter' })
  expect(enter).toBe(false)
})

test('pastes only plain text into the answer', () => {
  setup()
  const execCommand = vi.fn(() => true)
  document.execCommand = execCommand
  fireEvent.paste(answer(), { clipboardData: { getData: () => 'Wklejony\n tekst' } })
  expect(execCommand).toHaveBeenCalledWith('insertText', false, 'Wklejony tekst')
})

test('makes the selection bold with the bold button', () => {
  setup()
  const execCommand = vi.fn(() => true)
  document.execCommand = execCommand
  fireEvent.click(screen.getByRole('button', { name: 'Pogrubienie' }))
  expect(execCommand).toHaveBeenCalledWith('bold')
  expect(document.activeElement).toBe(answer())
})

test('keeps the selection when the bold button is pressed with the mouse', () => {
  setup()
  const pressed = fireEvent.mouseDown(screen.getByRole('button', { name: 'Pogrubienie' }))
  expect(pressed).toBe(false)
})

test('saves only the question text, once, after the person stops typing', async () => {
  const { onChange } = setup()
  fireEvent.change(text(), { target: { value: 'Nowe' } })
  fireEvent.change(text(), { target: { value: 'Nowe pytanie?' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ text: 'Nowe pytanie?' })
})

test('saves only the answer when the answer changes', async () => {
  const { onChange } = setup()
  typeAnswer('Szklana pułapka')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ answer: 'Szklana pułapka' })
})

test('saves right away when a field loses focus', async () => {
  const { onChange } = setup()
  typeAnswer('X')
  await act(async () => {
    fireEvent.blur(answer())
  })
  expect(onChange).toHaveBeenCalledWith({ answer: 'X' })
})

test('saves text made of only spaces as empty', async () => {
  const { onChange } = setup()
  fireEvent.change(text(), { target: { value: ' \n  ' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ text: '' })
})

test('saves typed text when the card closes', async () => {
  const { onChange, unmount } = setup()
  fireEvent.change(text(), { target: { value: 'Ostatnie litery' } })
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ text: 'Ostatnie litery' })
})

test('keeps the typed text when saving fails', async () => {
  const { onChange } = setup({ onChange: vi.fn().mockRejectedValue(new Error('boom')) })
  fireEvent.change(text(), { target: { value: 'Zostaje' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(text().value).toBe('Zostaje')
})

test('puts no limit on the question text', () => {
  setup()
  expect(text().hasAttribute('maxlength')).toBe(false)
})

test('stops typing into the answer at 200 characters, marks included', () => {
  setup({ question: makeQuestion({ answer: `**${'a'.repeat(196)}**` }) })
  const typed = new InputEvent('beforeinput', { inputType: 'insertText', data: 'b', cancelable: true })
  answer().dispatchEvent(typed)
  expect(typed.defaultPrevented).toBe(true)
})

test('lets the answer grow up to 200 characters', () => {
  setup({ question: makeQuestion({ answer: 'a'.repeat(198) }) })
  const typed = new InputEvent('beforeinput', { inputType: 'insertText', data: 'bc', cancelable: true })
  answer().dispatchEvent(typed)
  expect(typed.defaultPrevented).toBe(false)
})

test('grows the question field to fit its text', () => {
  setup()
  Object.defineProperty(text(), 'scrollHeight', { configurable: true, get: () => 180 })
  fireEvent.change(text(), { target: { value: 'długie '.repeat(200) } })
  expect(text().style.height).toBe('180px')
  expect(text().className).toContain('resize-none')
})

test('shows cleared content after the question is cleared elsewhere', () => {
  const { rerenderWith } = setup()
  rerenderWith(makeQuestion({ text: '', answer: '', media_type: 'none' }))
  expect(text().value).toBe('')
  expect(answer().textContent).toBe('')
})

test('keeps typed text when an older value arrives from the server', () => {
  const { rerenderWith } = setup()
  fireEvent.change(text(), { target: { value: 'Piszę dalej' } })
  rerenderWith(makeQuestion({ text: 'Starsza wersja' }))
  expect(text().value).toBe('Piszę dalej')
})

test('keeps the clear button red on hover', () => {
  setup()
  const classes = screen.getByRole('button', { name: 'Wyczyść pytanie' }).className
  expect(classes).toContain('text-[#B91C1C]')
  expect(classes).toContain('hover:text-[#B91C1C]')
})

test('gives the fields the heights of the design', () => {
  setup()
  expect(answer().className).toContain('min-h-[46px]')
  expect(text().rows).toBe(2)
  expect(text().className).toContain('leading-[19px]')
})

test('disables moving up at the top', () => {
  setup({ canMoveUp: false })
  expect((screen.getByRole('button', { name: 'Przesuń w górę' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Przesuń w dół' }) as HTMLButtonElement).disabled).toBe(false)
})

test('disables moving down at the bottom', () => {
  setup({ canMoveDown: false })
  expect((screen.getByRole('button', { name: 'Przesuń w dół' }) as HTMLButtonElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: 'Przesuń w górę' }) as HTMLButtonElement).disabled).toBe(false)
})

test('moves the question up and down', () => {
  const { onMove } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Przesuń w górę' }))
  expect(onMove).toHaveBeenLastCalledWith('up')
  fireEvent.click(screen.getByRole('button', { name: 'Przesuń w dół' }))
  expect(onMove).toHaveBeenLastCalledWith('down')
})

test('asks to clear the question', () => {
  const { onClear } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  expect(onClear).toHaveBeenCalledTimes(1)
})

test('shows which media type is selected', () => {
  setup({ question: makeQuestion({ media_type: 'image' }) })
  const group = screen.getByRole('radiogroup', { name: 'Rodzaj multimediów' })
  expect(group).toBeTruthy()
  expect(screen.getByRole('radio', { name: 'Obraz' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('radio', { name: 'Brak' }).getAttribute('aria-checked')).toBe('false')
  expect(screen.getByRole('radio', { name: 'YouTube' }).getAttribute('aria-checked')).toBe('false')
})

test('saves the media type when another one is chosen', async () => {
  const { onChange } = setup()
  await act(async () => {
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }))
  })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ media_type: 'youtube' })
  expect(screen.getByRole('radio', { name: 'YouTube' }).getAttribute('aria-checked')).toBe('true')
})

test('does not save when the selected media type is chosen again', async () => {
  const { onChange } = setup()
  await act(async () => {
    fireEvent.click(screen.getByRole('radio', { name: 'Brak' }))
  })
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(onChange).not.toHaveBeenCalled()
})

test('moves between media types with the arrow keys', async () => {
  const { onChange } = setup()
  fireEvent.keyDown(screen.getByRole('radio', { name: 'Brak' }), { key: 'ArrowRight' })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ media_type: 'image' })
})

test('renders the media editor passed in', () => {
  setup({ media: <p>edytor multimediów</p> })
  expect(screen.getByText('edytor multimediów')).toBeTruthy()
})

test('shows nothing extra without a media editor', () => {
  setup()
  expect(screen.queryByText('edytor multimediów')).toBeNull()
})

const choice = (overrides: Partial<Question> = {}) =>
  makeQuestion({
    question_type: 'choice',
    option_a: 'Paryż',
    option_b: 'Londyn',
    option_c: 'Rzym',
    correct_option: 'b',
    ...overrides,
  })

const option = (letter: string) => screen.getByLabelText(`Odpowiedź ${letter}`) as HTMLInputElement
const correctBox = (letter: string) =>
  screen.getByLabelText(`Odpowiedź ${letter} jest poprawna`) as HTMLInputElement

test('starts an open question with the open type and one answer field', () => {
  setup()
  expect(screen.getByRole('radio', { name: 'Otwarte' }).getAttribute('aria-checked')).toBe('true')
  expect(screen.queryByLabelText('Odpowiedź A')).toBeNull()
  expect(answer()).toBeTruthy()
})

test('switches to A/B/C at once and saves the type', async () => {
  const { onChange } = setup()
  fireEvent.click(screen.getByRole('radio', { name: 'A/B/C' }))
  expect(screen.queryByLabelText('Poprawna odpowiedź')).toBeNull()
  expect(option('A')).toBeTruthy()
  expect(option('B')).toBeTruthy()
  expect(option('C')).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ question_type: 'choice' })
})

test('shows the three options and which one is correct', () => {
  setup({ question: choice() })
  expect(option('A').value).toBe('Paryż')
  expect(option('B').value).toBe('Londyn')
  expect(option('C').value).toBe('Rzym')
  expect(correctBox('A').checked).toBe(false)
  expect(correctBox('B').checked).toBe(true)
  expect(correctBox('C').checked).toBe(false)
})

test('saves a typed option on its own column', async () => {
  const { onChange } = setup({ question: choice() })
  fireEvent.change(option('C'), { target: { value: 'Madryt ' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ option_c: 'Madryt' })
})

test('keeps only one option correct', async () => {
  const { onChange } = setup({ question: choice() })
  fireEvent.click(correctBox('C'))
  expect(correctBox('B').checked).toBe(false)
  expect(correctBox('C').checked).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ correct_option: 'c' })
})

test('leaves no option correct when the checked one is unchecked', async () => {
  const { onChange } = setup({ question: choice() })
  fireEvent.click(correctBox('B'))
  expect(correctBox('B').checked).toBe(false)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ correct_option: null })
})

test('marks the correct option green', () => {
  setup({ question: choice() })
  expect(option('B').className).toContain('bg-[#F0FDF4]')
  expect(option('A').className).not.toContain('bg-[#F0FDF4]')
})

function phoneCard(question: Question) {
  render(
    <QuestionCard
      phone
      question={question}
      number={1}
      canMoveUp
      canMoveDown
      onChange={vi.fn().mockResolvedValue(undefined)}
      onMove={vi.fn()}
      onClear={vi.fn()}
    />,
  )
}

test('shows no tag on the phone card of a text question', () => {
  phoneCard(makeQuestion())
  expect(screen.queryByText('Tylko tekst')).toBeNull()
})

test('shows no tag on the phone card of an empty question', () => {
  phoneCard(makeQuestion({ text: '', answer: '' }))
  expect(screen.queryByText('—')).toBeNull()
})

test('keeps the media tag on the phone card of a question with a picture', () => {
  phoneCard(makeQuestion({ media_type: 'image' }))
  expect(screen.getByText('Obraz', { selector: 'span' })).toBeTruthy()
})

test('collapses the question with its own button', () => {
  const onCollapse = vi.fn()
  render(
    <QuestionCard
      question={makeQuestion()}
      number={1}
      canMoveUp
      canMoveDown
      onChange={vi.fn().mockResolvedValue(undefined)}
      onMove={vi.fn()}
      onClear={vi.fn()}
      onCollapse={onCollapse}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Zwiń pytanie' }))
  expect(onCollapse).toHaveBeenCalledTimes(1)
})

test('has no collapse button when nothing can collapse it', () => {
  setup()
  expect(screen.queryByRole('button', { name: 'Zwiń pytanie' })).toBeNull()
})

test('keeps the options of a question switched back to open', async () => {
  const { onChange } = setup({ question: choice() })
  fireEvent.click(screen.getByRole('radio', { name: 'Otwarte' }))
  expect(answer().textContent).toBe('Kevin sam w domu')
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ question_type: 'open' })
  expect(onChange).not.toHaveBeenCalledWith(expect.objectContaining({ option_a: expect.anything() }))
})
