import { dollars, type FairPrice, type StockVersion } from '@/services/market-api'

export const MIN_SOLANA_LIQUIDITY_USD = 25_000

type BuyableVersion = StockVersion & { solanaMint: string; priceUsd: number; liquidityUsd: number }
type RankedVersion = { version: BuyableVersion; premiumPct: number | null; score: number }
type ReferenceKind = FairPrice['referenceKind']

function buyable(version: StockVersion): version is BuyableVersion {
  return (
    !!version.solanaMint &&
    version.priceUsd !== null &&
    version.priceUsd > 0 &&
    version.liquidityUsd !== null &&
    version.liquidityUsd >= MIN_SOLANA_LIQUIDITY_USD
  )
}

function clamp(score: number) {
  return Math.max(0, Math.min(score, 1))
}

/**
 * Ranks the buyable Solana versions: 0.5 · pool liquidity + 0.3 · closeness to the reference + 0.2 · GT Score.
 * The premium is the server's `premiumPct`, measured against `fair.reference` (the perp index when there is one).
 */
export function recommend(
  versions: StockVersion[],
  referenceKind: ReferenceKind,
  formatLiquidity: (usd: number) => string = (usd) => dollars.format(usd),
) {
  const ranked: RankedVersion[] = versions
    .filter(buyable)
    .map((version) => {
      const premiumPct = version.premiumPct !== null && Number.isFinite(version.premiumPct) ? version.premiumPct : null
      const liquidity = clamp(Math.log10(version.liquidityUsd) / 7)
      const premium = premiumPct === null ? 0.5 : 1 - clamp(Math.abs(premiumPct) / 2)
      const gt = version.gtScore === null ? 0.5 : clamp(version.gtScore / 100)
      return { version, premiumPct, score: 0.5 * liquidity + 0.3 * premium + 0.2 * gt }
    })
    .sort((a, b) => b.score - a.score || b.version.liquidityUsd - a.version.liquidityUsd)

  const best = ranked[0] ?? null
  const reasons: string[] = []
  if (best) {
    const liquidity = formatLiquidity(best.version.liquidityUsd)
    const deepest = ranked.every(({ version }) => version.liquidityUsd <= best.version.liquidityUsd)
    reasons.push((deepest ? 'Deepest Solana pool · ' : 'Solana pool liquidity · ') + liquidity)
    if (best.premiumPct !== null) {
      const target = referenceKind === 'tokenized_market' ? 'the tokenized market price' : 'the perp index'
      const gap = Math.abs(best.premiumPct)
      reasons.push(gap < 0.1 ? `Within 0.1% of ${target}` : `${gap.toFixed(2)}% ${best.premiumPct > 0 ? 'above' : 'below'} ${target}`)
    }
    if (best.version.gtScore !== null) reasons.push('GT Score ' + Math.round(best.version.gtScore))
  }
  return { best, ranked, reasons }
}
