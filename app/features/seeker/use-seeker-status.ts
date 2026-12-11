import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token'
import { Address, address as toAddress, createSolanaRpc } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/constants/app-config'
import { baseUnitsToNumber } from '@/features/trade/amounts'
import { SKR_MINT } from '@/features/trade/tokens'

export type SeekerStatus = {
  /** Holds a Seeker Genesis Token: verified on mainnet through Token-2022 group membership. */
  isGenesisHolder: boolean
  /** SKR on mainnet. */
  skrBalance: number
}

const mainnetUrl = AppConfig.networks.find((network) => network.id === 'solana:mainnet')?.url ?? 'https://api.mainnet-beta.solana.com'
export const seekerMainnetRpc = createSolanaRpc(mainnetUrl)

/** SGT and SKR always live on mainnet, whichever cluster the app is using. */
export async function fetchSeekerStatus(owner: Address, signal?: AbortSignal): Promise<SeekerStatus> {
  const [isGenesisHolder, skr] = await Promise.all([
    hasSeekerGenesisToken(seekerMainnetRpc, owner, { abortSignal: signal }),
    seekerMainnetRpc.getTokenAccountsByOwner(owner, { mint: toAddress(SKR_MINT) }, { encoding: 'jsonParsed' }).send({ abortSignal: signal }),
  ])
  const raw = skr.value.reduce((sum, account) => sum + BigInt(account.account.data.parsed.info.tokenAmount.amount), 0n)
  return { isGenesisHolder, skrBalance: baseUnitsToNumber(raw, 6) }
}

export function useSeekerStatus(owner: Address | undefined) {
  return useQuery({
    queryKey: ['seeker-status', owner],
    enabled: !!owner,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: ({ signal }) => fetchSeekerStatus(owner!, signal),
  })
}
