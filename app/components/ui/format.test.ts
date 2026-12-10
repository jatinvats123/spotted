import { describe, expect, it } from 'vitest'
import { formatCompactUsd, formatSignedPct, formatUsd, shortAddress } from './format'

describe('formatUsd', () => {
  it('uses two decimals at or above a dollar', () => {
    expect(formatUsd(1234.5)).toBe('$1,234.50')
    expect(formatUsd(1)).toBe('$1.00')
  })
  it('keeps up to six significant digits below a dollar', () => {
    expect(formatUsd(0.000123456789)).toBe('$0.000123457')
    expect(formatUsd(0.5)).toBe('$0.5')
  })
  it('shows a dash for missing values and a true minus sign', () => {
    expect(formatUsd(null)).toBe('—')
    expect(formatUsd(-2.5)).toBe('−$2.50')
  })
})

describe('formatSignedPct', () => {
  it('signs gains and losses', () => {
    expect(formatSignedPct(1.239)).toBe('+1.24%')
    expect(formatSignedPct(-0.531)).toBe('−0.53%')
    expect(formatSignedPct(0)).toBe('0.00%')
    expect(formatSignedPct(null)).toBe('—')
  })
})

describe('formatCompactUsd and shortAddress', () => {
  it('formats liquidity compactly', () => {
    expect(formatCompactUsd(1_890_000)).toBe('$1.89M')
    expect(formatCompactUsd(302_150)).toBe('$302.15K')
    expect(formatCompactUsd(null)).toBe('—')
  })
  it('shortens addresses to 4…4', () => {
    expect(shortAddress('XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB')).toBe('XsDo…HzoB')
  })
})
