import type { User } from '@supabase/supabase-js'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const result = { data: null as unknown, error: null as unknown }
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    upsert: vi.fn(),
    single: vi.fn(),
  }
  const from = vi.fn()
  return { result, chain, from }
})

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from } }))

import {
  googleName,
  profileQuery,
  saveProfile,
  suggestedDisplayName,
} from './profile'

function userWith(metadata: Record<string, unknown>, email?: string) {
  return { id: 'u1', email, user_metadata: metadata } as unknown as User
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.result.data = null
  mocks.result.error = null
  const settle = () => Promise.resolve({ ...mocks.result })
  mocks.from.mockReturnValue(mocks.chain)
  mocks.chain.select.mockReturnValue(mocks.chain)
  mocks.chain.eq.mockReturnValue(mocks.chain)
  mocks.chain.upsert.mockReturnValue(mocks.chain)
  mocks.chain.maybeSingle.mockImplementation(settle)
  mocks.chain.single.mockImplementation(settle)
})

describe('profileQuery', () => {
  test('returns the profile of the given user', async () => {
    const row = { id: 'u1', display_name: 'Kuba' }
    mocks.result.data = row
    const options = profileQuery('u1')
    expect(options.queryKey).toEqual(['profile', 'u1'])
    expect(options.staleTime).toBe(Infinity)
    const data = await (options.queryFn as () => Promise<unknown>)()
    expect(mocks.from).toHaveBeenCalledWith('profiles')
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 'u1')
    expect(data).toEqual(row)
  })

  test('returns null when the user has no profile yet', async () => {
    const data = await (profileQuery('u1').queryFn as () => Promise<unknown>)()
    expect(data).toBeNull()
  })

  test('fails when the profile cannot be loaded', async () => {
    mocks.result.error = new Error('offline')
    await expect(
      (profileQuery('u1').queryFn as () => Promise<unknown>)(),
    ).rejects.toBeTruthy()
  })
})

describe('saveProfile', () => {
  test('saves the display name for the user', async () => {
    const row = { id: 'u1', display_name: 'Kuba' }
    mocks.result.data = row
    const saved = await saveProfile('u1', 'Kuba')
    expect(mocks.from).toHaveBeenCalledWith('profiles')
    expect(mocks.chain.upsert).toHaveBeenCalledWith({
      id: 'u1',
      display_name: 'Kuba',
    })
    expect(saved).toEqual(row)
  })

  test('fails when the profile cannot be saved', async () => {
    mocks.result.error = new Error('denied')
    await expect(saveProfile('u1', 'Kuba')).rejects.toBeTruthy()
  })
})

describe('google name', () => {
  test('suggests the first name from the Google account', () => {
    expect(
      suggestedDisplayName(userWith({ full_name: 'Jakub Kowalski' })),
    ).toBe('Jakub')
  })

  test('uses the name when the full name is empty', () => {
    const user = userWith({ full_name: '', name: 'Jakub Kowalski' })
    expect(googleName(user)).toBe('Jakub Kowalski')
    expect(suggestedDisplayName(user)).toBe('Jakub')
  })

  test('suggests nothing when Google gives no name', () => {
    expect(suggestedDisplayName(userWith({}))).toBe('')
  })

  test('falls back to the email when Google gives no name', () => {
    expect(googleName(userWith({}, 'kuba@example.com'))).toBe('kuba@example.com')
  })
})
