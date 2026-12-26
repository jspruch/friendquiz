import type { Page } from '@playwright/test'
import {
  CATEGORY_NAMES,
  CHOICE_OPTIONS,
  PNG,
  TIE_BREAKER,
  answerLeaks,
  expect,
  fillQuiz,
  questionAnswer,
  questionText,
  test,
} from './fixtures.ts'

const QUIZ_NAME = 'Quiz Wigilijny'
const ANSWER_MARK = 'Zorro'

const POINTS = [
  { Alfa: [4, 4, 2], Beta: [3, 3, 2], Gamma: [2, 2, 2], Delta: [1, 1, 1] },
  { Alfa: [3, 3, 2], Beta: [5, 4, 3], Gamma: [2, 2, 2], Delta: [1, 1, 1] },
  { Alfa: [5, 4, 2], Beta: [3, 3, 3], Gamma: [2, 2, 2], Delta: [1, 1, 1] },
]

const SCOREBOARDS = [
  ['1 Alfa 4 4 2 10', '2 Beta 3 3 2 8', '3 Gamma 2 2 2 6', '4 Delta 1 1 1 3'],
  [
    '1 Beta ▲ 1 3 3 2 5 4 3 20',
    '2 Alfa ▼ 1 4 4 2 3 3 2 18',
    '3 Gamma – 2 2 2 2 2 2 12',
    '4 Delta – 1 1 1 1 1 1 6',
  ],
]

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

async function screenText(page: Page) {
  return squash(await page.locator('body').innerText())
}

