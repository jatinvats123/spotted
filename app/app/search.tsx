import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { Search, SearchX, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import {
  AppHeader, Attribution, Badge, Button, Card, Caption, EmptyState, IconButton, ListRow, Notice, Screen, SkeletonList, TokenLogo,
} from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { searchStocks } from '@/services/market-api'

const SUGGESTIONS = ['Tesla', 'Nvidia', 'Apple', 'Circle', 'MicroStrategy', 'Coca-Cola', 'Nike']

export default function SearchScreen() {
  const router = useRouter()
  const { colors, radius, space, type } = useTheme()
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

  function pick(company: string) {
    setText(company)
    setQuery(company)
  }

  return (
    <Screen
      header={<AppHeader back title="Search" />}
      refresh={query.length > 1 ? { active: market.isRefetching, run: () => { void market.refetch() } } : undefined}
    >
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 52, paddingLeft: space.m,
        borderRadius: radius.m, backgroundColor: colors.elevated,
      }}>
        <Search size={20} color={colors.muted} />
        <TextInput
          accessibilityLabel="Company name or ticker"
          autoFocus
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => setQuery(text.trim())}
          maxLength={80}
          placeholder="Company or ticker"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          placeholderTextColor={colors.faint}
          selectionColor={colors.accent}
          maxFontSizeMultiplier={1.3}
          style={[type.body, { flex: 1, color: colors.text, paddingVertical: space.m }]}
        />
        {text ? <IconButton icon={X} label="Clear search" size={40} onPress={() => { setText(''); setQuery('') }} /> : null}
      </View>

      {query.length < 2 ? (
        <View style={{ gap: space.s }}>
          <Caption muted>Try a company</Caption>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
            {SUGGESTIONS.map((company) => (
              <Pressable
                key={company}
                accessibilityRole="button"
                onPress={() => pick(company)}
                style={({ pressed }) => ({
                  minHeight: 40, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: radius.pill,
                  backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.hairline, opacity: pressed ? 0.7 : 1,
                })}
              >
                <Caption>{company}</Caption>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : market.isPending ? (
        <SkeletonList label="Searching companies" />
      ) : market.isError ? (
        <View style={{ gap: space.m }}>
          <Notice tone="error" title="Search failed">{market.error.message}</Notice>
          <Button variant="secondary" title="Try again" onPress={() => { void market.refetch() }} />
        </View>
      ) : market.data.stocks.length === 0 ? (
        <EmptyState icon={SearchX} title="No matching stocks" body={`Nothing tokenized matches “${query}”. Try the company name or its ticker.`} />
      ) : (
        <>
          <Card>
            {market.data.stocks.map((stock) => (
              <ListRow
                key={stock.id}
                left={<TokenLogo label={stock.company} />}
                title={stock.company}
                subtitle="Stock"
                right={<Badge>{stock.ticker}</Badge>}
                chevron
                onPress={() => router.push({ pathname: '/stock/[id]', params: { id: stock.id } })}
              />
            ))}
          </Card>
          <Attribution kind="market" />
        </>
      )}
    </Screen>
  )
}
