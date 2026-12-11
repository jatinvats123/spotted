const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/**
 * The address whose holdings Portfolio shows. A debug override (EXPO_PUBLIC_DEBUG_PORTFOLIO_ADDRESS) is
 * honoured only in development builds, so a release build always shows the connected wallet.
 */
export function resolvePortfolioAddress(isDev: boolean, debugOverride: string | undefined, walletAddress: string | undefined): string | undefined {
  const override = debugOverride?.trim()
  if (isDev && override && BASE58_ADDRESS.test(override)) return override
  return walletAddress
}
