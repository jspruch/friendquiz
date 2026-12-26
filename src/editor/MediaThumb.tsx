import { useEffect, useRef, useState, type ReactNode } from 'react'
import { forgetImageUrl, imageUrl } from './images'
import type { Question } from './types'
import { youTubeId } from './youtube'

type Loaded = { path: string; version: number; url: string }

function useSignedUrl(path: string | null, version: number) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const retried = useRef(false)

  function load(target: string, current: number, isCancelled: () => boolean = () => false) {
    imageUrl(target).then(
      (url) => {
        if (!isCancelled()) setLoaded({ path: target, version: current, url })
      },
      () => {
        if (!isCancelled()) setFailed(target)
      },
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

  function onError() {
    if (!path) return
    if (retried.current) {
      setFailed(path)
      return
    }
    retried.current = true
    forgetImageUrl(path)
    load(path, version)
  }

  return { url, failed: path !== null && failed === path, onError }
}

export function MediaThumb({
  question,
  version,
  label,
  fallback,
  className,
}: {
  question: Pick<Question, 'media_type' | 'image_path' | 'youtube_url'>
  version: number
  label: string
  fallback: ReactNode
  className: string
}) {
  const path = question.media_type === 'image' ? question.image_path : null
  const videoId =
    question.media_type === 'youtube' && question.youtube_url ? youTubeId(question.youtube_url) : null
  const image = useSignedUrl(path, version)
  const [brokenVideo, setBrokenVideo] = useState<string | null>(null)

  if (path && !image.failed) {
    return (
      <span className={`block flex-none overflow-hidden rounded-[8px] bg-[#E0E7FF] ${className}`}>
        {image.url && (
          <img
            src={image.url}
            alt={label}
            onError={image.onError}
            className="block h-full w-full object-cover"
          />
        )}
      </span>
    )
  }

  if (videoId && brokenVideo !== videoId) {
    return (
      <span className={`block flex-none overflow-hidden rounded-[8px] bg-[#FEE2E2] ${className}`}>
        <img
          src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
          alt={label}
          onError={() => setBrokenVideo(videoId)}
          className="block h-full w-full object-cover"
        />
      </span>
    )
  }

  return fallback
}
