import { verdictMeta } from '@/components/ui/verdict'
import type { Verdict } from '@/services/market-api'

export type ShareStatus =
  | { kind: 'spotted'; changePct: number | null; timestamp: number }
  | { kind: 'owned'; pnlPct: number | null }
  | { kind: 'fresh'; verdict: Verdict | null | undefined }

const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const signed = (value: number) => (value > 0 ? '+' : '') + value.toFixed(1) + '%'

export function shareStatusText(status?: ShareStatus) {
  switch (status?.kind) {
    case 'spotted':
      return status.changePct === null ? null : `${signed(status.changePct)} since I spotted it on ${date.format(status.timestamp)}`
    case 'owned':
      if (status.pnlPct === null) return null
      if (status.pnlPct === 0) return 'Unchanged since I bought'
      return `${status.pnlPct < 0 ? 'Down' : 'Up'} ${status.pnlPct < 0 ? Math.abs(status.pnlPct).toFixed(1) + '%' : signed(status.pnlPct)} since I bought`
    case 'fresh':
      return status.verdict ? `Fair price check: ${verdictMeta(status.verdict).label}` : null
    default:
      return null
  }
}
