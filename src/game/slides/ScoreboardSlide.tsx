import type { CSSProperties } from 'react'
import type { ScoreRow } from '../slide-types'
import { SCORE_PAGE_SIZE } from '../pages'
import { FitText } from './FitText'
import { SlideTopBar } from './SlideTopBar'
import { categoryColor, pad, teamColor, u } from './slide-utils'

const FULL_SIZE_ROWS = 7
const PLACE_COLORS = ['#FBBF24', '#CBD5E1', '#D97706']
const BORDER = '1px solid #312E81'

function placeColor(place: number) {
  return PLACE_COLORS[place - 1] ?? '#312E81'
}

function Change({ change }: { change: number | null }) {
  if (change === null) return null
  if (change > 0) return <span style={{ color: '#4ADE80', fontSize: u(16), fontWeight: 700 }}>▲ {change}</span>
  if (change < 0) return <span style={{ color: '#F87171', fontSize: u(16), fontWeight: 700 }}>▼ {-change}</span>
  return <span style={{ color: '#818CF8', fontSize: u(16) }}>–</span>
}

function placesLabel(page: number, pages: number, shown: number, total?: number) {
  if (pages <= 1) return null
  const first = (page - 1) * SCORE_PAGE_SIZE + 1
  const last = first + shown - 1
  const known = total ?? (page === pages ? last : null)
  return known === null ? `Miejsca ${first}–${last}` : `Miejsca ${first}–${last} z ${known}`
}

export function ScoreboardSlide({
  quizName,
  round,
  rows,
  page,
  pages,
  total,
}: {
  quizName: string
  round: 1 | 2 | 3
  rows: ScoreRow[]
  page: number
  pages: number
  total?: number
}) {
  const factor = rows.length <= FULL_SIZE_ROWS ? 1 : FULL_SIZE_ROWS / rows.length
  const categories = rows[0]?.points.length ?? round * 3
  const label = placesLabel(page, pages, rows.length, total)
  const headStyle: CSSProperties = {
    borderBottom: '2px solid #4338CA',
    fontSize: u(14),
    fontWeight: 700,
    color: '#C7D2FE',
  }
  const categoryWidth = `${42 / categories}%`

  return (
    <div className="flex h-full w-full flex-col">
      <SlideTopBar quizName={quizName} right={`Po rundzie ${round} z 3 · kategorie 1–${round * 3}`} />
      <div className="flex min-h-0 flex-1 flex-col gap-[20px] px-[64px] py-[28px]">
        <div className="flex flex-none items-baseline justify-between gap-[16px]">
          <h1 className="text-[48px] font-extrabold">
            Tabela <span className="text-[#FBBF24]">wyników</span>
          </h1>
          {label && <span className="text-[20px] text-[#C7D2FE]">{label}</span>}
        </div>
        <table
          className="w-full"
          style={
            {
              '--f': String(Number(factor.toFixed(4))),
              borderCollapse: 'separate',
              borderSpacing: 0,
              tableLayout: 'fixed',
              overflow: 'clip',
            } as CSSProperties
          }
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
              <th scope="col" style={{ ...headStyle, padding: `0 ${u(8)} ${u(12)} 0`, textAlign: 'left' }}>#</th>
              <th scope="col" style={{ ...headStyle, padding: `0 ${u(12)} ${u(12)}`, textAlign: 'left' }}>Drużyna</th>
              <th scope="col" style={{ ...headStyle, padding: `0 ${u(8)} ${u(12)}`, textAlign: 'center' }}>Zmiana</th>
              {Array.from({ length: categories }, (_, index) => (
                <th
                  key={index}
                  scope="col"
                  style={{ ...headStyle, padding: `0 ${u(8)} ${u(12)}`, textAlign: 'center' }}
                >
                  <div
                    style={{
                      height: u(5),
                      marginBottom: u(8),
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
                  padding: `0 0 ${u(12)} ${u(16)}`,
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
              const border = index === rows.length - 1 ? 'none' : BORDER
              return (
                <tr key={row.team.id}>
                  <td style={{ padding: pad(14, 8, 14, 0), borderBottom: border }}>
                    <div
                      className="flex items-center justify-center font-extrabold"
                      style={{
                        width: u(48),
                        height: u(48),
                        fontSize: u(24),
                        backgroundColor: placeColor(row.place),
                        color: row.place <= 3 ? '#1E1B4B' : '#FFFFFF',
                      }}
                    >
                      {row.place}
                    </div>
                  </td>
                  <th scope="row" style={{ padding: pad(10, 12), borderBottom: border, textAlign: 'left' }}>
                    <div className="flex items-center" style={{ gap: u(12) }}>
                      <span
                        className="flex-none"
                        style={{
                          width: u(6),
                          height: u(36),
                          backgroundColor: teamColor(row.team.color),
                        }}
                      />
                      <FitText
                        as="div"
                        text={row.team.name}
                        max={Math.floor(26 * factor)}
                        min={8}
                        className="min-w-0 flex-1 font-bold"
                        style={{ maxHeight: u(56) }}
                      />
                    </div>
                  </th>
                  <td style={{ padding: pad(10, 8), borderBottom: border, textAlign: 'center' }}>
                    <Change change={row.change} />
                  </td>
                  {row.points.map((points, cell) => (
                    <td
                      key={cell}
                      style={{
                        padding: pad(10, 8),
                        borderBottom: border,
                        textAlign: 'center',
                        fontSize: u(20),
                        fontWeight: 600,
                        color: '#E0E7FF',
                      }}
                    >
                      {points ?? 0}
                    </td>
                  ))}
                  <td
                    style={{
                      padding: `${u(10)} 0 ${u(10)} ${u(16)}`,
                      borderBottom: border,
                      textAlign: 'right',
                      fontSize: u(36),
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
      </div>
    </div>
  )
}
