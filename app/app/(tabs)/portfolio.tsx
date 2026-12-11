import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ProfileButton } from '@/components/navigation/profile-button'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AppHeader, Screen, Segmented } from '@/components/ui'
import { CollectionSection } from '@/features/collection/collection-section'
import { usePortfolio } from '@/features/data/queries'
import { OwnedSection } from '@/features/portfolio/owned-section'
import { initialSegment, pnlPctOfCost, type PortfolioSegment } from '@/features/portfolio/portfolio-logic'
import { usePortfolioAddress } from '@/features/portfolio/use-portfolio-address'
import { updateWidgetPortfolio } from '@/features/widget/update-widget'

const SEGMENTS = [{ value: 'owned' as const, label: 'Owned' }, { value: 'spotted' as const, label: 'Spotted' }]

export default function PortfolioScreen() {
  const params = useLocalSearchParams<{ segment?: string }>()
  const queryClient = useQueryClient()
  const wallet = useSeekerWallet()
  const address = usePortfolioAddress()
  const portfolio = usePortfolio(address)
  const [segment, setSegment] = useState<PortfolioSegment>(() => initialSegment(params.segment, !!address))
  const data = portfolio.data
  useEffect(() => {
    if (!address || !data) return
    void updateWidgetPortfolio(address, {
      valueUsd: data.stocksValueUsd,
      pnlPct: data.pnlAvailable ? pnlPctOfCost(data.stocksValueUsd, data.unrealizedPnlUsd) : null,
    }).catch(() => undefined)
  }, [address, data])

  // A deep link (/collection → ?segment=spotted) can arrive while the tab is mounted: follow it.
  const [lastParam, setLastParam] = useState(params.segment)
  if (params.segment !== lastParam) {
    setLastParam(params.segment)
    if (params.segment === 'spotted' || params.segment === 'owned') setSegment(params.segment)
  }

  function refresh() {
    if (address) void portfolio.refetch()
    void queryClient.invalidateQueries({ queryKey: ['collection-prices'] })
  }

  return (
    <Screen
      insetBottom={false}
      header={<AppHeader large title="Portfolio" right={<ProfileButton />} />}
      refresh={{ active: portfolio.isRefetching, run: refresh }}
    >
      <Segmented label="Portfolio view" value={segment} onChange={setSegment} options={SEGMENTS} />
      {segment === 'owned' ? (
        <OwnedSection
          address={address}
          devnet={wallet.chain === 'solana:devnet'}
          query={portfolio}
        />
      ) : (
        <CollectionSection />
      )}
    </Screen>
  )
}
