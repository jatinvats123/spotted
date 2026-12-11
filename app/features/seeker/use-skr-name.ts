import { getPrimarySkrDomain } from '@solana-mobile/skr-domain'
import { address as toAddress } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { seekerMainnetRpc } from './use-seeker-status'

export function useSkrName(address: string | undefined): string | null {
  const { data } = useQuery({
    queryKey: ['skr', address],
    enabled: !!address,
    staleTime: 60 * 60_000,
    queryFn: async ({ signal }) => {
      if (!address) return null
      try {
        return await getPrimarySkrDomain(seekerMainnetRpc, toAddress(address), { abortSignal: signal })
      } catch {
        return null
      }
    },
  })
  return data ?? null
}
