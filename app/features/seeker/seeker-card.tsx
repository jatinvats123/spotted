import type { Address } from '@solana/kit'
import { Badge, Body, Card } from '@/components/spotted-ui'
import { formatTokenAmount } from '@/features/trade/amounts'
import { useSeekerStatus } from './use-seeker-status'

/** Seeker perks: verified on-chain (SGT group membership on mainnet), never from device fingerprints. */
export function SeekerCard({ owner }: { owner: Address | undefined }) {
  const status = useSeekerStatus(owner)
  if (!owner) return null
  return (
    <Card>
      {status.data?.isGenesisHolder ? <Badge>Seeker Genesis</Badge> : null}
      <Body strong>{status.isPending ? 'Checking Seeker perks…' : status.data?.isGenesisHolder ? 'Seeker Genesis Token verified' : 'Seeker perks'}</Body>
      {status.data ? (
        <Body muted>
          {status.data.isGenesisHolder
            ? `SKR is your default way to pay, and your Collection carries the Genesis spotter badge. SKR balance: ${formatTokenAmount(status.data.skrBalance)}.`
            : `Connect the wallet that holds your Seeker Genesis Token to unlock the Genesis spotter badge and SKR-first checkout. SKR balance: ${formatTokenAmount(status.data.skrBalance)}.`}
        </Body>
      ) : null}
      {status.error ? <Body muted>Seeker perks could not be checked right now.</Body> : null}
    </Card>
  )
}
