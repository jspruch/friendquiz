import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AnswersSlide } from './AnswersSlide'
import { fontSizeOf, stubLayout } from './layout-stubs'

type Categories = Parameters<typeof AnswersSlide>[0]['categories']

function categories(answer: (category: number, item: number) => string = (c, i) => `Odpowiedź ${c}.${i}`): Categories {
  return [1, 2, 3].map((position) => ({
    position,
    name: `Kategoria ${position} nazwa`,
    items: [1, 2, 3, 4, 5].map((item) => ({
      question: `Pytanie ${position}.${item}`,
      answer: answer(position, item),
    })),
  }))
}

test('shows the header and the title', () => {
  render(<AnswersSlide quizName="Świąteczny Quiz 2026" round={1} categories={categories()} />)
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByText('Runda 1 z 3')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Odpowiedzi · Kategorie 1–3')
  expect(screen.getByText('Wymieńcie się kartami i sprawdzajcie!')).toBeTruthy()
})

test('names the categories of the round', () => {
  render(<AnswersSlide quizName="Quiz" round={2} categories={categories().map((c) => ({ ...c, position: c.position + 3 }))} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Odpowiedzi · Kategorie 4–6')
  expect(screen.getByText('Runda 2 z 3')).toBeTruthy()
})

test('shows three columns of five questions with their answers', () => {
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  const columns = Array.from(document.querySelectorAll('section'))
  expect(columns.length).toBe(3)
  for (const column of columns) {
    expect(column.querySelectorAll('li').length).toBe(5)
  }
  expect(screen.getByText('Pytanie 2.4')).toBeTruthy()
  expect(screen.getByText('Odpowiedź 3.5')).toBeTruthy()
})

test('shows every question but keeps the line of an answer not yet revealed empty', () => {
  const some = categories().map((c) => ({
    ...c,
    items: c.items.map((item, index) => (c.position === 1 && index < 2 ? item : { ...item, answer: null })),
  }))
  render(<AnswersSlide quizName="Quiz" round={1} categories={some} />)
  expect(screen.getByText('Pytanie 3.5')).toBeTruthy()
  expect(screen.getByText('Odpowiedź 1.2')).toBeTruthy()
  expect(screen.queryByText('Odpowiedź 1.3')).toBeNull()
  const hidden = Array.from(document.querySelectorAll<HTMLElement>('[data-answer][data-hidden]'))
  expect(hidden).toHaveLength(13)
  for (const line of hidden) {
    expect(line.textContent).toBe('\u00A0')
    expect(line.getAttribute('aria-hidden')).toBe('true')
  }
})

test('keeps the question line of a question without text, so the row keeps its height', () => {
  const blank = categories().map((c) => ({
    ...c,
    items: c.items.map((item, index) => (c.position === 2 && index === 0 ? { ...item, question: ' ' } : item)),
  }))
  render(<AnswersSlide quizName="Quiz" round={1} categories={blank} />)
  const line = document.querySelectorAll('section')[1].querySelector('li div div')
  expect(line?.textContent).toBe('\u00A0')
  expect(screen.getByText('Odpowiedź 2.1')).toBeTruthy()
})

test('shows answers in regular weight with only the marked parts in bold', () => {
  const marked = categories((c, i) => (c === 1 && i === 1 ? 'Lampa **naftowa**' : `Odpowiedź ${c}.${i}`))
  render(<AnswersSlide quizName="Quiz" round={1} categories={marked} />)
  const line = document.querySelector('section li [data-answer]') as HTMLElement
  expect(line.textContent).toBe('Lampa naftowa')
  expect(line.className).not.toContain('font-bold')
  expect(line.querySelector('strong')?.textContent).toBe('naftowa')
  expect(screen.getByText('Odpowiedź 2.3').className).not.toContain('font-bold')
})

test('fades a revealed answer in, unless the TV asks for reduced motion', () => {
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  const answer = screen.getByText('Odpowiedź 2.3')
  expect(answer.className).toContain('animate-in')
  expect(answer.className).toContain('fade-in')
  expect(answer.className).toContain('motion-reduce:animate-none')
})

test('heads each column with its number, its name and its colour', () => {
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  const heading = screen.getByText('2. Kategoria 2 nazwa')
  expect(heading.style.backgroundColor).toContain('category-2')
})

test('names an unnamed category by its position', () => {
  const unnamed = categories().map((c, index) => (index === 1 ? { ...c, name: '' } : c))
  render(<AnswersSlide quizName="Quiz" round={1} categories={unnamed} />)
  expect(screen.getByText('2. Kategoria 2')).toBeTruthy()
})

test('keeps each question on one line with an ellipsis', () => {
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  expect(screen.getByText('Pytanie 1.1').className).toContain('truncate')
})

test('shows answers at 24px when they fit', () => {
  stubLayout({ clientHeight: 100, clientWidth: 400 }, (el) => fontSizeOf(el) * 2)
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  const lists = document.querySelectorAll('ol')
  expect(Array.from(lists).map((list) => (list as HTMLElement).style.fontSize)).toEqual([
    '24px',
    '24px',
    '24px',
  ])
})

test('shrinks only the column whose answers do not fit', () => {
  const long = 'x'.repeat(190)
  stubLayout({ clientHeight: 300, clientWidth: 400 }, (el) => {
    const answers = Array.from(el.querySelectorAll('li')).map((li) => li.textContent?.length ?? 0)
    return fontSizeOf(el) * answers.reduce((a, b) => a + b, 0) * 0.1
  })
  render(
    <AnswersSlide
      quizName="Quiz"
      round={1}
      categories={categories((c, i) => (c === 2 && i === 3 ? long : 'krótka'))}
    />,
  )
  const [first, second, third] = Array.from(document.querySelectorAll('ol')) as HTMLElement[]
  expect(first.style.fontSize).toBe('24px')
  expect(third.style.fontSize).toBe('24px')
  expect(parseInt(second.style.fontSize)).toBeLessThan(24)
  expect(parseInt(second.style.fontSize)).toBeGreaterThanOrEqual(10)
})

test('never shrinks answers below 14px', () => {
  stubLayout({ clientHeight: 100, clientWidth: 400 }, () => 100000)
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  for (const list of Array.from(document.querySelectorAll('ol')) as HTMLElement[]) {
    expect(list.style.fontSize).toBe('14px')
  }
})

test('ends a long answer with an ellipsis after as many lines as fit at 14px', () => {
  const naturalLines = (node: HTMLElement) => (node.textContent === 'długa' ? 10 : 1)
  stubLayout({ clientHeight: 400, clientWidth: 400 }, (el) => {
    const answers = Array.from(el.querySelectorAll<HTMLElement>('[data-answer]'))
    const lines = answers.reduce((sum, node) => {
      const limit = node.dataset.lines ? Number(node.dataset.lines) : Infinity
      return sum + Math.min(limit, naturalLines(node))
    }, 0)
    return fontSizeOf(el) * 1.2 * lines + answers.length * 40
  })
  render(
    <AnswersSlide
      quizName="Quiz"
      round={1}
      categories={categories((c, i) => (c === 2 && i === 3 ? 'długa' : 'x'))}
    />,
  )
  const [first, second] = Array.from(document.querySelectorAll('ol')) as HTMLElement[]
  expect(second.style.fontSize).toBe('14px')
  expect(screen.getByText('długa').dataset.lines).toBe('7')
  expect(first.querySelector<HTMLElement>('[data-answer]')?.dataset.lines).toBeUndefined()
})

test('does not cut an answer that fits', () => {
  stubLayout({ clientHeight: 100, clientWidth: 400 }, (el) => fontSizeOf(el) * 2)
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories()} />)
  expect(document.querySelector('[data-lines]')).toBeNull()
})

test('shows a 200-character answer in full', () => {
  const long = 'odpowiedź '.repeat(20).trim()
  render(<AnswersSlide quizName="Quiz" round={1} categories={categories((c, i) => (c === 1 && i === 1 ? long : 'x'))} />)
  expect(screen.getByText(long)).toBeTruthy()
})
