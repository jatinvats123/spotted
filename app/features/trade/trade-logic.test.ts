import { describe, expect, it } from 'vitest'
import { footerState, limitSellAmount, maxBuyUsd, quoteCountdown, sellAmountRaw, sellPriceUsd, verdictForPremium, type FooterInput } from './trade-logic'

describe('verdictForPremium', () => {
  it('matches the server thresholds', () => {
    expect(verdictForPremium(0.2)).toBe('fair')
    expect(verdictForPremium(-0.49)).toBe('fair')
    expect(verdictForPremium(1)).toBe('slight_premium')
    expect(verdictForPremium(-1.5)).toBe('slight_discount')
    expect(verdictForPremium(2)).toBe('premium')
    expect(verdictForPremium(-3)).toBe('discount')
    expect(verdictForPremium(null)).toBeNull()
  })
})

describe('sellAmountRaw', () => {
  it('takes a share of the raw balance without floats', () => {
    expect(sellAmountRaw('123456789012345678901', 25)).toBe(30864197253086419725n)
    expect(sellAmountRaw('1000', 100)).toBe(1000n)
    expect(sellAmountRaw('3', 50)).toBe(1n)
  })
  it('returns zero for missing or bad input', () => {
    expect(sellAmountRaw(null, 50)).toBe(0n)
    expect(sellAmountRaw('1.5', 50)).toBe(0n)
    expect(sellAmountRaw('100', 0)).toBe(0n)
  })
})

describe('maxBuyUsd', () => {
  it('covers the balance minus the reserve, capped at $500', () => {
    expect(maxBuyUsd(12.345, 1, 0)).toBe(12.34)
    expect(maxBuyUsd(1, 150, 0.01)).toBe(148.5)
    expect(maxBuyUsd(10_000, 1, 0)).toBe(500)
    expect(maxBuyUsd(0.005, 150, 0.01)).toBe(0)
    expect(maxBuyUsd(undefined, 1, 0)).toBeNull()
    expect(maxBuyUsd(5, null, 0)).toBeNull()
  })
})

describe('limitSellAmount', () => {
  it('uses the largest whole base-unit amount within $10,000 even when 25% is too large', () => {
    const quarter = sellAmountRaw('1000000000000000', 25)
    const result = limitSellAmount(quarter, 340.41, 6)
    expect(result).toEqual({ amount: 29_376_340n, capped: true })
    expect(result.amount * 34_041n).toBeLessThanOrEqual(1_000_000_000_000n)
    expect((result.amount + 1n) * 34_041n).toBeGreaterThan(1_000_000_000_000n)
  })

  it('supports exponent notation and preserves amounts already within the limit', () => {
    expect(limitSellAmount(10n ** 20n, 1e-7, 6)).toEqual({ amount: 10n ** 17n, capped: true })
    expect(limitSellAmount(100n, 100, 0)).toEqual({ amount: 100n, capped: false })
    expect(limitSellAmount(100n, null, 0)).toEqual({ amount: 100n, capped: false })
  })
})

describe('quoteCountdown', () => {
  it('counts down to the next refresh', () => {
    expect(quoteCountdown(1_000, 1_000)).toBe(15)
    expect(quoteCountdown(1_000, 10_500)).toBe(6)
    expect(quoteCountdown(1_000, 20_000)).toBe(0)
    expect(quoteCountdown(0, 5)).toBe(15)
  })
})

describe('sellPriceUsd', () => {
  it('values the receive token and divides by the stock tokens sold', () => {
    expect(sellPriceUsd(2, 4, 175, 200)).toBe(350)
    expect(sellPriceUsd(2, 4, null, 600)).toBe(300)
    expect(sellPriceUsd(2, 4, null, null)).toBeNull()
    expect(sellPriceUsd(0, 4, 175, null)).toBeNull()
  })
})

describe('footerState', () => {
  const base: FooterInput = {
    side: 'buy', connected: true, devnet: false, hasQuote: true, blocked: false, short: false, payToken: 'USDC',
    noticeAcknowledged: true, ownsHolding: true,
  }
  it('asks to connect first', () => {
    expect(footerState({ ...base, connected: false })).toEqual({ kind: 'connect' })
  })
  it('paper spots on devnet buys and asks for mainnet to sell', () => {
    expect(footerState({ ...base, devnet: true })).toEqual({ kind: 'paper', disabled: false })
    expect(footerState({ ...base, devnet: true, side: 'sell' })).toEqual({ kind: 'switch-to-mainnet' })
  })
  it('explains why the hold button is disabled', () => {
    expect(footerState({ ...base, short: true })).toEqual({ kind: 'hold', label: 'Not enough USDC', disabled: true })
    expect(footerState({ ...base, noticeAcknowledged: false }).kind).toBe('hold')
    expect(footerState({ ...base, blocked: true })).toEqual({ kind: 'hold', label: 'Quote blocked: see above', disabled: true })
    expect(footerState({ ...base, side: 'sell', ownsHolding: false })).toEqual({ kind: 'hold', label: 'Connect the wallet that holds it', disabled: true })
  })
  it('enables hold to buy and hold to sell', () => {
    expect(footerState(base)).toEqual({ kind: 'hold', label: 'Hold to buy', disabled: false })
    expect(footerState({ ...base, side: 'sell' })).toEqual({ kind: 'hold', label: 'Hold to sell', disabled: false })
  })
})
