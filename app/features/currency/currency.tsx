import AsyncStorage from '@react-native-async-storage/async-storage'
import { getLocales } from 'expo-localization'
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useFx } from '@/features/data/queries'
import { type CurrencyCode, formatMoney, isSupportedCurrency, type MoneyOptions } from './format-money'

const STORAGE_KEY = 'spotted:currency:v1'

type MoneyValue = {
  /** The currency prices are shown in (USD until rates load). */
  code: CurrencyCode
  /** The currency the user picked. */
  selected: CurrencyCode
  setCurrency: (code: CurrencyCode) => void
  /** Units of `code` per USD (1 for USD). */
  rate: number
  format: (usd: number | null | undefined, options?: MoneyOptions) => string
}

function deviceCurrency(): CurrencyCode {
  try {
    const code = getLocales()[0]?.currencyCode?.toUpperCase()
    return isSupportedCurrency(code) ? code : 'USD'
  } catch {
    return 'USD'
  }
}

function deviceLocale() {
  try {
    return getLocales()[0]?.languageTag ?? 'en-US'
  } catch {
    return 'en-US'
  }
}

const usdOnly: MoneyValue = {
  code: 'USD', selected: 'USD', setCurrency: () => undefined, rate: 1,
  format: (usd, options) => formatMoney(usd, 'USD', 1, options),
}
const MoneyContext = createContext<MoneyValue>(usdOnly)

export function CurrencyProvider({ children }: PropsWithChildren) {
  const [selected, setSelected] = useState<CurrencyCode>(deviceCurrency)
  const fx = useFx()
  const locale = useMemo(deviceLocale, [])

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => { if (isSupportedCurrency(stored)) setSelected(stored) })
      .catch(() => undefined)
  }, [])

  const setCurrency = useCallback((code: CurrencyCode) => {
    setSelected(code)
    void AsyncStorage.setItem(STORAGE_KEY, code).catch(() => undefined)
  }, [])

  const value = useMemo<MoneyValue>(() => {
    const fxRate = selected === 'USD' ? 1 : fx.data?.rates[selected]
    // Until rates load (or if a rate is missing), show USD rather than a guessed conversion.
    const code: CurrencyCode = fxRate ? selected : 'USD'
    const rate = fxRate ?? 1
    return { code, selected, setCurrency, rate, format: (usd, options) => formatMoney(usd, code, rate, options, locale) }
  }, [selected, fx.data, setCurrency, locale])

  return <MoneyContext.Provider value={value}>{children}</MoneyContext.Provider>
}

export function useMoney() {
  return useContext(MoneyContext)
}