test('a whole quiz night, from the first sign-in to the final podium', async ({ host, tv, fake }) => {
  const tvShows = (text: string | RegExp) => expect(tv.getByText(text).first()).toBeVisible()
  const next = () => host.getByRole('button', { name: 'Następny →' }).click()
  const jumpTo = (name: string) => host.getByRole('button', { name, exact: true }).click()
  const saved = () => expect(host.getByText('✓ Zapisano wszystkie zmiany')).toBeVisible()
  let quizId = ''

  async function tvKeepsAnswersSecret() {
    await expect(tv.locator('body')).not.toContainText(ANSWER_MARK)
    expect(answerLeaks(fake, quizId)).toEqual([])
  }

  async function revealAnswers(round: number, from = 0) {
    for (let shown = from; shown < 15; shown++) await next()
    await expect.poll(() => fake.session().current_slide).toBe(`r${round}-answers-15`)
    await tvShows(questionAnswer(round * 3, 5))
  }

  async function tvRows() {
    return (await tv.getByRole('row').allInnerTexts()).map(squash).filter((row) => !row.startsWith('#'))
  }

  async function enterPoints(round: number) {
    const names = CATEGORY_NAMES.slice((round - 1) * 3, round * 3)
    if (round === 1) {
      await host.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }).click()
      await expect(host.getByLabel(`Alfa – ${names[0]}`, { exact: true })).toBeFocused()
      await expect(host.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeVisible()
    }
    for (const [team, values] of Object.entries(POINTS[round - 1])) {
      for (let index = 0; index < values.length; index++) {
        await host.getByLabel(`${team} – ${names[index]}`, { exact: true }).fill(String(values[index]))
      }
    }
    await expect(host.getByText('Wszystkie pola uzupełnione')).toBeVisible()
    if (round === 3) return
    await host.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }).click()
    await expect.poll(tvRows).toEqual(SCOREBOARDS[round - 1])
    expect(fake.db.scores).toHaveLength(round * Object.keys(POINTS[0]).length * 3)
  }

  await test.step('sign in and choose a name', async () => {
    await host.goto('/')
    await expect(host.getByRole('heading', { name: 'Witaj w Friendquiz!' })).toBeVisible()
    const nameField = host.getByLabel('Twoja nazwa w aplikacji')
    await expect(nameField).toHaveValue('Jan')
    await nameField.fill('Kuba')
    await host.getByRole('button', { name: 'Przejdź do moich quizów →' }).click()
    await expect(host.getByRole('heading', { name: 'Moje quizy' })).toBeVisible()
    await expect(host.getByText('Nie masz jeszcze żadnych quizów. Utwórz pierwszy!')).toBeVisible()
    expect(fake.db.profiles.map((profile) => profile.display_name)).toEqual(['Kuba'])
  })

  await test.step('build a quiz and see it finished', async () => {
    await host.getByRole('button', { name: '+ Nowy quiz' }).click()
    await host.getByLabel('Nazwa quizu').fill(QUIZ_NAME)
    await host.getByRole('button', { name: 'Utwórz i otwórz edytor' }).click()
    await expect(host.getByLabel('Kategoria 1 · nazwa')).toBeVisible()
    quizId = fake.quizByName(QUIZ_NAME)!.id

    await host.getByLabel('Kategoria 1 · nazwa').fill(CATEGORY_NAMES[0])
    await host.getByLabel('Treść pytania').first().fill(questionText(1, 1))
    const firstAnswer = host.getByLabel('Poprawna odpowiedź').first()
    await firstAnswer.fill(questionAnswer(1, 1))
    await firstAnswer.evaluate((field) => {
      const text = field.firstChild as Text
      const range = document.createRange()
      range.setStart(text, text.length - 'Zorro'.length)
      range.setEnd(text, text.length)
      window.getSelection()!.removeAllRanges()
      window.getSelection()!.addRange(range)
    })
    await host.getByRole('button', { name: 'Pogrubienie' }).first().click()
    await expect(firstAnswer.locator('b, strong')).toHaveText('Zorro')
    await saved()
    await expect
      .poll(() => fake.db.questions.find((row) => row.quiz_id === quizId && row.text === questionText(1, 1))?.answer)
      .toBe(questionAnswer(1, 1).replace('Zorro', '**Zorro**'))

    await host.getByRole('button', { name: 'Edytuj pytanie 2' }).click()
    await host.getByLabel('Treść pytania').last().fill(questionText(1, 2))
    await host.getByLabel('Poprawna odpowiedź').last().fill(questionAnswer(1, 2))
    await host.getByRole('radio', { name: 'Obraz' }).last().click()
    await host.getByLabel('Plik obrazu').setInputFiles({ name: 'choinka.png', mimeType: 'image/png', buffer: PNG })
    await expect(host.getByAltText('choinka.png')).toBeVisible()
    await saved()
    expect(fake.objects.size).toBe(1)
    expect(fake.overviewOf(quizId).completed_questions).toBe(2)

    await host.getByRole('button', { name: 'Edytuj pytanie 3' }).click()
    await host.getByLabel('Treść pytania').last().fill(questionText(1, 3))
    await host.getByRole('radio', { name: 'A/B/C' }).last().click()
    await expect(host.getByLabel('Poprawna odpowiedź')).toHaveCount(2)
    for (const [letter, option] of CHOICE_OPTIONS.map((option, index) => ['ABC'[index], option])) {
      await host.getByLabel(`Odpowiedź ${letter}`, { exact: true }).fill(option)
    }
    await host.getByLabel('Odpowiedź B jest poprawna').check()
    await saved()
    expect(fake.overviewOf(quizId).completed_questions).toBe(3)

    const second = host.locator('section').filter({ has: host.getByRole('heading', { name: 'Pytanie 2' }) })
    await second.getByRole('button', { name: 'Zwiń pytanie' }).click()
    await expect(host.getByRole('heading', { name: 'Pytanie 2' })).toHaveCount(0)
    await expect(host.getByRole('button', { name: 'Edytuj pytanie 2' })).toBeFocused()
    await expect
      .poll(() => host.getByRole('img', { name: 'Obraz' }).evaluate((image) => (image as HTMLImageElement).naturalWidth))
      .toBe(64)

    fillQuiz(fake, quizId)
    await host.reload()
    await expect(host.getByText('Struktura · 46/46')).toBeVisible()
    await host.getByRole('link', { name: '← Wszystkie quizy' }).click()
    await expect(host.getByText('Gotowy')).toBeVisible()
    await expect(host.getByText('46/46 pytań')).toBeVisible()
  })

  await test.step('enter four teams and open the screen for the players', async () => {
    await host.getByRole('link', { name: '▶ Graj' }).click()
    await expect(host.getByRole('heading', { name: 'Kto dziś gra?' })).toBeVisible()
    for (const team of ['Alfa', 'Beta', 'Gamma', 'Delta']) {
      await host.getByLabel('Nowa drużyna').fill(team)
      await host.getByRole('button', { name: '+ Dodaj' }).click()
    }
    await host.getByRole('button', { name: '▶ Rozpocznij grę' }).click()
    const codeLabel = host.getByText(/Kod ekranu: /)
    await expect(codeLabel).toBeVisible()
    const code = (await codeLabel.innerText()).replace('Kod ekranu: ', '').trim()
    expect(code).toBe(fake.session().code)

    await tv.goto('/screen')
    await tv.getByLabel('Wpisz kod gry').fill(code)
    await tv.getByRole('button', { name: 'Pokaż grę' }).click()
    await tv.getByRole('button', { name: 'Kliknij, aby rozpocząć' }).click()
    await expect(host.getByText('● Ekran graczy połączony')).toBeVisible()
  })

  await test.step('step through the lobby, a category, an image and a clip', async () => {
    await tvShows('Weźcie długopisy i karty odpowiedzi – zaraz zaczynamy!')
    await expect(tv.getByText('Gamma').first()).toBeVisible()

    await next()
    await tvShows('Kategoria 1 z 9')
    await expect(tv.getByText('Geografia').first()).toBeVisible()

    await next()
    await tvShows(questionText(1, 1))
    await tvKeepsAnswersSecret()

    await next()
    await tvShows(questionText(1, 2))
    await expect
      .poll(() => tv.locator('img').evaluateAll((images) => images.map((image) => (image as HTMLImageElement).naturalWidth)))
      .toContain(64)
    await tvKeepsAnswersSecret()

    await next()
    await tvShows(questionText(1, 3))
    await expect(tv.getByRole('list', { name: 'Odpowiedzi' }).getByRole('listitem')).toHaveText(
      CHOICE_OPTIONS.map((option, index) => `${'ABC'[index]}${option}`),
    )
    await expect(host.getByText('B. Londyn')).toBeVisible()
    expect(JSON.stringify(fake.session().screen)).not.toContain('correct')

    await jumpTo('3 · Filmy świąteczne')
    await tvShows('Kategoria 3 z 9')
    await next()
    await tvShows(questionText(3, 1))
    await expect(tv.locator('iframe[title="Film"]')).toBeAttached()
    await expect(host.getByText('Sterowanie wideo · YouTube 0:20.5–0:28.3')).toBeVisible()
    await host.getByRole('button', { name: 'Odtwórz' }).click()
    await expect(host.getByRole('button', { name: 'Wstrzymaj' })).toBeVisible()
    expect(fake.session().clip.playing).toBe(true)
    await tvKeepsAnswersSecret()
  })

  await test.step('the answers slide reveals the answers of its round one by one', async () => {
    await jumpTo('Odpowiedzi · kategorie 1–3')
    await tvShows(questionText(3, 5))
    await expect(tv.locator('body')).not.toContainText(ANSWER_MARK)
    expect(JSON.stringify(fake.session().screen)).not.toContain(ANSWER_MARK)

    await next()
    await tvShows(questionAnswer(1, 1))
    await expect(tv.getByText(questionAnswer(1, 2))).toHaveCount(0)
    expect(JSON.stringify(fake.session().screen)).not.toContain(questionAnswer(1, 2))

    await revealAnswers(1, 1)
    await expect(tv.getByText(questionAnswer(1, 2))).toBeVisible()
    await expect(tv.getByText('B. Londyn')).toBeVisible()
    await expect(tv.getByText(questionAnswer(1, 3))).toHaveCount(0)
    await expect(tv.getByText(questionAnswer(4, 1))).toHaveCount(0)

    await next()
    await expect(host.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeVisible()
    await host.getByRole('button', { name: /^← Poprzedni/ }).click()
    await expect(host.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toHaveCount(0)
    await tvShows(questionAnswer(3, 5))
  })

  await test.step('enter points for rounds 1 and 2', async () => {
    await next()
    await enterPoints(1)
    await jumpTo('Odpowiedzi · kategorie 4–6')
    await revealAnswers(2)
    await tvShows(questionAnswer(6, 1))
    await next()
    await enterPoints(2)
  })

  await test.step('play the bonus question right after category 9, then the answers of round 3', async () => {
    await jumpTo('★ Dogrywka')
    await tvShows(TIE_BREAKER.text)
    expect(await screenText(tv)).not.toContain('Grają')
    expect(await screenText(tv)).not.toContain('Wpiszcie odpowiedź na odwrocie karty.')
    await expect(tv.getByRole('timer')).toHaveCount(0)
    await host.getByRole('button', { name: '▶ Start' }).click()
    await expect(tv.getByRole('timer')).toContainText(/^(1:00|0:5\d)/)
    await tvKeepsAnswersSecret()

    await next()
    await tvShows(questionText(9, 5))
    await expect(tv.getByRole('timer')).toHaveCount(0)
    await revealAnswers(3)
    await tvShows(questionAnswer(9, 1))
  })

  await test.step('enter the points of round 3 with the bonus guesses and show the bonus answer', async () => {
    await next()
    await enterPoints(3)
    await host.getByLabel('Alfa', { exact: true }).fill('2000')
    await host.getByLabel('Beta', { exact: true }).fill('2600')
    await host.getByLabel('Gamma', { exact: true }).fill('2490')
    await host.getByLabel('Delta', { exact: true }).fill('2450')
    await host.getByRole('button', { name: 'Zapisz i pokaż odpowiedź na dogrywkę →' }).click()
    await tvShows('Nagroda pocieszenia')
    expect(fake.db.scores).toHaveLength(3 * Object.keys(POINTS[0]).length * 3)
    const answer = await screenText(tv)
    expect(answer).toContain('Gamma 2 490 różnica 9 Delta')
    expect(answer).toContain('Delta 2 450 różnica 49 Nagroda pocieszenia')
    expect(answer).toContain('Beta 2 600 różnica 101 1. miejsce')
    expect(answer).toContain('Alfa 2 000 różnica 499 2. miejsce')
    expect(fake.db.guesses).toHaveLength(4)
  })

  await test.step('reveal the podium from third place to first, then the others, end the game and keep it', async () => {
    await next()
    await tvShows('Zwycięzcy wieczoru')
    const shownTeams = async () => {
      const text = await screenText(tv)
      return ['Alfa', 'Beta', 'Gamma', 'Delta'].filter((name) => text.includes(name))
    }
    await expect.poll(() => fake.session().current_slide).toBe('final')
    await expect.poll(shownTeams).toEqual([])

    await next()
    await expect.poll(shownTeams).toEqual(['Gamma'])
    await next()
    await expect.poll(shownTeams).toEqual(['Alfa', 'Gamma'])
    await next()
    await expect.poll(shownTeams).toEqual(['Alfa', 'Beta', 'Gamma'])
    expect(await screenText(tv)).not.toContain('Nagroda pocieszenia')

    await next()
    await expect.poll(shownTeams).toEqual(['Alfa', 'Beta', 'Gamma', 'Delta'])
    await expect.poll(() => screenText(tv)).toContain('Alfa 29 pkt 2 Beta 29 pkt 1 Gamma 18 pkt 3')
    await expect.poll(() => screenText(tv)).toContain('Nagroda pocieszenia: Delta')

    await host.getByRole('button', { name: 'Zakończ grę' }).first().click()
    await host.getByRole('alertdialog').getByRole('button', { name: 'Zakończ grę' }).click()
    await expect.poll(() => fake.session().status).toBe('finished')

    await tv.reload()
    await tvShows('Zwycięzcy wieczoru')
    expect(await screenText(tv)).toContain('Alfa 29 pkt 2 Beta 29 pkt 1 Gamma 18 pkt 3')
    expect(await screenText(tv)).toContain('Nagroda pocieszenia: Delta')
  })

  await test.step('nothing leaked and nothing left the test', async () => {
    expect(answerLeaks(fake, quizId)).toEqual([])
    expect(fake.blocked).toEqual([])
    const code = fake.session().code
    expect([...fake.realtime.joined]).toEqual(expect.arrayContaining([`screen:${code}`, `remote:${code}`]))
    expect(fake.realtime.screenMessages).toBeGreaterThan(0)
    const revisions = fake.screens.map((entry) => entry.revision)
    expect(revisions).toEqual([...revisions].sort((a, b) => a - b))
    expect(new Set(revisions).size).toBe(revisions.length)
  })
})

