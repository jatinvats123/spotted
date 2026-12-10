/**
 * Convert a USD amount into the pay token's smallest unit, rounding down so we never
 * spend more than the user asked for.
 */
export function usdToBaseUnits(usd: number, tokenPriceUsd: number, decimals: number): bigint {
  if (!(usd > 0) || !(tokenPriceUsd > 0) || !Number.isInteger(decimals) || decimals < 0) return 0n
  const tokens = usd / tokenPriceUsd
  const [whole, fraction = ''] = tokens.toFixed(decimals + 2).split('.')
  return BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0'))
}

/** Raw token amount (string or bigint, smallest unit) → human number. */
export function baseUnitsToNumber(raw: string | bigint, decimals: number): number {
  const value = typeof raw === 'bigint' ? raw : BigInt(raw)
  const negative = value < 0n
  const digits = (negative ? -value : value).toString().padStart(decimals + 1, '0')
  const whole = digits.slice(0, digits.length - decimals)
  const fraction = decimals > 0 ? digits.slice(-decimals) : ''
  return Number(`${negative ? '-' : ''}${whole}${fraction ? '.' + fraction : ''}`)
}

/** USD paid per output token at execution. */
export function executionPriceUsd(inUsd: number | null, outRaw: string, outDecimals: number): number | null {
  if (inUsd === null || !(inUsd > 0)) return null
  const out = baseUnitsToNumber(outRaw, outDecimals)
  return out > 0 ? inUsd / out : null
}

/** Positive = paying above the reference price, negative = below. */
export function premiumPct(priceUsd: number | null, referenceUsd: number | null | undefined): number | null {
  if (priceUsd === null || !referenceUsd || !(referenceUsd > 0)) return null
  return ((priceUsd - referenceUsd) / referenceUsd) * 100
}

/** Format a token amount with sensible precision for small and large values. */
export function formatTokenAmount(value: number): string {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.0001 ? 6 : 8
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}
