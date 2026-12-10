import { getAddMemoInstruction } from '@solana-program/memo'
import { lamports, signature } from '@solana/kit'
import { useState } from 'react'
import { Linking } from 'react-native'
import { AddressPill, Badge, Body, Button, Card, Page, Title } from '@/components/spotted-ui'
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

export default function WalletScreen() {
  const wallet = useSeekerWallet()
  const network = useNetwork()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [transaction, setTransaction] = useState<string>()
  const devnet = wallet.chain === 'solana:devnet'

  async function run(action: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setNotice(undefined)
    try {
      setNotice(await action())
    } catch (error) {
      setNotice(walletError(error))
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
        return 'Devnet memo transaction confirmed.'
      }
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    return 'Transaction submitted. Check Solana Explorer for confirmation.'
  }

  return (
    <Page>
      <Title>Wallet</Title>
      <SeekerCard owner={wallet.account?.address} />
      <Card>
        <Badge>{devnet ? 'Devnet' : 'Mainnet'}</Badge>
        {wallet.account ? (
          <>
            <Body strong>Connected wallet</Body>
            <AddressPill key={wallet.account.address} address={wallet.account.address} />
            <Button title="Sign in to Spotted" disabled={busy} onPress={() => { void run(async () => {
              await wallet.signIn({ statement: 'Sign in to Spotted', address: wallet.account?.address, uri: wallet.identity.uri, chainId: wallet.chain })
              return 'Signed in to Spotted.'
            }) }} />
            <Button secondary title="Sign message" disabled={busy} onPress={() => { void run(async () => {
              await wallet.signMessages(new TextEncoder().encode('Sign in to Spotted'))
              return 'Message signed.'
            }) }} />
            <Button secondary title="Disconnect" disabled={busy} onPress={() => { void run(async () => {
              await wallet.disconnect()
              return 'Wallet disconnected.'
            }) }} />
          </>
        ) : (
          <Button title={busy ? 'Waiting for wallet…' : 'Connect wallet'} disabled={busy} onPress={() => { void run(async () => {
            await wallet.connect()
            return 'Wallet connected.'
          }) }} />
        )}
      </Card>
      {notice && <Body>{notice}</Body>}
      <Card>
        <Body strong>Network</Body>
        {network.networks.map((choice) => (
          <Button key={choice.id} secondary title={choice.id === 'solana:devnet' ? 'Devnet' : 'Mainnet'}
            disabled={busy || choice.id === network.chain} onPress={() => {
              setNotice(undefined)
              setTransaction(undefined)
              network.setSelectedNetwork(choice)
            }} />
        ))}
      </Card>
      {devnet && (
        <Card>
          <Body strong>Devnet tools</Body>
          <Button secondary title="Request devnet airdrop" disabled={busy || !wallet.account} onPress={() => { void run(async () => {
            const address = wallet.account?.address
            if (!address) return 'Connect a wallet first.'
            try {
              await wallet.client.rpc.requestAirdrop(address, lamports(1_000_000_000n)).send()
              return 'Devnet airdrop requested.'
            } catch {
              return 'The airdrop failed. Try Solana Faucet with your devnet address.'
            }
          }) }} />
          <Button secondary title="Open Solana Faucet" onPress={() => { void Linking.openURL('https://faucet.solana.com').catch(() => undefined) }} />
          <Button title="Send test transaction" disabled={busy || !wallet.account} onPress={() => { void run(sendMemo) }} />
          {transaction && <Button secondary title="View devnet transaction" onPress={() => {
            void Linking.openURL(network.getExplorerUrl('tx/' + transaction)).catch(() => undefined)
          }} />}
        </Card>
      )}
    </Page>
  )
}
