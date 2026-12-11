import { describe, expect, it } from 'vitest'
import { closedSpans, lastCloseMs, marketStatus, nyOffsetHours, nyToUtc, toNy } from './market-hours'

const utc = (iso: string) => Date.parse(iso)

describe('New York time', () => {
  it('switches to DST on the second Sunday of March 2027 at 02:00 local', () => {
    expect(nyOffsetHours(utc('2027-03-14T06:59:00Z'))).toBe(-5)
    expect(nyOffsetHours(utc('2027-03-14T07:00:00Z'))).toBe(-4)
    expect(toNy(utc('2027-03-14T07:00:00Z')).minute).toBe(3 * 60)
  })

  it('returns to standard time on the first Sunday of November at 02:00 local', () => {
    expect(nyOffsetHours(utc('2026-11-01T05:59:00Z'))).toBe(-4)
    expect(nyOffsetHours(utc('2026-11-01T06:00:00Z'))).toBe(-5)
  })

  it('converts wall-clock times both ways', () => {
    expect(nyToUtc(2026, 12, 14, 9 * 60 + 30)).toBe(utc('2026-12-14T14:30:00Z'))
    expect(nyToUtc(2027, 3, 15, 9 * 60 + 30)).toBe(utc('2027-03-15T13:30:00Z'))
  })
})

describe('marketStatus', () => {
  it('is open on Fri 2026-12-11 at 10:00 ET', () => {
    const status = marketStatus(utc('2026-12-11T15:00:00Z'))
    expect(status.open).toBe(true)
    expect(status.nextChangeMs).toBe(utc('2026-12-11T21:00:00Z'))
    expect(status.label).toBe('NYSE open · closes 4:00 PM ET')
  })

  it('is closed on Sat 2026-12-12 and opens Mon 2026-12-14 14:30 UTC', () => {
    const status = marketStatus(utc('2026-12-12T16:00:00Z'))
    expect(status.open).toBe(false)
    expect(status.nextChangeMs).toBe(utc('2026-12-14T14:30:00Z'))
    expect(status.label).toBe('NYSE closed · opens Mon 9:30 AM ET')
  })

  it('closes early at 13:00 ET on 2026-12-24', () => {
    expect(marketStatus(utc('2026-12-24T17:30:00Z')).open).toBe(true)
    expect(marketStatus(utc('2026-12-24T17:30:00Z')).label).toBe('NYSE open · closes 1:00 PM ET')
    expect(marketStatus(utc('2026-12-24T18:30:00Z')).open).toBe(false)
  })

  it('is closed on Christmas and on 2026-07-03, and reopens after', () => {
    expect(marketStatus(utc('2026-12-25T16:00:00Z')).open).toBe(false)
    expect(marketStatus(utc('2026-12-25T16:00:00Z')).nextChangeMs).toBe(utc('2026-12-28T14:30:00Z'))
    expect(marketStatus(utc('2026-07-03T15:00:00Z')).open).toBe(false)
  })

  it('uses DST hours after the 2027-03-14 switch', () => {
    expect(marketStatus(utc('2027-03-15T13:30:00Z')).open).toBe(true)
    expect(marketStatus(utc('2027-03-15T13:29:00Z')).label).toBe('NYSE closed · opens 9:30 AM ET')
  })
})

describe('closedSpans and lastCloseMs', () => {
  it('shades the overnight and weekend gaps', () => {
    const spans = closedSpans(utc('2026-12-11T15:00:00Z'), utc('2026-12-14T16:00:00Z'))
    expect(spans).toEqual([{ from: utc('2026-12-11T21:00:00Z'), to: utc('2026-12-14T14:30:00Z') }])
  })

  it('covers a fully closed range', () => {
    const from = utc('2026-12-12T00:00:00Z')
    const to = utc('2026-12-13T00:00:00Z')
    expect(closedSpans(from, to)).toEqual([{ from, to }])
    expect(closedSpans(to, from)).toEqual([])
  })

  it('finds the last close', () => {
    expect(lastCloseMs(utc('2026-12-12T16:00:00Z'))).toBe(utc('2026-12-11T21:00:00Z'))
    expect(lastCloseMs(utc('2026-12-24T19:00:00Z'))).toBe(utc('2026-12-24T18:00:00Z'))
  })
})
