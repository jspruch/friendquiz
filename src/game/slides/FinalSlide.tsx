import type { CSSProperties } from 'react'
import type { FinalReveal, FinalRow, Team } from '../slide-types'
import { chromeOf } from './chrome'
import { FitText } from './FitText'
import { SlideShell } from './SlideShell'
import { teamColor } from './slide-utils'

const DESIGN_ROW = 50
const MIN_ROW = 36
const FIRST_PAGE_BUDGET = 490
const LATER_PAGE_BUDGET = 552
const NAME_MIN = 16
const WIDE_COLUMNS = [12, 48, 10, 10, 10, 10]
const NARROW_COLUMNS = [11, 47, 9, 9, 9, 15]
const STEPS = [
  { place: 2, order: 0, color: '#CBD5E1', height: 290, name: 24, points: 34 },
  { place: 1, order: 1, color: '#FBBF24', height: 360, name: 30, points: 44 },
  { place: 3, order: 2, color: '#D97706', height: 230, name: 24, points: 34 },
]
const rise = 'transition-[translate] duration-600 ease-out motion-reduce:transition-none'
const fade = 'transition-[opacity] duration-350 ease-out motion-reduce:transition-none'

function shownClass(shown: boolean, base: string, after = 'delay-400') {
  return `${base} ${shown ? `visible opacity-100 ${after}` : 'invisible opacity-0'}`
}

function Crown() {
  return (
    <svg data-crown width="40" height="40" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" fill="#FBBF24" />
    </svg>
  )
}

function Block({
  row,
  step,
  shown,
}: {
  row: FinalRow
  step: (typeof STEPS)[number]
  shown: boolean
}) {
  return (
    <div data-shown={shown} className="flex min-w-0 flex-1 flex-col items-center gap-[10px]">
      {step.place === 1 && (
        <div className={shownClass(shown, fade)}>
          <Crown />
        </div>
      )}
      <FitText
        as="div"
        text={row.team.name}
        max={step.name}
        min={NAME_MIN}
        className={shownClass(shown, `w-full truncate text-center font-extrabold ${fade}`)}
        style={{ lineHeight: '1.2' }}
      />
      <div
        className={shownClass(shown, `font-extrabold text-[#FBBF24] ${fade}`)}
        style={{ fontSize: step.points }}
      >
        {row.total} <span className="text-[18px] font-medium text-[#C7D2FE]">pkt</span>
      </div>
      <div className="w-full overflow-hidden" style={{ height: step.height }}>
        <div
          data-block
          className={`flex h-full w-full items-start justify-center border-t-8 pt-[16px] text-[64px] font-extrabold text-[#1E1B4B] ${rise} ${
            shown ? 'visible translate-y-0' : 'invisible translate-y-full'
          }`}
          style={{ backgroundColor: step.color, borderTopColor: teamColor(row.team.color) }}
        >
          {step.place}
        </div>
      </div>
    </div>
  )
}

