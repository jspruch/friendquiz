import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrl: () => Promise.resolve({ data: { signedUrl: 'https://s/1' }, error: null }),
      }),
    },
  },
}))

vi.mock('./YouTubePreview', () => ({ YouTubePreview: () => <div /> }))

import { idleImage } from './image-status'
import { MediaEditor } from './MediaEditor'
import { makeQuestion } from './test-helpers'
import type { Question } from './types'

function setup(question: Question) {
  render(
    <MediaEditor
      question={question}
      image={idleImage}
      onChange={vi.fn().mockResolvedValue(undefined)}
      onUpload={vi.fn()}
    />,
  )
}

test('shows the image editor for an image question', () => {
  setup(makeQuestion({ media_type: 'image' }))
  expect(screen.getByRole('button', { name: 'Wybierz plik' })).toBeTruthy()
})

test('shows the YouTube editor for a YouTube question', () => {
  setup(makeQuestion({ media_type: 'youtube' }))
  expect(screen.getByRole('button', { name: 'Wczytaj' })).toBeTruthy()
})

test('shows nothing for a question without media', () => {
  setup(makeQuestion({ media_type: 'none', image_path: 'u/q/x.png' }))
  expect(screen.queryByRole('button', { name: 'Wybierz plik' })).toBeNull()
})
