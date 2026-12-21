import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { MediaSection } from './MediaSection'
import { makeQuestion } from './test-helpers'
import type { Question } from './types'

function wrapper(mediaType: Question['media_type']) {
  render(
    <MediaSection
      question={makeQuestion({ media_type: mediaType })}
      onChange={vi.fn().mockResolvedValue(undefined)}
    >
      <span>treść</span>
    </MediaSection>,
  )
  return screen.getByText('treść').parentElement as HTMLElement
}

test('leaves 10 px between the switch and the YouTube section', () => {
  const element = wrapper('youtube')
  expect(element.className).toContain('gap-2.5')
  expect(element.className).not.toMatch(/(^|\s)gap-2(\s|$)/)
})

test('leaves 8 px between the switch and the image section', () => {
  const element = wrapper('image')
  expect(element.className).toMatch(/(^|\s)gap-2(\s|$)/)
  expect(element.className).not.toContain('gap-2.5')
})
