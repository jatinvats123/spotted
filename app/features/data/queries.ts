import { useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import {
  type ChartRange, getDiscover, getFx, getIssuer, getPortfolio, getStock, getStockChart, getToken, getTokenActivity, getTokenHolders,
  getTokenOhlcv,
} from '@/services/market-api'
import { discoverRefetchInterval } from '@/features/discover/discover-logic'
import { queryKeys } from './query-keys'

export { queryKeys }

const SECOND = 1000
const MINUTE = 60 * SECOND

export function useStock(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.stock(id ?? ''),
    queryFn: ({ signal }) => getStock(id!, signal),
    enabled: !!id,
    staleTime: 30 * SECOND,
  })
}

export function useToken(mint: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.token(mint ?? ''),
    queryFn: ({ signal }) => getToken(mint!, signal),
    enabled: !!mint,
    staleTime: 30 * SECOND,
  })
}

export function useTokenOhlcv(mint: string | null | undefined, range: ChartRange) {
  return useQuery({
    queryKey: queryKeys.ohlcv(mint ?? '', range),
    queryFn: ({ signal }) => getTokenOhlcv(mint!, range, signal),
    enabled: !!mint,
    staleTime: MINUTE,
  })
}

export function useTokenActivity(mint: string | null | undefined) {
  const focused = useIsFocused()
  return useQuery({
    queryKey: queryKeys.activity(mint ?? ''),
    queryFn: ({ signal }) => getTokenActivity(mint!, signal),
    enabled: !!mint,
    staleTime: 20 * SECOND,
    refetchInterval: focused ? 30 * SECOND : false,
  })
}

export function useTokenHolders(mint: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.holders(mint ?? ''),
    queryFn: ({ signal }) => getTokenHolders(mint!, signal),
    enabled: !!mint,
    staleTime: 10 * MINUTE,
  })
}

export function usePortfolio(address: string | null | undefined) {
  const focused = useIsFocused()
  return useQuery({
    queryKey: queryKeys.portfolio(address ?? ''),
    queryFn: ({ signal }) => getPortfolio(address!, signal),
    enabled: !!address,
    staleTime: 30 * SECOND,
    refetchInterval: focused ? MINUTE : false,
  })
}

export function useDiscover() {
  const focused = useIsFocused()
  return useQuery({
    queryKey: queryKeys.discover(),
    queryFn: ({ signal }) => getDiscover(signal),
    staleTime: MINUTE,
    refetchInterval: (query) => discoverRefetchInterval(query.state.data?.catalogPending === true, query.state.dataUpdateCount, focused ? MINUTE : false),
  })
}

/** Not focus-gated: the currency provider sits above the navigator. */
export function useFx() {
  return useQuery({
    queryKey: queryKeys.fx(),
    queryFn: ({ signal }) => getFx(signal),
    staleTime: 60 * MINUTE,
  })
}

/** 7-day tokenized market price (all chains): the stock chart's fallback when Solana has no candles. */
export function useStockChart(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.stockChart(id ?? ''),
    queryFn: ({ signal }) => getStockChart(id!, signal),
    enabled: !!id && enabled,
    staleTime: 10 * MINUTE,
  })
}

/** Issuer profile; 404 means CoinGecko has none, so don't retry. */
export function useIssuer(name: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.issuer(name ?? ''),
    queryFn: ({ signal }) => getIssuer(name!, signal),
    enabled: !!name,
    staleTime: 60 * MINUTE,
    retry: false,
  })
}
