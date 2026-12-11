import { getAddMemoInstruction } from '@solana-program/memo'
import { lamports, signature } from '@solana/kit'
import * as Haptics from 'expo-haptics'
import { Droplets, ExternalLink, LogIn, LogOut, PenLine, Send, Wallet } from 'lucide-react-native'
import { useState } from 'react'
import { Linking } from 'react-native'
import {
  AppHeader, Badge, Body, Button, Caption, Card, CopyField, Disclosure, Label, Notice, Screen, Segmented, useToast,
} from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useNetwork } from '@/features/network/use-network'
import { SeekerCard } from '@/features/seeker/seeker-card'

function walletError(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  switch (code) {
    case 'no-wallet-found':
      return 'Install an Android wallet that supports Mobile Wallet Adapter, then try again.'
    case 'authorization-declined':
    case 'request-declined':
    case 'cancelled':
      return 'The wallet request was declined.'
    case 'association-failed':
    case 'session-closed':
      return 'Could not reach the wallet. Open it, unlock it, then try again.'
    default:
      return error instanceof Error ? error.message : 'The wallet action could not be completed.'
  }
}

type Outcome = { tone: 'success' | 'error' | 'info'; message: string }

export default function ProfileScreen() {
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Outcome>()
  const [transaction, setTransaction] = useState<string>()
  const devnet = wallet.chain === 'solana:devnet'

  async function run(action: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setNotice(undefined)
    try {
      const message = await action()
      setNotice({ tone: 'success', message })
      toast.show(message)
    } catch (error) {
      setNotice({ tone: 'error', message: walletError(error) })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
    } finally {
      setBusy(false)
    }
  }

  async function sendMemo() {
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
        <Label muted>Network</Label>
        <Segmented
          label="Network"
          disabled={busy}
          value={network.chain}
          onChange={(id) => {
            const choice = network.networks.find((candidate) => candidate.id === id)
            if (!choice) return
            setNotice(undefined)
            setTransaction(undefined)
            network.setSelectedNetwork(choice)
          }}
          options={network.networks.map((choice) => ({ value: choice.id, label: choice.id === 'solana:devnet' ? 'Devnet' : 'Mainnet' }))}
        />
        {wallet.account ? (
          <>
            <CopyField key={wallet.account.address} label="Connected wallet" value={wallet.account.address} />
            <Button title="Sign in to Spotted" icon={LogIn} loading={busy} onPress={() => { void run(async () => {
              await wallet.signIn({ statement: 'Sign in to Spotted', address: wallet.account?.address, uri: wallet.identity.uri, chainId: wallet.chain })
              return 'Signed in to Spotted.'
            }) }} />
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
            <Button title={busy ? 'Waiting for wallet…' : 'Connect wallet'} icon={Wallet} loading={busy} onPress={() => { void run(async () => {
              await wallet.connect()
              return 'Wallet connected.'
            }) }} />
          </>
        )}
        <Badge tone={devnet ? 'accent' : 'warn'}>{devnet ? 'Devnet · free test network' : 'Mainnet · real funds'}</Badge>
      </Card>
      {notice ? <Notice tone={notice.tone}>{notice.message}</Notice> : null}

      <SeekerCard owner={wallet.account?.address} />

      {devnet ? (
        <Card>
          <Disclosure title="Developer tools">
            <Caption muted>Devnet SOL is free test money for paying network fees.</Caption>
            <Button variant="secondary" title="Request devnet airdrop" icon={Droplets} disabled={busy || !wallet.account} onPress={() => { void run(async () => {
              const address = wallet.account?.address
              if (!address) return 'Connect a wallet first.'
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
          </Disclosure>
        </Card>
      ) : null}
    </Screen>
  )
}
