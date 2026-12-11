/** Money formatting in the user's currency. Pure: rates come from CoinGecko (USDC price per currency). */

export const SUPPORTED_CURRENCIES = [
  { code: 'USD', name: 'US dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British pound' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'NGN', name: 'Nigerian naira' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'VND', name: 'Vietnamese dong' },
  { code: 'TRY', name: 'Turkish lira' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'KRW', name: 'South Korean won' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'AED', name: 'UAE dirham' },
  { code: 'MXN', name: 'Mexican peso' },
  { code: 'ZAR', name: 'South African rand' },
  { code: 'PKR', name: 'Pakistani rupee' },
  { code: 'THB', name: 'Thai baht' },
] as const

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]['code']

const codes = new Set<string>(SUPPORTED_CURRENCIES.map((c) => c.code))
export function isSupportedCurrency(code: string | null | undefined): code is CurrencyCode {
  return !!code && codes.has(code.toUpperCase())
}

/** Currencies shown without minor units at normal prices. */
export const ZERO_DECIMAL = new Set<string>(['JPY', 'KRW', 'IDR', 'VND'])

const MINUS = '−'
const COMPACT_STEPS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]

export type MoneyOptions = {
  /** $1.9M style, for liquidity and volume. */
  compact?: boolean
  /** Always show + or − (for PnL). */
  signed?: boolean
  /** Amounts (trade sizes, values), not unit prices: always 2 decimals, even below $1. */
  cents?: boolean
}

/**
 * Formats a USD amount in `code` using `rate` (units of `code` per USD).
 * At or above $1: 2 decimals (0 for JPY, KRW, IDR, VND). Below $1: up to 6 significant digits.
 */
export function formatMoney(usd: number | null | undefined, code: string, rate: number, options: MoneyOptions = {}, locale = 'en-US'): string {
  if (usd === null || usd === undefined || !Number.isFinite(usd) || !Number.isFinite(rate) || rate <= 0) return '—'
  const value = usd * rate
  const absUsd = Math.abs(usd)
  let format: Intl.NumberFormatOptions
  // Hermes ignores `notation: 'compact'` together with `style: 'currency'`, so compact amounts are scaled by hand.
  let scaled = Math.abs(value)
  let suffix = ''
  if (options.compact && scaled >= 1000) {
    const step = COMPACT_STEPS.find(([size]) => scaled >= size)!
    scaled = scaled / step[0]
    suffix = step[1]
    format = { style: 'currency', currency: code, minimumFractionDigits: 0, maximumFractionDigits: 2 }
  } else if (absUsd >= 1 || usd === 0 || options.cents) {
    const digits = ZERO_DECIMAL.has(code) ? 0 : 2
    format = { style: 'currency', currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits }
  } else {
    format = { style: 'currency', currency: code, maximumSignificantDigits: 6 }
  }
  let text: string
  try {
    text = new Intl.NumberFormat(locale, format).format(scaled)
  } catch {
    text = new Intl.NumberFormat('en-US', format).format(scaled)
  }
  // The suffix goes right after the last digit, so "$1.9M" and "1,9M €" both read correctly.
  if (suffix) text = text.replace(/(\d)(?!.*\d)/, `$1${suffix}`)
  if (value < 0 && Number(Math.abs(value).toPrecision(6)) !== 0) return MINUS + text
  if (options.signed && value > 0) return '+' + text
  return text
}
