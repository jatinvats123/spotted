import { useRouter } from 'expo-router'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Body, Button, Card, Source } from '@/components/spotted-ui'
import { space } from '@/constants/spotted-theme'
import type { VisionResult } from '@/services/vision-api'

export function SpotResult({ result, dismiss }: { result: VisionResult; dismiss: () => void }) {
  const router = useRouter()
  const { identification, match } = result
  const cryptoMint = match?.type === 'coin' ? match.solanaMint : null

  return (
    <Modal transparent visible animationType="slide" onRequestClose={dismiss}>
      <View style={styles.overlay}>
        <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <Card>
            <Body strong>
              {match?.type === 'stock'
                ? 'We spotted ' + (identification.brand ?? match.company) + ' · ' + match.ticker
                : match?.type === 'coin'
                  ? match.name + ' · ' + match.symbol
                  : identification.kind === 'unknown'
                    ? 'Couldn’t identify a tradable asset'
                    : 'No tokenized match found'}
            </Body>
            {identification.reason ? <Body muted>{identification.reason}</Body> : null}
            {match?.type === 'stock' && (
              <>
                <Source />
                <Button
                  title={'See ' + match.ticker + ' on Solana'}
                  onPress={() => {
                    dismiss()
                    router.push({ pathname: '/stock/[id]', params: { id: match.id, from: 'scan' } })
                  }}
                />
              </>
            )}
            {match?.type === 'coin' && (
              <>
                <Source />
                {cryptoMint ? (
                  <Button
                    title={'See ' + match.symbol + ' on Solana'}
                    onPress={() => {
                      dismiss()
                      router.push({ pathname: '/token/[mint]', params: { mint: cryptoMint } })
                    }}
                  />
                ) : (
                  <Body muted>CoinGecko lists this asset without a Solana mint.</Body>
                )}
              </>
            )}
            <Button title="Try again" secondary onPress={dismiss} />
            <Button
              title="Search instead"
              secondary
              onPress={() => {
                dismiss()
                router.push('/search')
              }}
            />
          </Card>
        </SafeAreaView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: '#0009', flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: space.medium },
})
