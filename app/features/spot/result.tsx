import { useRouter } from 'expo-router'
import { ArrowRight, RotateCcw, Search } from 'lucide-react-native'
import { Attribution, Badge, Body, Button, Caption, H2, Notice, Sheet } from '@/components/ui'
import type { VisionResult } from '@/services/vision-api'

export function SpotResult({ result, dismiss }: { result: VisionResult; dismiss: () => void }) {
  const router = useRouter()
  const { identification, match } = result
  const cryptoMint = match?.type === 'coin' ? match.solanaMint : null

  const heading =
    match?.type === 'stock'
      ? 'We spotted ' + (identification.brand ?? match.company)
      : match?.type === 'coin'
        ? match.name
        : identification.kind === 'unknown'
          ? 'Couldn’t identify a tradable asset'
          : 'No tokenized match found'

  return (
    <Sheet visible onClose={dismiss}>
      <H2>{heading}</H2>
      {match?.type === 'stock' ? <Badge tone="accent">{match.company + ' · ' + match.ticker}</Badge> : null}
      {match?.type === 'coin' ? <Badge tone="accent">{match.symbol.toUpperCase()}</Badge> : null}
      {identification.reason ? <Body muted>{identification.reason}</Body> : null}
      {match?.type === 'stock' && (
        <>
          <Button
            title={'See ' + match.ticker + ' on Solana'}
            icon={ArrowRight}
            onPress={() => {
              dismiss()
              router.push({ pathname: '/stock/[id]', params: { id: match.id, from: 'scan' } })
            }}
          />
          <Attribution kind="market" />
        </>
      )}
      {match?.type === 'coin' && (
        <>
          {cryptoMint ? (
            <Button
              title={'See ' + match.symbol.toUpperCase() + ' on Solana'}
              icon={ArrowRight}
              onPress={() => {
                dismiss()
                router.push({ pathname: '/token/[mint]', params: { mint: cryptoMint } })
              }}
            />
          ) : (
            <Notice tone="info">CoinGecko lists this asset without a Solana mint.</Notice>
          )}
          <Attribution kind="market" />
        </>
      )}
      {!match ? <Caption muted>Try a closer photo of the logo, or search for the company.</Caption> : null}
      <Button title="Try again" variant="secondary" icon={RotateCcw} onPress={dismiss} />
      <Button
        title="Search instead"
        variant="ghost"
        size="md"
        icon={Search}
        onPress={() => {
          dismiss()
          router.push('/search')
        }}
      />
    </Sheet>
  )
}
