const MINUS = '−'

/** $1,234.56 at or above $1, otherwise up to 6 significant digits ($0.0001234). */
export function formatUsd(value: number | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const options: Intl.NumberFormatOptions =
    abs >= 1 || abs === 0
      ? { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : { style: 'currency', currency, maximumSignificantDigits: 6 }
  return new Intl.NumberFormat('en-US', options).format(value).replace('-', MINUS)
}

/** Compact dollars for liquidity and volume: $1.9M, $302K. */
export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: value >= 1_000 ? 2 : 0 }).format(value)
}

/** +1.24% / −0.53% with a true minus sign; null → —. */
export function formatSignedPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const fixed = Math.abs(value).toFixed(digits)
  if (Number(fixed) === 0) return fixed + '%'
  return (value > 0 ? '+' : MINUS) + fixed + '%'
}

/** First 4 … last 4 characters of an address. */
export function shortAddress(value: string): string {
  return value.length <= 10 ? value : value.slice(0, 4) + '…' + value.slice(-4)
}
