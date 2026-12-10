import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { CollectionProvider } from '@/features/collection/collection-provider'
import { NetworkProvider } from '@/features/network/network-provider'
import { SeekerWalletProvider } from '@/components/seeker-wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { ToastProvider } from '@/components/ui'

const queryClient = new QueryClient()
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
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
    </QueryClientProvider>
  )
}
