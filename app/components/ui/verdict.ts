import type { Verdict } from '@/services/market-api'

export type VerdictTone = 'gain' | 'warn' | 'loss' | 'muted'

/** Label and tone for a fair-price verdict. Never advice: it describes the price gap only. */
export function verdictMeta(verdict: Verdict | null | undefined): { tone: VerdictTone; label: string } {
  switch (verdict) {
    case 'fair': return { tone: 'gain', label: 'Fair price' }
    case 'slight_premium': return { tone: 'warn', label: 'Slight premium' }
    case 'slight_discount': return { tone: 'warn', label: 'Slight discount' }
    case 'premium': return { tone: 'loss', label: 'Pricey' }
    case 'discount': return { tone: 'loss', label: 'Big discount · check liquidity' }
    default: return { tone: 'muted', label: 'No reference' }
  }
}
