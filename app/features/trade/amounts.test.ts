import { describe, expect, it } from 'vitest'
import { baseUnitsToNumber, executionPriceUsd, formatTokenAmount, premiumPct, usdToBaseUnits } from './amounts'

describe('usdToBaseUnits', () => {
  it('converts USD to USDC base units (6 decimals)', () => {
    expect(usdToBaseUnits(5, 1, 6)).toBe(5_000_000n)
  })

  it('converts USD to SOL lamports at a price, rounding down', () => {
    // $10 at $150/SOL = 0.0666666666... SOL → 66_666_666 lamports
    expect(usdToBaseUnits(10, 150, 9)).toBe(66_666_666n)
  })

  it('never rounds up', () => {
    // $1 at $3/token = 0.333333 (6dp) — not 0.333334
    expect(usdToBaseUnits(1, 3, 6)).toBe(333_333n)
  })

  it('returns 0 for invalid input', () => {
    expect(usdToBaseUnits(0, 1, 6)).toBe(0n)
    expect(usdToBaseUnits(5, 0, 6)).toBe(0n)
    expect(usdToBaseUnits(Number.NaN, 1, 6)).toBe(0n)
    expect(usdToBaseUnits(5, 1, -1)).toBe(0n)
  })
})

describe('baseUnitsToNumber', () => {
  it('handles strings, bigints and leading zeros', () => {
    expect(baseUnitsToNumber('1418697', 8)).toBeCloseTo(0.01418697, 10)
    expect(baseUnitsToNumber(5_000_000n, 6)).toBe(5)
    expect(baseUnitsToNumber('7', 0)).toBe(7)
    expect(baseUnitsToNumber('0', 9)).toBe(0)
  })
})

describe('executionPriceUsd', () => {
  it('is USD in per output token', () => {
    // $5 → 0.01418697 TSLAx ≈ $352.44
    expect(executionPriceUsd(5, '1418697', 8)).toBeCloseTo(352.44, 1)
  })

  it('is null without usable inputs', () => {
    expect(executionPriceUsd(null, '1', 8)).toBeNull()
    expect(executionPriceUsd(5, '0', 8)).toBeNull()
  })
})

describe('premiumPct', () => {
  it('is signed percent vs reference', () => {
    expect(premiumPct(101, 100)).toBeCloseTo(1)
    expect(premiumPct(99.5, 100)).toBeCloseTo(-0.5)
  })

  it('is null without a reference', () => {
    expect(premiumPct(100, undefined)).toBeNull()
    expect(premiumPct(100, 0)).toBeNull()
    expect(premiumPct(null, 100)).toBeNull()
  })
})

describe('formatTokenAmount', () => {
  it('uses more precision for small amounts', () => {
    expect(formatTokenAmount(0.01418697)).toBe('0.014187')
    expect(formatTokenAmount(1234.5678)).toBe('1,234.57')
    expect(formatTokenAmount(0)).toBe('0')
  })
})
