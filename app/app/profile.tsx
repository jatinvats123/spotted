import { getAddMemoInstruction } from '@solana-program/memo'
import { lamports, signature } from '@solana/kit'
import Constants from 'expo-constants'
import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { Check, Droplets, ExternalLink, LogOut, PenLine, Send } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, ScrollView, Switch, View } from 'react-native'
import {
  AppHeader, Attribution, Avatar, Badge, Body, Button, Caption, Card, CopyField, Disclosure, H2,
  Label, ListRow, Notice, Screen, Segmented, Sheet, useToast,
} from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import { digestEnabled, enableAlerts, sendTestNotifications, setDigestEnabled } from '@/features/alerts/alerts-native'
import { useMoney } from '@/features/currency/currency'
import { SUPPORTED_CURRENCIES } from '@/features/currency/format-money'
import { useNetwork } from '@/features/network/use-network'
import { ConnectWalletButton } from '@/features/seeker/connect-button'
import { useSeekerStatus } from '@/features/seeker/use-seeker-status'
import { useSkrName } from '@/features/seeker/use-skr-name'
import { useWalletAvailability } from '@/features/seeker/use-wallet-availability'
import { walletDisplayName } from '@/features/seeker/wallet-display'
import { formatTokenAmount } from '@/features/trade/amounts'
import { walletErrorMessage } from '@/features/trade/trade-safety'

const WORKER_URL = 'https://spotted-api.spotted-worker.workers.dev'
const SOURCE_URL = 'https://github.com/jatinvats123/spotted'
const SOURCES = [
  { name: 'CoinGecko API', use: 'Market data, tokenized stocks and derivatives', url: 'https://www.coingecko.com/en/api' },
  { name: 'GeckoTerminal', use: 'Onchain prices, pools, trades and holders', url: 'https://www.geckoterminal.com/' },
  { name: 'Jupiter', use: 'Swap quotes and routing', url: 'https://jup.ag/' },
  { name: 'Google Gemini', use: 'Brand and logo recognition in photos', url: 'https://ai.google.dev/' },
]

type Outcome = { tone: 'success' | 'error' | 'info'; message: string }

