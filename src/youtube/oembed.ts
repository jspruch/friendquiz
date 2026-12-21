const ENDPOINT = 'https://www.youtube.com/oembed'
const COMMON = [16 / 9, 4 / 3, 1, 3 / 4, 9 / 16]
const TOLERANCE = 0.015

function snap(ratio: number) {
  const near = COMMON.find((common) => Math.abs(ratio - common) / common <= TOLERANCE)
  return near ?? ratio
}

export async function fetchFilmRatio(videoId: string, signal?: AbortSignal): Promise<number | null> {
  const film = `https://www.youtube.com/shorts/${videoId}`
  const url = `${ENDPOINT}?format=json&url=${encodeURIComponent(film)}`
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    const data: unknown = await response.json()
    const { width, height } = (data ?? {}) as { width?: unknown; height?: unknown }
    if (typeof width !== 'number' || typeof height !== 'number') return null
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
    return snap(width / height)
  } catch {
    return null
  }
}
