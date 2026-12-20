import { expect, test } from 'vitest'
import { signInFailed } from './sign-in-error'

test('detects a failure reported in the query', () => {
  expect(signInFailed({ search: '?error=server_error', hash: '' })).toBe(true)
})

test('detects a failure reported in the hash', () => {
  expect(
    signInFailed({
      search: '',
      hash: '#error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange',
    }),
  ).toBe(true)
})

test('detects a failure that only has an error code', () => {
  expect(signInFailed({ search: '', hash: '#error_code=unexpected_failure' })).toBe(true)
})

test('does not count a cancelled sign-in as a failure', () => {
  expect(signInFailed({ search: '?error=access_denied', hash: '' })).toBe(false)
  expect(signInFailed({ search: '', hash: '#error=access_denied&error_code=x' })).toBe(false)
})

test('reports no failure for an ordinary address', () => {
  expect(signInFailed({ search: '', hash: '' })).toBe(false)
  expect(signInFailed({ search: '?code=abc', hash: '#section' })).toBe(false)
})
