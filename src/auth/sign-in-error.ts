export function signInFailed({
  search,
  hash,
}: {
  search: string
  hash: string
}): boolean {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const read = (key: string) => query.get(key) ?? fragment.get(key)
  const error = read('error')
  if (error === 'access_denied') return false
  return Boolean(error || read('error_description') || read('error_code'))
}
