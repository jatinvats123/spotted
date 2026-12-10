import { dollars, type StockVersion } from '@/services/market-api'

export const MIN_SOLANA_LIQUIDITY_USD = 25_000

type BuyableVersion = StockVersion & { solanaMint: string; priceUsd: number; liquidityUsd: number }
type RankedVersion = { version: BuyableVersion; premiumPct: number | null; score: number }

function buyable(version: StockVersion): version is BuyableVersion {
  return (
    !!version.solanaMint &&
    version.priceUsd !== null &&
    version.priceUsd > 0 &&
    version.liquidityUsd !== null &&
    version.liquidityUsd >= MIN_SOLANA_LIQUIDITY_USD
  )
}

export function premiumPercent(price: number | null, reference: number | null) {
  return price === null || reference === null || reference <= 0 ? null : ((price - reference) / reference) * 100
}

function clamp(score: number) {
  return Math.max(0, Math.min(score, 1))
}

export function recommend(versions: StockVersion[], referencePrice: number | null) {
  const ranked: RankedVersion[] = versions
    .filter(buyable)
    .map((version) => {
      const premiumPct = premiumPercent(version.priceUsd, referencePrice)
      const liquidity = clamp(Math.log10(version.liquidityUsd) / 7)
      const premium = premiumPct === null ? 0.5 : 1 - clamp(Math.abs(premiumPct) / 2)
      const gt = version.gtScore === null ? 0.5 : clamp(version.gtScore / 100)
      return { version, premiumPct, score: 0.5 * liquidity + 0.3 * premium + 0.2 * gt }
    })
    .sort((a, b) => b.score - a.score || b.version.liquidityUsd - a.version.liquidityUsd)

  const best = ranked[0] ?? null
  const reasons: string[] = []
  if (best) {
    const liquidity = dollars.format(best.version.liquidityUsd)
    const deepest = ranked.every(({ version }) => version.liquidityUsd <= best.version.liquidityUsd)
    reasons.push(deepest ? 'Deepest eligible Solana pool · ' + liquidity : 'Solana pool liquidity · ' + liquidity)
    if (best.premiumPct !== null) {
      const gap = Math.abs(best.premiumPct)
      reasons.push(
        gap < 0.1
          ? 'Within 0.1% of the market reference'
          : gap.toFixed(2) + '% ' + (best.premiumPct > 0 ? 'above' : 'below') + ' the market reference',
      )
    }
    if (best.version.gtScore !== null) reasons.push('GT Score ' + Math.round(best.version.gtScore))
  }
  return { best, ranked, reasons }
}
