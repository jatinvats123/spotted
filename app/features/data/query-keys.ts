import type { ChartRange } from '@/services/market-api'

/** Stable query keys: screens, prefetches and invalidations all build keys here. */
export const queryKeys = {
  stock: (id: string) => ['stock', id] as const,
  token: (mint: string) => ['token', mint] as const,
  ohlcv: (mint: string, range: ChartRange) => ['token-ohlcv', mint, range] as const,
  activity: (mint: string) => ['token-activity', mint] as const,
  holders: (mint: string) => ['token-holders', mint] as const,
  portfolio: (address: string) => ['portfolio', address] as const,
  discover: () => ['discover'] as const,
  fx: () => ['fx'] as const,
  issuer: (name: string) => ['issuer', name] as const,
  stockChart: (id: string) => ['stock-chart', id] as const,
}
