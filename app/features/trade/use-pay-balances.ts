import { Address, address as toAddress } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { baseUnitsToNumber } from './amounts'
import { PAY_TOKENS, PayToken, WSOL_MINT } from './tokens'

export type PayBalances = Record<PayToken['symbol'], number>

/** Balances of the pay tokens for the connected wallet on the selected cluster. */
export function usePayBalances(owner: Address | undefined) {
  const { client, chain } = useSeekerWallet()
  return useQuery({
    queryKey: ['pay-balances', chain, owner],
    enabled: !!owner,
    staleTime: 15_000,
    queryFn: async (): Promise<PayBalances> => {
      const entries = await Promise.all(PAY_TOKENS.map(async (token) => {
        if (token.mint === WSOL_MINT) {
          const { value } = await client.rpc.getBalance(owner!).send()
          return [token.symbol, baseUnitsToNumber(value, 9)] as const
        }
        const { value } = await client.rpc
          .getTokenAccountsByOwner(owner!, { mint: toAddress(token.mint) }, { encoding: 'jsonParsed' })
          .send()
        const raw = value.reduce((sum, account) => sum + BigInt(account.account.data.parsed.info.tokenAmount.amount), 0n)
        return [token.symbol, baseUnitsToNumber(raw, token.decimals)] as const
      }))
      return Object.fromEntries(entries) as PayBalances
    },
  })
}
