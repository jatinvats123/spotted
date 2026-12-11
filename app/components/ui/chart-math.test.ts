import { describe, expect, it } from 'vitest'
import { indexFromX, pathFromPoints, resolveTone, scrubLabel, xForTime } from './chart-math'
import { verdictMeta } from './verdict'
import { sanitizeAmount } from './amount-input'
import { avatarHues } from './avatar-hues'

describe('pathFromPoints', () => {
  it('maps the min to the bottom and the max to the top', () => {
    const g = pathFromPoints([10, 20, 15], 100, 50, 5)
    expect(g.xs).toEqual([0, 50, 100])
    expect(g.ys).toEqual([45, 5, 25])
    expect(g.line).toBe('M0,45 L50,5 L100,25')
    expect(g.area).toBe('M0,45 L50,5 L100,25 L100,50 L0,50 Z')
    expect([g.min, g.max]).toEqual([10, 20])
  })

  it('draws a flat series through the middle', () => {
    expect(pathFromPoints([5, 5], 10, 10).ys).toEqual([10, 10])
  })

  it('returns empty paths for fewer than 2 points', () => {
    expect(pathFromPoints([1], 100, 50).line).toBe('')
    expect(pathFromPoints([], 100, 50).xs).toEqual([])
  })
})

describe('indexFromX', () => {
  it('picks the nearest point and clamps', () => {
    expect(indexFromX(0, 100, 5)).toBe(0)
    expect(indexFromX(12, 100, 5)).toBe(0)
    expect(indexFromX(13, 100, 5)).toBe(1)
    expect(indexFromX(100, 100, 5)).toBe(4)
    expect(indexFromX(-20, 100, 5)).toBe(0)
    expect(indexFromX(500, 100, 5)).toBe(4)
    expect(indexFromX(50, 100, 1)).toBe(0)
  })
})

describe('xForTime', () => {
  it('interpolates between point times', () => {
    const times = [0, 10, 20]
    expect(xForTime(5, times, 100)).toBe(25)
    expect(xForTime(20, times, 100)).toBe(100)
    expect(xForTime(-5, times, 100)).toBe(0)
  })
})

describe('resolveTone', () => {
  it('follows the series direction for auto', () => {
    expect(resolveTone([1, 2], 'auto')).toBe('gain')
    expect(resolveTone([2, 2], 'auto')).toBe('gain')
    expect(resolveTone([2, 1], 'auto')).toBe('loss')
    expect(resolveTone([1], 'auto')).toBe('muted')
    expect(resolveTone([2, 1], 'gain')).toBe('gain')
  })
})

describe('scrubLabel', () => {
  it('formats local month, day and time', () => {
    const d = new Date(2026, 11, 11, 9, 5)
    expect(scrubLabel(d.getTime())).toBe('Dec 11, 09:05')
  })
})

describe('verdictMeta', () => {
  it('maps every verdict to a tone and label', () => {
    expect(verdictMeta('fair')).toEqual({ tone: 'gain', label: 'Fair price' })
    expect(verdictMeta('slight_premium')).toEqual({ tone: 'warn', label: 'Slight premium' })
    expect(verdictMeta('slight_discount')).toEqual({ tone: 'warn', label: 'Slight discount' })
    expect(verdictMeta('premium')).toEqual({ tone: 'loss', label: 'Pricey' })
    expect(verdictMeta('discount')).toEqual({ tone: 'loss', label: 'Big discount · check liquidity' })
    expect(verdictMeta(null)).toEqual({ tone: 'muted', label: 'No reference' })
  })
})

describe('sanitizeAmount', () => {
  it('keeps digits and one decimal point', () => {
    expect(sanitizeAmount('12.345')).toBe('12.34')
    expect(sanitizeAmount('1,5')).toBe('1.5')
    expect(sanitizeAmount('007')).toBe('7')
    expect(sanitizeAmount('.5')).toBe('0.5')
    expect(sanitizeAmount('1.2.3')).toBe('1.23')
    expect(sanitizeAmount('abc')).toBe('')
  })
})

describe('avatarHues', () => {
  it('is deterministic and in range', () => {
    const a = avatarHues('S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS')
    expect(avatarHues('S7vYFFWH6BjJyEsdrPQpqpYTqLTrPRK6KW3VwsJuRaS')).toEqual(a)
    expect(a.every((h) => h >= 0 && h < 360)).toBe(true)
    expect(avatarHues('another')).not.toEqual(a)
  })
})
