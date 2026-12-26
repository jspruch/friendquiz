import { Button } from '@/components/ui/button'
import { isBlank } from './blank'
import { editButtonId } from './clear-button-id'
import { MediaThumb } from './MediaThumb'
import { mediaTag } from './media-tag'
import type { Question } from './types'

export function QuestionRow({
  id,
  number,
  text,
  mediaType,
  imagePath = null,
  youtubeUrl = null,
  imageVersion = 0,
  onEdit,
  phone = false,
}: {
  id?: string
  number: number
  text: string
  mediaType: Question['media_type']
  imagePath?: string | null
  youtubeUrl?: string | null
  imageVersion?: number
  onEdit: () => void
  phone?: boolean
}) {
  const empty = isBlank(text)
  const tag = mediaTag(mediaType, empty)
  const placeholder = mediaType === 'none' ? 'Puste – dodaj pytanie' : 'Bez treści'
  const media = { media_type: mediaType, image_path: imagePath, youtube_url: youtubeUrl }
  const buttonId = id === undefined ? undefined : editButtonId(id)

  if (phone) {
    return (
      <button
        type="button"
        id={buttonId}
        aria-label={`Edytuj pytanie ${number}`}
        onClick={onEdit}
        className="flex min-h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-[12px] border border-border bg-card px-3.5 text-left text-foreground"
      >
        <span className="text-[13px] font-bold text-primary">P{number}</span>
        <span
          className={`min-w-0 flex-1 truncate text-sm ${empty ? 'text-muted-foreground' : 'text-[#374151]'}`}
        >
          {empty ? placeholder : text}
        </span>
        <MediaThumb
          question={media}
          version={imageVersion}
          label={tag.label}
          fallback={null}
          className="h-9 w-16"
        />
        <span aria-hidden="true" className="text-base text-muted-foreground">
          ›
        </span>
      </button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-card px-5 py-3.5">
      <span className="flex-none text-sm font-bold text-primary">P{number}</span>
      <span
        className={`min-w-0 flex-[1_1_260px] text-sm wrap-anywhere ${empty ? 'text-muted-foreground' : 'text-foreground'}`}
      >
        {empty ? placeholder : text}
      </span>
      <MediaThumb
        question={media}
        version={imageVersion}
        label={tag.label}
        fallback={
          mediaType === 'none' ? null : (
            <span className={`rounded-[999px] px-2.5 py-1 text-xs font-semibold ${tag.className}`}>
              {tag.label}
            </span>
          )
        }
        className="h-11 w-[78px] xl:h-10 xl:w-[71px]"
      />
      <Button
        type="button"
        variant="outline"
        id={buttonId}
        aria-label={`Edytuj pytanie ${number}`}
        onClick={onEdit}
        className="h-auto min-h-11 xl:min-h-10 rounded-[10px] border-input bg-card px-3.5 text-[13px] font-medium text-secondary-foreground"
      >
        Edytuj
      </Button>
    </div>
  )
}
