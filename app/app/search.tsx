import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { TextInput, View } from 'react-native'
import { Body, Button, Card, Page, Skeleton, Source, Title } from '@/components/spotted-ui'
import { radius, space, useSpottedTheme } from '@/constants/spotted-theme'
import { searchStocks } from '@/services/market-api'

export default function SearchScreen() {
  const router = useRouter()
  const colors = useSpottedTheme()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350)
    return () => clearTimeout(timer)
  }, [text])
  const market = useQuery({
    queryKey: ['stock-search', query],
    queryFn: ({ signal }) => searchStocks(query, signal),
    enabled: query.length > 1,
    staleTime: 60_000,
    retry: false,
  })

  return (
    <Page refresh={query.length > 1 ? { active: market.isRefetching, run: () => { void market.refetch() } } : undefined}>
      <Button secondary title="Back" onPress={() => router.back()} />
      <Title>Company search</Title>
      <TextInput accessibilityLabel="Company name or ticker" value={text} onChangeText={setText}
        onSubmitEditing={() => setQuery(text.trim())} maxLength={80} placeholder="Company or ticker"
        autoCapitalize="none" autoCorrect={false} returnKeyType="search" placeholderTextColor={colors.muted}
        style={{ minHeight: 52, borderWidth: 1, borderColor: colors.edge, borderRadius: radius.small, backgroundColor: colors.card, color: colors.text, paddingHorizontal: space.medium }} />
      {query.length < 2 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.small }}>
          {['Tesla', 'Nvidia', 'Apple', 'Circle', 'MicroStrategy'].map((company) =>
            <Button key={company} secondary title={company} onPress={() => { setText(company); setQuery(company) }} />)}
        </View>
      ) : market.isPending ? <Skeleton /> : market.isError ? (
        <Card>
          <Body>{market.error.message}</Body>
          <Button secondary title="Try again" onPress={() => { void market.refetch() }} />
        </Card>
      ) : (
        <>
          <Source />
          {market.data.stocks.length === 0 && <Body muted>No matching stocks.</Body>}
          {market.data.stocks.map((stock) => (
            <Button key={stock.id} secondary title={stock.company + ' · ' + stock.ticker}
              onPress={() => router.push({ pathname: '/stock/[id]', params: { id: stock.id } })} />
          ))}
        </>
      )}
    </Page>
  )
}
