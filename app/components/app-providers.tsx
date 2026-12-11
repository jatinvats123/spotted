import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren, useEffect } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { CollectionProvider } from '@/features/collection/collection-provider'
import { CurrencyProvider } from '@/features/currency/currency'
import { NetworkProvider } from '@/features/network/network-provider'
import { SeekerWalletProvider } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { ToastProvider } from '@/components/ui'

const queryClient = new QueryClient()

/** Pauses refetch intervals while the app is in the background. */
function useAppFocus() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      focusManager.setFocused(status === 'active')
    })
    return () => subscription.remove()
  }, [])
}

export function AppProviders({ children }: PropsWithChildren) {
  useAppFocus()
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
        <CollectionProvider>
          <NetworkProvider
            networks={AppConfig.networks}
            render={({ selectedNetwork }) => (
              <SeekerWalletProvider cluster={selectedNetwork} identity={AppConfig.identity}>
                <ToastProvider>{children}</ToastProvider>
              </SeekerWalletProvider>
            )}
          />
        </CollectionProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  )
}
