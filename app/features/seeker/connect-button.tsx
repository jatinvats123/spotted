import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'
import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { Wallet } from 'lucide-react-native'
import { View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Caption, Notice, useToast } from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import { useWalletAvailability, walletAvailabilityKey } from './use-wallet-availability'
import { WALLET_MISSING, walletErrorMessage } from './wallet-errors'

type ConnectWalletButtonProps = {
  variant: 'connect' | 'sign-in'
  disabled?: boolean
  onSuccess?: () => void
}

export function ConnectWalletButton({ variant, disabled = false, onSuccess }: ConnectWalletButtonProps) {
  const wallet = useSeekerWallet()
  const { scheme, space } = useTheme()
  const availability = useWalletAvailability()
  const queryClient = useQueryClient()
  const toast = useToast()
  const isDisabled = disabled || wallet.busy

  async function openWallet() {
    if (isDisabled) return
    try {
      if (variant === 'connect') await wallet.connect()
      else await wallet.signIn({ statement: 'Sign in to Spotted', address: wallet.account?.address, uri: wallet.identity.uri, chainId: wallet.chain })
      onSuccess?.()
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
      if (code === WALLET_MISSING) {
        await queryClient.cancelQueries({ queryKey: walletAvailabilityKey })
        queryClient.setQueryData(walletAvailabilityKey, 'none')
      }
      const message = walletErrorMessage(code)
      if (message) {
        toast.show(message, 'error')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
      }
    }
  }

  if (availability === 'none') {
    return (
      <View style={{ gap: space.s }}>
        <Notice tone="warn">No Solana wallet found on this phone.</Notice>
        <Button variant="secondary" title="Get a wallet" icon={Wallet} disabled={isDisabled} onPress={() => {
          void WebBrowser.openBrowserAsync('https://solanamobile.com/wallets').catch(() => toast.show('Could not open the link.', 'error'))
        }} />
        <Caption muted>Testing on an emulator? Install Solana&apos;s Fake Wallet.</Caption>
      </View>
    )
  }
  if (availability === 'certified') {
    return (
      <SeekerConnectButton variant={variant} theme={scheme} enabled={!isDisabled}
        style={{ height: 56, alignSelf: 'stretch' }} onPress={() => void openWallet()} />
    )
  }
  return (
    <Button title={variant === 'connect' ? 'Connect wallet' : 'Sign in with Solana'}
      icon={Wallet} loading={wallet.busy} disabled={isDisabled} onPress={() => void openWallet()} />
  )
}
