export type ImageStatus = {
  uploading: boolean
  error: 'type' | 'size' | 'upload' | null
  version: number
}

export const idleImage: ImageStatus = { uploading: false, error: null, version: 0 }
