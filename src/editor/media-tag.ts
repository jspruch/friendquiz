import type { Question } from './types'

const tags = {
  text: 'bg-[#F1F5F9] text-[#334155]',
  image: 'bg-[#E0E7FF] text-[#3730A3]',
  youtube: 'bg-[#FEE2E2] text-[#991B1B]',
}

export function mediaTag(mediaType: Question['media_type'], empty: boolean) {
  return mediaType === 'image'
    ? { label: 'Obraz', className: tags.image }
    : mediaType === 'youtube'
      ? { label: 'YouTube', className: tags.youtube }
      : { label: empty ? '—' : 'Tylko tekst', className: tags.text }
}
