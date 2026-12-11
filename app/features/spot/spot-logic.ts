/** Pure helpers for the Spot flow (unit-tested; no React Native imports). */

export type Confidence = 'high' | 'medium' | 'low'

/** The vision model returns high/medium/low (no number), mapped to the brief's ≥0.8 / ≥0.5 / else bands. */
export function confidenceMeta(confidence: Confidence | null | undefined): { label: string; tone: 'accent' | 'neutral' | 'warn' } {
  if (confidence === 'high') return { label: 'Strong match', tone: 'accent' }
  if (confidence === 'medium') return { label: 'Likely match', tone: 'neutral' }
  return { label: 'Unsure', tone: 'warn' }
}

export const SCAN_LIMIT_MESSAGE = 'You’ve reached the scan limit. Try again in a minute.'

/** User-facing text for a failed scan; 429 gets the rate-limit message. */
export function scanErrorMessage(error: unknown): string {
  const status = error && typeof error === 'object' && 'status' in error ? (error as { status: unknown }).status : null
  if (status === 429) return SCAN_LIMIT_MESSAGE
  return error instanceof Error && error.message ? error.message : 'The scan failed. Try again.'
}

export type StepState = 'waiting' | 'active' | 'done' | 'skipped'

export type ScanSteps = { identify: StepState; match: StepState; liquidity: StepState }

export const INITIAL_STEPS: ScanSteps = { identify: 'active', match: 'waiting', liquidity: 'waiting' }

/**
 * Steps after the vision response arrives. Both "identify" and "match" come from the same response,
 * so "match" can only be done when the response has a match; otherwise it (and liquidity) are skipped.
 */
export function stepsAfterIdentify(hasMatch: boolean): ScanSteps {
  return hasMatch
    ? { identify: 'done', match: 'done', liquidity: 'active' }
    : { identify: 'done', match: 'skipped', liquidity: 'skipped' }
}

/** Compact liquidity label: "$1.2M". */
export function liquidityLabel(usd: number | null | undefined): string {
  if (usd === null || usd === undefined || !Number.isFinite(usd)) return '—'
  return '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(usd)
}
