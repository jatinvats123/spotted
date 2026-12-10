import { useLocalSearchParams, useRouter } from 'expo-router'
import { Badge, Body, Button, Card, Page, Title } from '@/components/spotted-ui'
import { parseTradeParams } from '@/features/trade/trade-params'

// Phase 3 owns this screen (buy via Jupiter + devnet paper spot).
// Phase 2 only links here with tradeHref() from features/trade/trade-params.ts.
export default function TradeScreen() {
  const router = useRouter()
  const params = parseTradeParams(useLocalSearchParams())

  return (
    <Page>
      <Button secondary title="Back" onPress={() => router.back()} />
      {params ? (
        <>
          <Title>Buy {params.symbol}</Title>
          {params.issuer && <Badge>{params.issuer}</Badge>}
          <Card>
            <Body strong>{params.name}</Body>
            <Body muted>Buying is coming next.</Body>
          </Card>
        </>
      ) : (
        <Card>
          <Body>This token can&apos;t be bought from here.</Body>
        </Card>
      )}
    </Page>
  )
}
