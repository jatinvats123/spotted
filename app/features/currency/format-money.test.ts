import { describe, expect, it } from 'vitest'
import { formatMoney, isSupportedCurrency, SUPPORTED_CURRENCIES } from './format-money'
import { queryKeys } from '@/features/data/query-keys'

describe('formatMoney', () => {
  it('formats USD with 2 decimals at or above $1', () => {
    expect(formatMoney(347.762, 'USD', 1)).toBe('$347.76')
    expect(formatMoney(1, 'USD', 1)).toBe('$1.00')
    expect(formatMoney(0, 'USD', 1)).toBe('$0.00')
  })

  it('keeps 6 significant digits below $1', () => {
    expect(formatMoney(0.000123456789, 'USD', 1)).toBe('$0.000123457')
  })

  it('converts with the rate', () => {
    expect(formatMoney(5, 'INR', 92.73)).toBe('₹463.65')
    expect(formatMoney(10, 'EUR', 0.929)).toBe('€9.29')
  })

  it('drops minor units for JPY, KRW, IDR and VND', () => {
    expect(formatMoney(347.76, 'JPY', 161.66)).toBe('¥56,219')
    expect(formatMoney(5, 'IDR', 18380.63)).toBe('IDR\u00a091,903')
  })

  it('signs and compacts', () => {
    expect(formatMoney(-12.4, 'USD', 1)).toBe('−$12.40')
    expect(formatMoney(12.4, 'USD', 1, { signed: true })).toBe('+$12.40')
    expect(formatMoney(1_902_368, 'USD', 1, { compact: true })).toBe('$1.9M')
    expect(formatMoney(999, 'USD', 1, { compact: true })).toBe('$999.00')
    expect(formatMoney(9_837_028.34, 'USD', 1, { compact: true })).toBe('$9.84M')
    expect(formatMoney(-12_500, 'USD', 1, { compact: true })).toBe('−$12.5K')
    expect(formatMoney(2_000_000, 'EUR', 1, { compact: true }, 'de-DE')).toBe('2M\u00a0€')
  })

  it('converts USD liquidity before applying INR compact units', () => {
    expect(formatMoney(1_900_000, 'INR', 92.38, { compact: true })).toBe('₹175.52M')
    expect(formatMoney(null, 'INR', 92.38, { compact: true })).toBe('—')
  })

  it('shows a dash for missing values or rates', () => {
    expect(formatMoney(null, 'USD', 1)).toBe('—')
    expect(formatMoney(undefined, 'USD', 1)).toBe('—')
    expect(formatMoney(5, 'INR', 0)).toBe('—')
  })

  it('supports USD and the 19 other currencies', () => {
    expect(SUPPORTED_CURRENCIES).toHaveLength(20)
    expect(isSupportedCurrency('inr')).toBe(true)
    expect(isSupportedCurrency('CHF')).toBe(false)
    expect(isSupportedCurrency(null)).toBe(false)
  })
})

describe('queryKeys', () => {
  it('builds stable keys', () => {
    expect(queryKeys.stock('tesla')).toEqual(['stock', 'tesla'])
    expect(queryKeys.ohlcv('mint', '1W')).toEqual(['token-ohlcv', 'mint', '1W'])
    expect(queryKeys.portfolio('addr')).toEqual(['portfolio', 'addr'])
    expect(queryKeys.discover()).toEqual(queryKeys.discover())
  })
  it('formats amounts below $1 with cents when asked', () => {
    expect(formatMoney(0.858522, 'USD', 1, { cents: true })).toBe('$0.86')
    expect(formatMoney(0.858522, 'USD', 1)).toBe('$0.858522')
  })
})
