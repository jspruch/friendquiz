import { Input } from '@/components/ui/input'
import { useAutosavedValue } from './autosave'
import { CHOICE_KEYS, choiceLetter, optionColumn } from './choice'
import type { ChoiceKey, Question, QuestionPatch } from './types'
import { useAutosavedText } from './useAutosavedText'

function ChoiceRow({
  question,
  choice,
  correct,
  onCorrect,
  onChange,
  phone,
}: {
  question: Question
  choice: ChoiceKey
  correct: boolean
  onCorrect: (checked: boolean) => void
  onChange: (patch: QuestionPatch) => Promise<void>
  phone: boolean
}) {
  const column = optionColumn(choice)
  const letter = choiceLetter(choice)
  const option = useAutosavedText(`question:${question.id}:${column}`, question[column], (value) =>
    onChange({ [column]: value }),
  )

  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden="true" className="w-4 flex-none text-sm font-bold text-primary">
        {letter}
      </span>
      <Input
        type="text"
        maxLength={200}
        aria-label={`Odpowiedź ${letter}`}
        {...option}
        className={`h-[46px] min-w-0 flex-1 rounded-[10px] text-base font-normal text-foreground md:text-base xl:text-[15px] ${
          correct ? 'border-[#86EFAC] bg-[#F0FDF4]' : 'border-input bg-card'
        } ${phone ? 'px-3' : 'px-3.5'}`}
      />
      <label className="flex min-h-11 flex-none items-center gap-2 text-sm font-normal text-foreground">
        <input
          type="checkbox"
          aria-label={`Odpowiedź ${letter} jest poprawna`}
          checked={correct}
          onChange={(event) => onCorrect(event.target.checked)}
        />
        Poprawna
      </label>
    </div>
  )
}

export function ChoiceOptions({
  question,
  onChange,
  labelClass,
  phone = false,
}: {
  question: Question
  onChange: (patch: QuestionPatch) => Promise<void>
  labelClass: string
  phone?: boolean
}) {
  const correct = useAutosavedValue(
    `question:${question.id}:correct_option`,
    question.correct_option,
    (value) => onChange({ correct_option: value }),
    { delayMs: 0 },
  )

  return (
    <div role="group" aria-label="Odpowiedzi" className={labelClass}>
      <span aria-hidden="true">Odpowiedzi</span>
      <div className="flex flex-col gap-2">
        {CHOICE_KEYS.map((choice) => (
          <ChoiceRow
            key={choice}
            question={question}
            choice={choice}
            correct={correct.value === choice}
            onCorrect={(checked) => correct.setValue(checked ? choice : null)}
            onChange={onChange}
            phone={phone}
          />
        ))}
      </div>
    </div>
  )
}
