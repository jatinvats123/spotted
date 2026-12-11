/**
 * NYSE regular-session hours, computed without an Intl time-zone dependency.
 * America/New_York: UTC−5, or UTC−4 from the second Sunday of March 02:00 local
 * to the first Sunday of November 02:00 local.
 */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export const OPEN_MINUTE = 9 * 60 + 30
export const CLOSE_MINUTE = 16 * 60
export const EARLY_CLOSE_MINUTE = 13 * 60

/** Full-day closures (ET calendar dates). */
export const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
])

/** Days the market closes at 13:00 ET. */
export const EARLY_CLOSES = new Set(['2026-11-27', '2026-12-24', '2027-11-26'])

/** UTC ms of the nth Sunday (1-based) of a month, at 00:00 UTC. */
function nthSunday(year: number, monthIndex: number, n: number) {
  const first = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay()
  const day = 1 + ((7 - first) % 7) + (n - 1) * 7
  return Date.UTC(year, monthIndex, day)
}

/** UTC offset of New York in hours (−4 or −5) at an instant. */
export function nyOffsetHours(utcMs: number) {
  const year = new Date(utcMs).getUTCFullYear()
  const dstStart = nthSunday(year, 2, 2) + 7 * HOUR // 02:00 EST = 07:00 UTC
  const dstEnd = nthSunday(year, 10, 1) + 6 * HOUR // 02:00 EDT = 06:00 UTC
  return utcMs >= dstStart && utcMs < dstEnd ? -4 : -5
}

type NyTime = { year: number; month: number; day: number; weekday: number; minute: number; key: string }

export function toNy(utcMs: number): NyTime {
  const local = new Date(utcMs + nyOffsetHours(utcMs) * HOUR)
  const year = local.getUTCFullYear()
  const month = local.getUTCMonth() + 1
  const day = local.getUTCDate()
  return {
    year, month, day,
    weekday: local.getUTCDay(),
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
    key: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

/** UTC ms for a New York wall-clock time. */
export function nyToUtc(year: number, month: number, day: number, minute: number) {
  const naive = Date.UTC(year, month - 1, day) + minute * MINUTE
  let utc = naive + 5 * HOUR
  utc = naive - nyOffsetHours(utc) * HOUR
  return naive - nyOffsetHours(utc) * HOUR
}

type Session = { open: number; close: number }

/** The regular session on the New York date containing `utcMs`, or null when closed all day. */
function sessionOn(year: number, month: number, day: number): Session | null {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (weekday === 0 || weekday === 6 || HOLIDAYS.has(key)) return null
  const closeMinute = EARLY_CLOSES.has(key) ? EARLY_CLOSE_MINUTE : CLOSE_MINUTE
  return { open: nyToUtc(year, month, day, OPEN_MINUTE), close: nyToUtc(year, month, day, closeMinute) }
}

/** Sessions whose New York date falls within [fromMs − 1 day, toMs + 1 day]. */
function sessionsBetween(fromMs: number, toMs: number): Session[] {
  const sessions: Session[] = []
  const start = toNy(fromMs - DAY)
  let cursor = Date.UTC(start.year, start.month - 1, start.day)
  const end = toMs + DAY
  while (cursor <= end + DAY) {
    const d = new Date(cursor)
    const session = sessionOn(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
    if (session) sessions.push(session)
    cursor += DAY
  }
  return sessions
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function clock(minute: number) {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} ET`
}

export type MarketStatus = { open: boolean; nextChangeMs: number; label: string }

export function marketStatus(nowMs: number): MarketStatus {
  const sessions = sessionsBetween(nowMs, nowMs + 14 * DAY)
  const current = sessions.find((s) => nowMs >= s.open && nowMs < s.close)
  if (current) {
    return { open: true, nextChangeMs: current.close, label: 'NYSE open · closes ' + clock(toNy(current.close).minute) }
  }
  const next = sessions.find((s) => s.open > nowMs)
  if (!next) return { open: false, nextChangeMs: nowMs + DAY, label: 'NYSE closed' }
  const nextNy = toNy(next.open)
  const sameDay = nextNy.key === toNy(nowMs).key
  return {
    open: false,
    nextChangeMs: next.open,
    label: 'NYSE closed · opens ' + (sameDay ? '' : WEEKDAYS[nextNy.weekday] + ' ') + clock(nextNy.minute),
  }
}

/** Spans between fromMs and toMs when the regular session is closed (for chart shading). */
export function closedSpans(fromMs: number, toMs: number): { from: number; to: number }[] {
  if (!(toMs > fromMs)) return []
  const spans: { from: number; to: number }[] = []
  let cursor = fromMs
  for (const s of sessionsBetween(fromMs, toMs)) {
    if (s.close <= fromMs || s.open >= toMs) continue
    if (s.open > cursor) spans.push({ from: cursor, to: s.open })
    cursor = Math.max(cursor, s.close)
  }
  if (cursor < toMs) spans.push({ from: cursor, to: toMs })
  return spans
}

/** The most recent regular-session close at or before nowMs. */
export function lastCloseMs(nowMs: number): number | null {
  const sessions = sessionsBetween(nowMs - 14 * DAY, nowMs)
  const closed = sessions.filter((s) => s.close <= nowMs)
  return closed.length ? closed[closed.length - 1].close : null
}
