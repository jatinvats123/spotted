import type { Address } from '@solana/kit'
import { BadgeCheck } from 'lucide-react-native'
import { Badge, Body, BodyStrong, Card, Skeleton } from '@/components/ui'
import { formatTokenAmount } from '@/features/trade/amounts'
import { useSeekerStatus } from './use-seeker-status'

/** Seeker perks: verified on-chain (SGT group membership on mainnet), never from device fingerprints. */
export function SeekerCard({ owner }: { owner: Address | undefined }) {
  const status = useSeekerStatus(owner)
  if (!owner) return null
  const holder = status.data?.isGenesisHolder
  return (
    <Card>
      {holder ? <Badge tone="accent" icon={BadgeCheck}>Seeker Genesis</Badge> : null}
      <BodyStrong>{status.isPending ? 'Checking Seeker perks…' : holder ? 'Seeker Genesis Token verified' : 'Seeker perks'}</BodyStrong>
      {status.isPending ? <Skeleton.Line width="80%" /> : null}
      {status.data ? (
        <Body muted>
          {holder
            ? `SKR is your default way to pay, and your Collection carries the Genesis spotter badge. SKR balance: ${formatTokenAmount(status.data.skrBalance)}.`
            : `Connect the wallet that holds your Seeker Genesis Token to unlock the Genesis spotter badge and SKR-first checkout. SKR balance: ${formatTokenAmount(status.data.skrBalance)}.`}
        </Body>
      ) : null}
      {status.error ? <Body muted>Seeker perks could not be checked right now.</Body> : null}
    </Card>
  )
}
