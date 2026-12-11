import { describe, expect, it } from 'vitest'
import { resolvePortfolioAddress } from './portfolio-address'

const DEBUG = 'S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS'

describe('resolvePortfolioAddress', () => {
  it('uses the debug override only in development', () => {
    expect(resolvePortfolioAddress(true, DEBUG, 'wallet')).toBe(DEBUG)
    expect(resolvePortfolioAddress(false, DEBUG, 'wallet')).toBe('wallet')
  })
  it('ignores empty or malformed overrides', () => {
    expect(resolvePortfolioAddress(true, '  ', 'wallet')).toBe('wallet')
    expect(resolvePortfolioAddress(true, 'not-an-address', undefined)).toBeUndefined()
  })
})
