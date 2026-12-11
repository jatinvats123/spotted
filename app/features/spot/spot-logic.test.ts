import { describe, expect, it } from 'vitest'
import { confidenceMeta, liquidityLabel, SCAN_LIMIT_MESSAGE, scanErrorMessage, stepsAfterIdentify } from './spot-logic'

describe('confidenceMeta', () => {
  it('maps model confidence to a badge', () => {
    expect(confidenceMeta('high')).toEqual({ label: 'Strong match', tone: 'accent' })
    expect(confidenceMeta('medium')).toEqual({ label: 'Likely match', tone: 'neutral' })
    expect(confidenceMeta('low')).toEqual({ label: 'Unsure', tone: 'warn' })
    expect(confidenceMeta(undefined).label).toBe('Unsure')
  })
})

describe('scanErrorMessage', () => {
  it('shows the scan limit for 429', () => {
    const error = Object.assign(new Error('Too many scans.'), { status: 429 })
    expect(scanErrorMessage(error)).toBe(SCAN_LIMIT_MESSAGE)
  })
  it('passes other messages through', () => {
    expect(scanErrorMessage(Object.assign(new Error('Busy'), { status: 503 }))).toBe('Busy')
    expect(scanErrorMessage('nope')).toBe('The scan failed. Try again.')
  })
})

describe('stepsAfterIdentify', () => {
  it('never claims a match the response does not have', () => {
    expect(stepsAfterIdentify(true)).toEqual({ identify: 'done', match: 'done', liquidity: 'active' })
    expect(stepsAfterIdentify(false)).toEqual({ identify: 'done', match: 'skipped', liquidity: 'skipped' })
  })
})

describe('liquidityLabel', () => {
  it('formats compact dollars and hides missing values', () => {
    expect(liquidityLabel(1_234_000)).toBe('$1.2M')
    expect(liquidityLabel(null)).toBe('—')
  })
})