function Podium({ rows, places }: { rows: FinalRow[]; places: number[] | null }) {
  const steps = STEPS.map((step) => ({ step, rows: rows.filter((row) => row.place === step.place) }))
    .filter((entry) => entry.rows.length > 0)
    .sort((a, b) => a.step.order - b.step.order)
  return (
    <div className={`flex items-end gap-[12px] ${steps.length < 3 ? 'justify-center' : ''}`}>
      {steps.map(({ step, rows: sharing }) => (
        <div
          key={step.place}
          data-step={step.place}
          className="flex min-w-0 items-end gap-[8px]"
          style={{ flex: `0 1 ${sharing.length === 1 ? 260 : sharing.length * 170}px` }}
        >
          {sharing.map((row) => (
            <Block
              key={row.team.id}
              row={row}
              step={step}
              shown={places === null || places.includes(step.place)}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

function FinalTable({
  rows,
  budget,
  widths,
}: {
  rows: FinalRow[]
  budget: number
  widths: number[]
}) {
  const rowHeight = Math.max(MIN_ROW, Math.min(DESIGN_ROW, Math.floor(budget / Math.max(1, rows.length))))
  const head: CSSProperties = {
    borderBottom: '2px solid #4338CA',
    fontSize: 14,
    color: '#C7D2FE',
    fontWeight: 700,
    padding: '0 8px 8px',
    whiteSpace: 'nowrap',
  }
  const cell = (index: number, extra: CSSProperties = {}): CSSProperties => ({
    height: rowHeight,
    padding: '0 8px',
    verticalAlign: 'middle',
    borderBottom: index === rows.length - 1 ? 'none' : '1px solid #312E81',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    ...extra,
  })
  return (
    <table
      className="w-full"
      style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', overflow: 'clip' }}
    >
      <colgroup>
        {widths.map((width, index) => (
          <col key={index} style={{ width: `${width}%` }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th scope="col" style={{ ...head, textAlign: 'left' }}>#</th>
          <th scope="col" style={{ ...head, textAlign: 'left' }}>Drużyna</th>
          {['R1', 'R2', 'R3'].map((label) => (
            <th key={label} scope="col" style={{ ...head, textAlign: 'center' }}>
              {label}
            </th>
          ))}
          <th scope="col" style={{ ...head, textAlign: 'right', color: '#FBBF24' }}>
            Razem
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={row.team.id}>
            <td style={cell(index, { fontSize: 20, fontWeight: 800, color: '#C7D2FE' })}>{row.place}.</td>
            <th scope="row" style={cell(index, { textAlign: 'left' })}>
              <FitText
                as="div"
                text={row.team.name}
                max={20}
                min={NAME_MIN}
                className="truncate font-bold"
                style={{ lineHeight: '1.2' }}
              />
            </th>
            {row.rounds.map((points, position) => (
              <td
                key={position}
                style={cell(index, { textAlign: 'center', fontSize: 18, color: '#E0E7FF' })}
              >
                {points}
              </td>
            ))}
            <td
              style={cell(index, {
                textAlign: 'right',
                fontSize: Math.min(24, Math.floor((rowHeight - 6) / 1.25)),
                fontWeight: 800,
                color: '#FBBF24',
              })}
            >
              {row.total}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function placesLabel(rows: FinalRow[], total: number) {
  const first = rows[0].place
  const last = rows[rows.length - 1].place
  if (first === last) return `Miejsce ${first} z ${total}`
  return `Miejsca ${first}–${last} z ${total}`
}

type FinalProps = {
  rows: FinalRow[]
  page: number
  pages: number
  total: number
  tie?: boolean
  consolation?: Team[]
  reveal?: FinalReveal
}

export function FinalSlide(props: FinalProps & { quizName: string }) {
  const { quizName, rows, page, pages, total } = props
  return (
    <SlideShell chrome={chromeOf({ kind: 'final', quizName, rows, page, pages, total })}>
      <FinalBody {...props} />
    </SlideShell>
  )
}

export function FinalBody({ rows, page, total, tie = false, consolation = [], reveal }: FinalProps) {
  if (page > 1) {
    return (
      <>
        <div className="flex min-h-0 flex-1 flex-col gap-[24px] px-[64px] pt-[28px] pb-[32px]">
          <div className="flex flex-none items-baseline justify-between gap-[16px]">
            <h1 className="text-[48px] font-extrabold">
              Pozostałe <span className="text-[#FBBF24]">miejsca</span>
            </h1>
            {rows.length > 0 && (
              <span className="text-[20px] text-[#C7D2FE]">{placesLabel(rows, total)}</span>
            )}
          </div>
          <div className="mx-auto w-[880px] max-w-full">
            <FinalTable rows={rows} budget={LATER_PAGE_BUDGET} widths={WIDE_COLUMNS} />
          </div>
        </div>
      </>
    )
  }

  const podium = rows.filter((row) => row.place <= 3)
  const others = rows.filter((row) => row.place > 3)
  const places = reveal ? reveal.places : null
  const restShown = !reveal || reveal.rest
  const complete =
    !reveal ||
    reveal.rest ||
    (others.length === 0 && podium.every((row) => reveal.places.includes(row.place)))
  const note =
    tie || consolation.length > 0 ? (
      <div data-note className={shownClass(complete, fade, others.length === 0 ? 'delay-400' : 'delay-200')}>
        {consolation.length > 0 && (
          <p className="mt-[8px] text-[15px] wrap-anywhere text-white">
            <span className="font-bold text-[#FBBF24]">Nagroda pocieszenia:</span>{' '}
            {consolation.map((team) => team.name).join(', ')}
          </p>
        )}
        {tie && (
          <p className="mt-[8px] text-[15px] text-[#C7D2FE]">
            Remis bez rozstrzygnięcia – drużyny dzielą miejsce.
          </p>
        )}
      </div>
    ) : null
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-[24px] px-[64px] pt-[28px] pb-[32px]">
        <h1 className="flex-none text-[48px] font-extrabold">
          Zwycięzcy <span className="text-[#FBBF24]">wieczoru</span>
        </h1>
        <div className="flex min-h-0 flex-1 items-end gap-[48px]">
          <div className="flex min-w-0 flex-1 flex-col">
            <Podium rows={podium} places={places} />
            {others.length === 0 && note}
          </div>
          {others.length > 0 && (
            <div
              data-rest
              className={`flex w-[440px] flex-none flex-col gap-[12px] transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none ${
                restShown ? 'visible translate-x-0 opacity-100' : 'invisible translate-x-6 opacity-0'
              }`}
            >
              <h2 className="text-[18px] font-bold text-[#C7D2FE]">Pozostałe miejsca</h2>
              <FinalTable rows={others} budget={FIRST_PAGE_BUDGET} widths={NARROW_COLUMNS} />
              {note}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
