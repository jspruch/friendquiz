import type { CSSProperties } from 'react'
import type { ScoreRow } from '../slide-types'
import { SCORE_PAGE_SIZE } from '../pages'
import { FitText } from './FitText'
import { chromeOf } from './chrome'
import { SlideShell } from './SlideShell'
import { categoryColor, teamColor } from './slide-utils'

const DESIGN_ROW = 77
const ROWS_BUDGET = 540
const MIN_ROW = 40
const PLACE_COLORS = ['#FBBF24', '#CBD5E1', '#D97706']
const BORDER = '1px solid #312E81'
const NAME_MAX = 26
const NAME_MIN = 16

function placeColor(place: number) {
  return PLACE_COLORS[place - 1] ?? '#312E81'
}

function Change({ change }: { change: number | null }) {
  if (change === null) return null
  if (change > 0) return <span style={{ color: '#4ADE80', fontSize: 16, fontWeight: 700 }}>▲ {change}</span>
  if (change < 0) return <span style={{ color: '#F87171', fontSize: 16, fontWeight: 700 }}>▼ {-change}</span>
  return <span style={{ color: '#818CF8', fontSize: 16 }}>–</span>
}

function placesLabel(page: number, pages: number, shown: number, total: number) {
  if (pages <= 1) return null
  const first = (page - 1) * SCORE_PAGE_SIZE + 1
  if (shown === 1) return `Miejsce ${first} z ${total}`
  return `Miejsca ${first}–${first + shown - 1} z ${total}`
}

type ScoreboardProps = {
  round: 1 | 2 | 3
  rows: ScoreRow[]
  page: number
  pages: number
  total: number
}

export function ScoreboardBody({ round, rows, page, pages, total }: ScoreboardProps) {
  const rowHeight = Math.max(MIN_ROW, Math.min(DESIGN_ROW, Math.floor(ROWS_BUDGET / Math.max(1, rows.length))))
  const badge = Math.min(48, rowHeight - 8)
  const categories = rows[0]?.points.length ?? round * 3
  const label = placesLabel(page, pages, rows.length, total)
  const headStyle: CSSProperties = {
    borderBottom: '2px solid #4338CA',
    fontSize: 14,
    fontWeight: 700,
    color: '#C7D2FE',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  }
  const cell = (extra: CSSProperties = {}, index = 0): CSSProperties => ({
    height: rowHeight,
    padding: '0 8px',
    verticalAlign: 'middle',
    borderBottom: index === rows.length - 1 ? 'none' : BORDER,
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    ...extra,
  })
  const categoryWidth = `${42 / categories}%`

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-[20px] px-[64px] py-[28px]">
        <div className="flex flex-none items-baseline justify-between gap-[16px]">
          <h1 className="text-[48px] font-extrabold">
            Tabela <span className="text-[#FBBF24]">wyników</span>
          </h1>
          {label && <span className="text-[20px] text-[#C7D2FE]">{label}</span>}
        </div>
        <table
          className="w-full"
          style={{
            borderCollapse: 'separate',
            borderSpacing: 0,
            tableLayout: 'fixed',
            overflow: 'clip',
          }}
        >
          <colgroup>
            <col style={{ width: '6%' }} />
            <col style={{ width: '38%' }} />
            <col style={{ width: '8%' }} />
            {Array.from({ length: categories }, (_, index) => (
              <col key={index} style={{ width: categoryWidth }} />
            ))}
            <col style={{ width: '6%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" style={{ ...headStyle, padding: '0 8px 10px 0', textAlign: 'left' }}>#</th>
              <th scope="col" style={{ ...headStyle, padding: '0 12px 10px', textAlign: 'left' }}>Drużyna</th>
              <th scope="col" style={{ ...headStyle, padding: '0 8px 10px', textAlign: 'center' }}>Zmiana</th>
              {Array.from({ length: categories }, (_, index) => (
                <th
                  key={index}
                  scope="col"
                  style={{ ...headStyle, padding: '0 8px 10px', textAlign: 'center' }}
                >
                  <div
                    style={{
                      height: 5,
                      marginBottom: 6,
                      backgroundColor: categoryColor(index + 1),
                    }}
                  />
                  K{index + 1}
                </th>
              ))}
              <th
                scope="col"
                style={{
                  ...headStyle,
                  padding: '0 0 10px 16px',
                  textAlign: 'right',
                  color: '#FBBF24',
                }}
              >
                Razem
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.team.id}>
                <td style={cell({ padding: '0 8px 0 0' }, index)}>
                  <div
                    className="flex items-center justify-center font-extrabold"
                    style={{
                      width: badge,
                      height: badge,
                      fontSize: Math.min(24, Math.floor(badge * 0.55)),
                      backgroundColor: placeColor(row.place),
                      color: row.place <= 3 ? '#1E1B4B' : '#FFFFFF',
                    }}
                  >
                    {row.place}
                  </div>
                </td>
                <th scope="row" style={cell({ padding: '0 12px', textAlign: 'left' }, index)}>
                  <div className="flex items-center" style={{ gap: 12 }}>
                    <span
                      className="flex-none"
                      style={{
                        width: 6,
                        height: Math.min(36, rowHeight - 12),
                        backgroundColor: teamColor(row.team.color),
                      }}
                    />
                    <FitText
                      as="div"
                      text={row.team.name}
                      max={NAME_MAX}
                      min={NAME_MIN}
                      className="min-w-0 flex-1 truncate font-bold"
                      style={{ lineHeight: '1.2' }}
                    />
                  </div>
                </th>
                <td style={cell({ textAlign: 'center' }, index)}>
                  <Change change={row.change} />
                </td>
                {row.points.map((points, position) => (
                  <td
                    key={position}
                    style={cell(
                      { textAlign: 'center', fontSize: 20, fontWeight: 600, color: '#E0E7FF' },
                      index,
                    )}
                  >
                    {points ?? 0}
                  </td>
                ))}
                <td
                  style={cell(
                    {
                      padding: '0 0 0 16px',
                      textAlign: 'right',
                      fontSize: Math.min(36, Math.floor((rowHeight - 6) / 1.25)),
                      fontWeight: 800,
                      color: '#FBBF24',
                    },
                    index,
                  )}
                >
                  {row.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function ScoreboardSlide(props: ScoreboardProps & { quizName: string }) {
  const { quizName, round, rows, page, pages, total } = props
  return (
    <SlideShell chrome={chromeOf({ kind: 'scoreboard', quizName, round, rows, page, pages, total })}>
      <ScoreboardBody round={round} rows={rows} page={page} pages={pages} total={total} />
    </SlideShell>
  )
}
