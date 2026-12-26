import { Fragment } from 'react'
import { parseRich } from './rich-answer'

export function RichText({ value }: { value: string }) {
  return (
    <>
      {parseRich(value).map((part, index) =>
        part.bold ? (
          <strong key={index} className="font-bold">
            {part.text}
          </strong>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  )
}
