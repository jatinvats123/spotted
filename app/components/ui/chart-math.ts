/** Pure geometry for sparklines and the interactive chart (unit-tested). */

export type ChartGeometry = {
  line: string
  area: string
  min: number
  max: number
  xs: number[]
  ys: number[]
}

/** SVG paths for a series drawn left to right across `width`, with `pad` px top and bottom. */
export function pathFromPoints(values: number[], width: number, height: number, pad = 0): ChartGeometry {
  const finite = values.filter(Number.isFinite)
  if (finite.length < 2 || width <= 0 || height <= 0) return { line: '', area: '', min: 0, max: 0, xs: [], ys: [] }
  const min = Math.min(...finite)
  const max = Math.max(...finite)
  const span = max - min || 1
  const usable = Math.max(1, height - pad * 2)
  const step = width / (values.length - 1)
  const xs = values.map((_, i) => i * step)
  const ys = values.map((v) => (Number.isFinite(v) ? pad + (1 - (v - min) / span) * usable : pad + usable / 2))
  const line = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${round(x)},${round(ys[i])}`).join(' ')
  const area = `${line} L${round(xs[xs.length - 1])},${height} L0,${height} Z`
  return { line, area, min, max, xs, ys }
}

function round(n: number) {
  return Math.round(n * 100) / 100
}

/** Nearest point index for a touch at `x` across `width`. */
export function indexFromX(x: number, width: number, count: number): number {
  if (count <= 1 || width <= 0) return 0
  const raw = Math.round((x / width) * (count - 1))
  return Math.max(0, Math.min(count - 1, raw))
}

/** X position of time `t` given ascending point times spread evenly across `width`. */
export function xForTime(t: number, times: number[], width: number): number {
  const n = times.length
  if (n < 2) return 0
  if (t <= times[0]) return 0
  if (t >= times[n - 1]) return width
  let i = 1
  while (i < n && times[i] < t) i++
  const t0 = times[i - 1]
  const t1 = times[i]
  const frac = t1 === t0 ? 0 : (t - t0) / (t1 - t0)
  return ((i - 1 + frac) / (n - 1)) * width
}

export type SparkTone = 'auto' | 'gain' | 'loss' | 'muted'

/** `auto` is gain when the last point is at or above the first, else loss. */
export function resolveTone(points: number[], tone: SparkTone): 'gain' | 'loss' | 'muted' {
  if (tone !== 'auto') return tone
  if (points.length < 2) return 'muted'
  return points[points.length - 1] >= points[0] ? 'gain' : 'loss'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** `MMM d, HH:mm` in the device's local time. */
export function scrubLabel(ms: number): string {
  const d = new Date(ms)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
