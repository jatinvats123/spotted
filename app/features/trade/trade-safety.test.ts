import { describe, expect, it } from 'vitest'
import { checkQuote, walletErrorMessage } from './trade-safety'

describe('checkQuote', () => {
  it('passes a clean quote', () => {
    expect(checkQuote({ priceImpactPct: -0.12, error: null }, 0.2)).toEqual({ level: 'ok', messages: [] })
  })

  it('warns on moderate impact and on paying well above reference', () => {
    const check = checkQuote({ priceImpactPct: -1.5, error: null }, 2.5)
    expect(check.level).toBe('warn')
    expect(check.messages).toHaveLength(2)
  })

  it('blocks heavy impact even with a good premium', () => {
    expect(checkQuote({ priceImpactPct: -7, error: null }, -1).level).toBe('block')
  })

  it('blocks when Jupiter reports an order error, and stays blocked when a warning follows', () => {
    const check = checkQuote({ priceImpactPct: -1.5, error: { code: 'insufficient_funds', message: 'Not enough balance for this amount.' } }, null)
    expect(check.level).toBe('block')
    expect(check.messages[0]).toBe('Not enough balance for this amount.')
  })

  it('does not warn on a discount', () => {
    expect(checkQuote({ priceImpactPct: null, error: null }, -3).level).toBe('ok')
  })
})

describe('walletErrorMessage', () => {
  it('maps Seeker Connect error codes', () => {
    expect(walletErrorMessage({ code: 'request-declined' })).toMatch(/declined/)
    expect(walletErrorMessage({ code: 'no-wallet-found' })).toMatch(/Install/)
    expect(walletErrorMessage(new Error('boom'))).toBe('boom')
  })
})
