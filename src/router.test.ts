import { afterEach, expect, test, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: {}, from: vi.fn(), rpc: vi.fn() },
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

test('has the slide preview route during development', async () => {
  vi.stubEnv('DEV', true)
  vi.resetModules()
  const { previewRoutes } = await import('./router')
  const paths = previewRoutes.map((route) => (route.options as { path?: string }).path)
  expect(paths).toEqual(['/podglad-slajdow'])
})

test('has no slide preview route in a production build', async () => {
  vi.stubEnv('DEV', false)
  vi.resetModules()
  const { previewRoutes } = await import('./router')
  expect(previewRoutes).toEqual([])
})
