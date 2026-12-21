import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { checkImage, forgetImageUrl, ImageError, imageUrl } from './images'
import type { Question } from './types'

const TYPE_ERROR = 'Ten plik nie jest obrazem JPG, PNG, GIF ani WebP.'
const SIZE_ERROR = 'Obraz może mieć maksymalnie 10 MB.'
const UPLOAD_ERROR = 'Nie udało się wysłać obrazu. Spróbuj ponownie.'

type Loaded = { path: string; version: number; url: string }

export function ImageEditor({
  question,
  onUpload,
}: {
  question: Question
  onUpload: (file: File) => Promise<void>
}) {
  const path = question.image_path
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const retried = useRef(false)
  const calls = useRef(0)
  const picker = useRef<HTMLInputElement>(null)

  function load(target: string, current: number, isCancelled: () => boolean = () => false) {
    imageUrl(target).then(
      (url) => {
        if (!isCancelled()) setLoaded({ path: target, version: current, url })
      },
      () => undefined,
    )
  }

  useEffect(() => {
    if (!path) return
    let cancelled = false
    retried.current = false
    load(path, version, () => cancelled)
    return () => {
      cancelled = true
    }
  }, [path, version])

  const url = loaded && loaded.path === path && loaded.version === version ? loaded.url : null

  function onImageError() {
    if (!path || retried.current) return
    retried.current = true
    forgetImageUrl(path)
    load(path, version)
  }

  async function send(file: File) {
    try {
      checkImage(file)
    } catch (failure) {
      setError(failure instanceof ImageError && failure.code === 'size' ? SIZE_ERROR : TYPE_ERROR)
      return
    }
    calls.current += 1
    const id = calls.current
    setError(null)
    setUploading(true)
    try {
      await onUpload(file)
      if (id !== calls.current) return
      setVersion((current) => current + 1)
      setUploading(false)
    } catch {
      if (id !== calls.current) return
      setError(UPLOAD_ERROR)
      setUploading(false)
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void send(file)
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-stretch gap-4">
        {path && (
          <div className="relative aspect-video min-w-0 flex-[0_1_260px] overflow-hidden rounded-[10px] bg-[#E0E7FF]">
            {url && (
              <img
                src={url}
                alt={question.image_name ?? 'Obraz do pytania'}
                onError={onImageError}
                onLoad={() => {
                  retried.current = false
                }}
                className="absolute inset-0 size-full object-contain"
              />
            )}
            {question.image_name && (
              <span className="absolute bottom-2 left-2 max-w-[calc(100%-16px)] truncate rounded-[4px] bg-card px-2 py-0.5 text-xs">
                {question.image_name}
              </span>
            )}
          </div>
        )}
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
          className="flex min-w-0 flex-[1_1_220px] flex-col items-center justify-center gap-1.5 rounded-[10px] border-2 border-dashed border-[#A5B4FC] bg-background p-4 text-center"
        >
          <span className="text-sm font-semibold text-secondary-foreground">
            {uploading ? 'Wysyłanie…' : path ? 'Upuść obraz, aby podmienić' : 'Upuść obraz tutaj'}
          </span>
          <span className="text-xs text-muted-foreground">JPG, PNG, GIF, WebP · do 10 MB</span>
          <Button
            type="button"
            variant="outline"
            onClick={() => picker.current?.click()}
            className="h-auto min-h-10 rounded-[10px] border-input bg-card px-3.5 text-[13px] font-medium text-secondary-foreground"
          >
            Wybierz plik
          </Button>
          <input
            ref={picker}
            type="file"
            aria-label="Plik obrazu"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void send(file)
            }}
          />
        </div>
      </div>
      {error && (
        <span role="alert" className="text-[13px] text-destructive">
          {error}
        </span>
      )}
    </div>
  )
}