export default function ProfileScreen() {
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const toast = useToast()
  const { colors, space } = useTheme()
  const money = useMoney()
  const seeker = useSeekerStatus(wallet.account?.address)
  const skrName = useSkrName(wallet.account?.address)
  const availability = useWalletAvailability()
  const [runningAction, setBusy] = useState(false)
  const busy = wallet.busy || runningAction
  const running = useRef(false)
  const [notice, setNotice] = useState<Outcome>()
  const [transaction, setTransaction] = useState<string>()
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [alerts, setAlerts] = useState<Notifications.NotificationPermissionsStatus>()
  const [digest, setDigest] = useState<boolean>()
  const devnet = wallet.chain === 'solana:devnet'

  useEffect(() => {
    function refreshPermission() {
      void Notifications.getPermissionsAsync().then(setAlerts).catch(() => undefined)
    }
    refreshPermission()
    void digestEnabled().then(setDigest).catch(() => setDigest(true))
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermission()
    })
    return () => subscription.remove()
  }, [])

  function openLink(url: string) {
    void Linking.openURL(url).catch(() => toast.show('Could not open the link.', 'error'))
  }

  async function turnOnAlerts() {
    try {
      if (alerts?.canAskAgain === false) {
        await Linking.openSettings()
        return
      }
      const result = await enableAlerts()
      const permission = await Notifications.getPermissionsAsync()
      setAlerts(permission)
      if (result === 'enabled') toast.show('Price alerts are on.')
      else if (!permission.canAskAgain) await Linking.openSettings()
    } catch {
      toast.show('Price alerts could not be enabled.', 'error')
    }
  }

  async function run(action: () => Promise<string>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setNotice(undefined)
    try {
      const message = await action()
      setNotice({ tone: 'success', message })
      toast.show(message)
    } catch (error) {
      setNotice({ tone: 'error', message: walletErrorMessage(error) })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  async function sendMemo() {
    if (!devnet || !wallet.account) throw new Error('Connect a devnet wallet first.')
    setTransaction(undefined)
    const submitted = await wallet.sendTransactions([getAddMemoInstruction({ memo: 'spotted:test:' + Date.now() })])
    setTransaction(submitted)
    const id = signature(submitted)
    for (let attempt = 0; attempt < 20; attempt++) {
      const confirmation = await wallet.client.rpc.getSignatureStatuses([id], { searchTransactionHistory: true }).send()
      const status = confirmation.value[0]
      if (status?.err) throw new Error('The devnet transaction failed. Check it on Solana Explorer.')
      if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
        return 'Devnet memo transaction confirmed.'
      }
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    return 'Transaction submitted. Check Solana Explorer for confirmation.'
  }

  return (
    <Screen header={<AppHeader back title="Profile" />}>
      <Card>
        <H2>Account</H2>
        {wallet.account ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Avatar size={56} address={wallet.account.address} accessibilityLabel={walletDisplayName(wallet.account.address, skrName)} />
              <View style={{ flex: 1 }}>
                {skrName ? <H2>{skrName}</H2> : null}
                <CopyField key={wallet.account.address} label="Connected wallet" value={wallet.account.address} />
                {availability === 'certified' ? <Badge tone="accent">Seeker wallet</Badge> : null}
              </View>
            </View>
            {seeker.data?.isGenesisHolder ? <Badge tone="accent">Seeker Genesis</Badge> : null}
            <ListRow title="SKR balance" subtitle="Solana mainnet"
              right={seeker.data ? formatTokenAmount(seeker.data.skrBalance) + ' SKR' : '—'} />
            <ConnectWalletButton variant="sign-in" disabled={busy} onSuccess={() => {
              setNotice({ tone: 'success', message: 'Signed in to Spotted.' })
              toast.show('Signed in to Spotted.')
            }} />
            <Button variant="secondary" title="Sign message" icon={PenLine} disabled={busy} onPress={() => { void run(async () => {
              await wallet.signMessages(new TextEncoder().encode('Sign in to Spotted'))
              return 'Message signed.'
            }) }} />
            <Button variant="ghost" size="md" title="Disconnect" icon={LogOut} disabled={busy} onPress={() => { void run(async () => {
              await wallet.disconnect()
              return 'Wallet disconnected.'
            }) }} />
          </>
        ) : (
          <>
            <Body muted>Connect a Mobile Wallet Adapter wallet. Your keys stay in the wallet; Spotted only asks it to sign.</Body>
            <ConnectWalletButton variant="connect" disabled={busy} onSuccess={() => {
              setNotice({ tone: 'success', message: 'Wallet connected.' })
              toast.show('Wallet connected.')
            }} />
          </>
        )}
      </Card>
      {notice ? <Notice tone={notice.tone}>{notice.message}</Notice> : null}

      <Card>
        <H2>Settings</H2>
        <ListRow title="Currency" right={money.selected} chevron onPress={() => setCurrencyOpen(true)} />
        <ListRow title="Price alerts" subtitle={alerts ? alerts.granted ? 'On' : 'Off' : 'Checking permission…'}
          right={alerts && !alerts.granted
            ? <Button title="Turn on" size="md" variant="secondary" onPress={() => void turnOnAlerts()} />
            : undefined} />
        <ListRow title="Market-open digest" subtitle={alerts?.granted ? undefined : 'Turn on price alerts to receive it'}
          right={<Switch accessibilityLabel="Market-open digest" value={!!alerts?.granted && digest === true}
            disabled={!alerts?.granted || digest === undefined} trackColor={{ true: colors.accent }}
            onValueChange={(enabled) => {
              setDigest(enabled)
              void setDigestEnabled(enabled).catch(() => {
                setDigest(!enabled)
                toast.show('Could not save the digest setting.', 'error')
              })
            }} />} />
        <Label muted>Network</Label>
        <Segmented label="Network" disabled={busy} value={network.chain}
          onChange={(id) => {
            if (running.current) return
            const choice = network.networks.find((candidate) => candidate.id === id)
            if (!choice) return
            setNotice(undefined)
            setTransaction(undefined)
            network.setSelectedNetwork(choice)
          }}
          options={network.networks.map((choice) => ({ value: choice.id, label: choice.id === 'solana:devnet' ? 'Devnet' : 'Mainnet' }))} />
        <Caption muted>Paper spots use devnet. Real buys use mainnet.</Caption>
      </Card>
      <Card>
        <H2>Data sources</H2>
        {SOURCES.map((source) => (
          <ListRow key={source.name} title={source.name} subtitle={source.use}
            right={<ExternalLink size={16} color={colors.muted} />} onPress={() => openLink(source.url)} />
        ))}
        <Attribution kind="market" />
        <Attribution kind="onchain" />
      </Card>
      <Card>
        <H2>About</H2>
        <ListRow title="Version" right={Constants.expoConfig?.version ?? '—'} />
        <ListRow title="Privacy" chevron onPress={() => openLink(WORKER_URL + '/privacy.html')} />
        <ListRow title="Terms" chevron onPress={() => openLink(WORKER_URL + '/terms.html')} />
        <ListRow title="Source code" chevron onPress={() => openLink(SOURCE_URL)} />
      </Card>

      {devnet || __DEV__ ? (
        <Card>
          <Disclosure title="Developer tools">
            {__DEV__ ? <Button variant="secondary" title="Send test notifications" disabled={busy}
              onPress={() => void run(sendTestNotifications)} /> : null}
            {devnet ? <>
            <Caption muted>Devnet SOL is free test money for paying network fees.</Caption>
            <Button variant="secondary" title="Request devnet airdrop" icon={Droplets} disabled={busy || !wallet.account} onPress={() => { void run(async () => {
              const address = wallet.account?.address
              if (!devnet || !address) throw new Error('Connect a devnet wallet first.')
              try {
                await wallet.client.rpc.requestAirdrop(address, lamports(1_000_000_000n)).send()
                return 'Devnet airdrop requested.'
              } catch {
                throw new Error('The airdrop failed. Try Solana Faucet with your devnet address.')
              }
            }) }} />
            <Button variant="secondary" title="Open Solana Faucet" icon={ExternalLink} onPress={() => { void Linking.openURL('https://faucet.solana.com').catch(() => undefined) }} />
            <Button title="Send test transaction" icon={Send} disabled={busy || !wallet.account} onPress={() => { void run(sendMemo) }} />
            {transaction ? <Button variant="ghost" size="md" title="View devnet transaction" icon={ExternalLink} onPress={() => {
              void Linking.openURL(network.getExplorerUrl('tx/' + transaction)).catch(() => undefined)
            }} /> : null}
            </> : null}
          </Disclosure>
        </Card>
      ) : null}
      <Sheet title="Currency" visible={currencyOpen} onClose={() => setCurrencyOpen(false)}>
        <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled">
          {SUPPORTED_CURRENCIES.map(({ code, name }) => (
            <ListRow key={code} title={code} subtitle={name}
              accessibilityLabel={code + ', ' + name + (code === money.selected ? ', selected' : '')}
              right={code === money.selected ? <Check size={20} color={colors.accent} /> : undefined}
              onPress={() => { money.setCurrency(code); setCurrencyOpen(false) }} />
          ))}
        </ScrollView>
      </Sheet>
    </Screen>
  )
}
