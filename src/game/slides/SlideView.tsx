import type { SlidePayload } from '../slide-types'
import { AnswersSlide } from './AnswersSlide'
import { CategorySlide } from './CategorySlide'
import { LobbySlide } from './LobbySlide'
import { QuestionSlide } from './QuestionSlide'

export function SlideView({ payload }: { payload: SlidePayload; paused?: boolean }) {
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
    default:
      return null
  }
}
