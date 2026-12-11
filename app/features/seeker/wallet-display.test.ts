import { expect, it } from 'vitest'
import { walletDisplayName } from './wallet-display'

it('shows the primary .skr name and falls back to the short address', () => {
  const address = '5EPRFvXZhErrUrRUyQWqqyJPb22PzXWB6tmPHj2sa9rU'
  expect(walletDisplayName(address, 'beeman.skr')).toBe('beeman.skr')
  expect(walletDisplayName(address, null)).toBe('5EPR…a9rU')
  expect(walletDisplayName(address, ' ')).toBe('5EPR…a9rU')
})