test('the phone editor keeps what was typed when the category is switched', async ({ host, fake }) => {
  await host.setViewportSize({ width: 390, height: 844 })
  await host.goto('/')
  await host.getByRole('button', { name: 'Przejdź do moich quizów →' }).click()
  await host.getByRole('button', { name: '+ Nowy quiz' }).click()
  await host.getByLabel('Nazwa quizu').fill('Quiz z telefonu')
  await host.getByRole('button', { name: 'Utwórz i otwórz edytor' }).click()
  await expect(host.getByLabel('Wybierz kategorię')).toBeVisible()
  const quizId = fake.quizByName('Quiz z telefonu')!.id

  await host.getByLabel('Treść pytania').fill('Pytanie z telefonu')
  await host.getByLabel('Poprawna odpowiedź').fill('Odpowiedź z telefonu')
  await host.getByLabel('Wybierz kategorię').selectOption('2')
  await expect(host.getByLabel('Wybierz kategorię')).toHaveValue('2')
  await expect(host.getByLabel('Treść pytania')).toHaveValue('')
  await host.getByLabel('Wybierz kategorię').selectOption('1')

  const firstRow = host.getByRole('button', { name: 'Edytuj pytanie 1' })
  await expect(firstRow).toContainText('Pytanie z telefonu')
  await firstRow.click()
  await expect(host.getByLabel('Treść pytania')).toHaveValue('Pytanie z telefonu')
  await expect(host.getByLabel('Poprawna odpowiedź')).toHaveText('Odpowiedź z telefonu')
  await expect
    .poll(() => fake.question(quizId, 1, 1).text)
    .toBe('Pytanie z telefonu')
  expect(fake.question(quizId, 1, 1).answer).toBe('Odpowiedź z telefonu')
})
