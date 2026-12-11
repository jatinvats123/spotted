export const WALLET_MISSING = 'no-wallet-found'

/** Returns the toast copy, or null when the UI handles the outcome without a toast. */
export function walletErrorMessage(code: unknown): string | null {
  switch (code) {
    case 'authorization-declined':
    case 'request-declined':
      return 'You declined in your wallet.'
    case 'cancelled':
    case WALLET_MISSING:
      return null
    case 'session-closed':
    case 'association-failed':
    case 'no-activity':
      return "Couldn't reach your wallet. Open it and try again."
    default:
      return 'Something went wrong with the wallet. Try again.'
  }
}
