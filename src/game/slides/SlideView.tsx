import type { SlidePayload } from '../slide-types'
import { AnswersBody } from './AnswersSlide'
import { CategoryBody } from './CategorySlide'
import { chromeOf } from './chrome'
import { FinalBody } from './FinalSlide'
import { LobbyBody } from './LobbySlide'
import type { ClipControl } from './MediaFrames'
import { QuestionBody } from './QuestionSlide'
import { ScoreboardBody } from './ScoreboardSlide'
import { SlideShell } from './SlideShell'
import { TieBreakAnswerBody } from './TieBreakAnswerSlide'
import { TieBreakQuestionBody } from './TieBreakQuestionSlide'

type Props = { payload: SlidePayload; clip?: ClipControl; still?: boolean }

export function SlideBody({ payload, clip, still }: Props) {
  switch (payload.kind) {
    case 'lobby':
      return <LobbyBody quizName={payload.quizName} teams={payload.teams} />
    case 'category':
      return <CategoryBody position={payload.position} name={payload.name} />
    case 'question':
      return (
        <QuestionBody
          categoryPosition={payload.categoryPosition}
          number={payload.number}
          text={payload.text}
          media={payload.media}
          options={payload.options}
          clip={clip}
          still={still}
        />
      )
    case 'answers':
      return <AnswersBody round={payload.round} categories={payload.categories} />
    case 'scoreboard':
      return (
        <ScoreboardBody
          round={payload.round}
          rows={payload.rows}
          page={payload.page}
          pages={payload.pages}
          total={payload.total}
        />
      )
    case 'tiebreak-question':
      return (
        <TieBreakQuestionBody text={payload.text} media={payload.media} clip={clip} still={still} />
      )
    case 'tiebreak-answer':
      return (
        <TieBreakAnswerBody text={payload.text} answer={payload.answer} guesses={payload.guesses} />
      )
    case 'final':
      return (
        <FinalBody
          rows={payload.rows}
          page={payload.page}
          pages={payload.pages}
          total={payload.total}
          tie={payload.tie ?? false}
          consolation={payload.consolation ?? []}
          reveal={payload.reveal}
        />
      )
  }
}

export function SlideView(props: Props) {
  return (
    <SlideShell chrome={chromeOf(props.payload)}>
      <SlideBody {...props} />
    </SlideShell>
  )
}
