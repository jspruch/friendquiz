import type { CSSProperties } from 'react'
import type { FinalRow } from '../slide-types'
import { FitText } from './FitText'
import { SlideTopBar } from './SlideTopBar'
import { pad, teamColor, u } from './slide-utils'

const FULL_SIZE_ROWS = 10
const STEPS = [
  { place: 2, order: 0, color: '#CBD5E1', height: 290, name: 24, points: 34 },
  { place: 1, order: 1, color: '#FBBF24', height: 360, name: 30, points: 44 },
  { place: 3, order: 2, color: '#D97706', height: 230, name: 24, points: 34 },
]

function Crown() {
  return (
    <svg data-crown width="40" height="40" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" fill="#FBBF24" />
    </svg>
  )
}

function Block({ row, step }: { row: FinalRow; step: (typeof STEPS)[number] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-[10px]">
      {step.place === 1 && <Crown />}
      <FitText
        as="div"
        text={row.team.name}
        max={step.name}
        min={10}
        className="max-h-[3.7em] w-full text-center font-extrabold"
      />
      <div className="font-extrabold text-[#FBBF24]" style={{ fontSize: step.points }}>
        {row.total} <span className="text-[18px] font-medium text-[#C7D2FE]">pkt</span>
      </div>
      <div
        className="flex w-full items-start justify-center border-t-8 pt-[16px] text-[64px] font-extrabold text-[#1E1B4B]"
        style={{
          height: step.height,
          backgroundColor: step.color,
          borderTopColor: teamColor(row.team.color),
        }}
      >
        {step.place}
      </div>
    </div>
  )
}

function Podium({ rows }: { rows: FinalRow[] }) {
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
            <Block key={row.team.id} row={row} step={step} />
          ))}
        </div>
      ))}
    </div>
  )
}

function FinalTable({ rows }: { rows: FinalRow[] }) {
  const factor = rows.length <= FULL_SIZE_ROWS ? 1 : FULL_SIZE_ROWS / rows.length
  const head: CSSProperties = {
    borderBottom: '2px solid #4338CA',
    fontSize: u(13),
    color: '#C7D2FE',
    fontWeight: 700,
  }
  const border = '1px solid #312E81'
  return (
    <table
      className="w-full"
      style={
        {
          '--f': String(Number(factor.toFixed(4))),
          borderCollapse: 'separate',
          borderSpacing: 0,
          overflow: 'clip',
        } as CSSProperties
      }
    >
      <thead>
        <tr>
          <th scope="col" style={{ ...head, width: '12%', padding: `0 ${u(12)} ${u(8)}`, textAlign: 'left' }}>#</th>
          <th scope="col" style={{ ...head, width: '48%', padding: `0 ${u(12)} ${u(8)}`, textAlign: 'left' }}>Drużyna</th>
          {['R1', 'R2', 'R3'].map((label) => (
            <th
              key={label}
              scope="col"
              style={{ ...head, width: '10%', padding: `0 ${u(12)} ${u(8)}`, textAlign: 'center' }}
            >
              {label}
            </th>
          ))}
          <th
            scope="col"
            style={{
              ...head,
              width: '10%',
              padding: `0 ${u(12)} ${u(8)}`,
              textAlign: 'right',
              color: '#FBBF24',
            }}
          >
            Razem
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const bottom = index === rows.length - 1 ? 'none' : border
          return (
            <tr key={row.team.id}>
              <td
                style={{
                  padding: pad(10, 12),
                  borderBottom: bottom,
                  fontSize: u(20),
                  fontWeight: 800,
                  color: '#C7D2FE',
                }}
              >
                {row.place}.
              </td>
              <th scope="row" style={{ padding: pad(10, 12), borderBottom: bottom, textAlign: 'left' }}>
                <FitText
                  as="div"
                  text={row.team.name}
                  max={Math.floor(20 * factor)}
                  min={8}
                  className="max-h-[2.5em] font-bold"
                />
              </th>
              {row.rounds.map((points, cell) => (
                <td
                  key={cell}
                  style={{
                    padding: pad(10, 12),
                    borderBottom: bottom,
                    textAlign: 'center',
                    fontSize: u(18),
                    color: '#E0E7FF',
                  }}
                >
                  {points}
                </td>
              ))}
              <td
                style={{
                  padding: pad(10, 12),
                  borderBottom: bottom,
                  textAlign: 'right',
                  fontSize: u(24),
                  fontWeight: 800,
                  color: '#FBBF24',
                }}
              >
                {row.total}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function FinalSlide({
  quizName,
  rows,
  page,
}: {
  quizName: string
  rows: FinalRow[]
  page: number
  pages: number
}) {
  const header = <SlideTopBar quizName={quizName} right="Wyniki końcowe · maks. 45 pkt" />

  if (page > 1) {
    const first = rows[0]?.place
    const last = rows[rows.length - 1]?.place
    return (
      <div className="flex h-full w-full flex-col">
        {header}
        <div className="flex min-h-0 flex-1 flex-col gap-[24px] px-[64px] pt-[28px] pb-[32px]">
          <div className="flex flex-none items-baseline justify-between gap-[16px]">
            <h1 className="text-[48px] font-extrabold">
              Pozostałe <span className="text-[#FBBF24]">miejsca</span>
            </h1>
            {rows.length > 0 && (
              <span className="text-[20px] text-[#C7D2FE]">
                Miejsca {first}–{last}
              </span>
            )}
          </div>
          <div className="mx-auto w-[880px] max-w-full">
            <FinalTable rows={rows} />
          </div>
        </div>
      </div>
    )
  }

  const podium = rows.filter((row) => row.place <= 3)
  const others = rows.filter((row) => row.place > 3)
  return (
    <div className="flex h-full w-full flex-col">
      {header}
      <div className="flex min-h-0 flex-1 flex-col gap-[24px] px-[64px] pt-[28px] pb-[32px]">
        <h1 className="flex-none text-[48px] font-extrabold">
          Zwycięzcy <span className="text-[#FBBF24]">wieczoru</span>
        </h1>
        <div className="flex min-h-0 flex-1 items-end gap-[48px]">
          <div className="flex min-w-0 flex-1 flex-col">
            <Podium rows={podium} />
          </div>
          {others.length > 0 && (
            <div className="flex w-[440px] flex-none flex-col gap-[12px]">
              <h2 className="text-[18px] font-bold text-[#C7D2FE]">Pozostałe miejsca</h2>
              <FinalTable rows={others} />
              <p className="mt-[8px] text-[15px] text-[#C7D2FE]">Remis? Rozstrzyga dogrywka.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
