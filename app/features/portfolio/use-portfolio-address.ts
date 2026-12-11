import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { resolvePortfolioAddress } from './portfolio-address'

/** The connected wallet's address, or the dev-only debug override. */
export function usePortfolioAddress(): string | undefined {
  const wallet = useSeekerWallet()
  return resolvePortfolioAddress(__DEV__, process.env.EXPO_PUBLIC_DEBUG_PORTFOLIO_ADDRESS, wallet.account?.address)
}
