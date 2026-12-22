import type { SlidePayload } from '../slide-types'
import { AnswersSlide } from './AnswersSlide'
import { CategorySlide } from './CategorySlide'
import { LobbySlide } from './LobbySlide'
import { FinalSlide } from './FinalSlide'
import type { ClipControl } from './MediaFrames'
import { QuestionSlide } from './QuestionSlide'
import { ScoreboardSlide } from './ScoreboardSlide'
import { TieBreakAnswerSlide } from './TieBreakAnswerSlide'
import { TieBreakQuestionSlide } from './TieBreakQuestionSlide'

export function SlideView({
  payload,
  clip,
  still,
}: {
  payload: SlidePayload
  clip?: ClipControl
  still?: boolean
}) {
  switch (payload.kind) {
    case 'lobby':
      return <LobbySlide quizName={payload.quizName} teams={payload.teams} />
    case 'category':
      return (
        <CategorySlide quizName={payload.quizName} position={payload.position} name={payload.name} />
      )
    case 'question':
      return (
        <QuestionSlide
          categoryPosition={payload.categoryPosition}
          categoryName={payload.categoryName}
          number={payload.number}
          text={payload.text}
          media={payload.media}
          clip={clip}
          still={still}
        />
      )
    case 'answers':
      return (
        <AnswersSlide
          quizName={payload.quizName}
          round={payload.round}
          categories={payload.categories}
        />
      )
    case 'scoreboard':
      return (
        <ScoreboardSlide
          quizName={payload.quizName}
          round={payload.round}
          rows={payload.rows}
          page={payload.page}
          pages={payload.pages}
          total={payload.total}
        />
      )
    case 'tiebreak-question':
      return (
        <TieBreakQuestionSlide
          quizName={payload.quizName}
          text={payload.text}
          media={payload.media}
          clip={clip}
          still={still}
        />
      )
    case 'tiebreak-answer':
      return (
        <TieBreakAnswerSlide
          quizName={payload.quizName}
          text={payload.text}
          answer={payload.answer}
          guesses={payload.guesses}
        />
      )
    case 'final':
      return (
        <FinalSlide
          quizName={payload.quizName}
          rows={payload.rows}
          page={payload.page}
          pages={payload.pages}
          total={payload.total}
          tie={payload.tie ?? false}
          consolation={payload.consolation ?? []}
        />
      )
  }
}
