import { defineConfig } from '@playwright/test'

const PORT = 4417
const ORIGIN = `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: 'e2e-results',
  timeout: 170_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: ORIGIN,
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    locale: 'pl-PL',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm exec vite build --outDir e2e-dist --emptyOutDir && pnpm exec vite preview --outDir e2e-dist --port ${PORT} --strictPort`,
    url: ORIGIN,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: ORIGIN,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
    },
  },
})
