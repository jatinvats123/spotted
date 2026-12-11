import { useRouter } from 'expo-router'
import { Bell, Wallet } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BrandMark } from '@/components/brand-mark'
import { Body, Button, Card, Display, H1, HoldToConfirm, Notice, Skeleton } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useTheme } from '@/constants/spotted-theme'
import { enableAlerts } from '@/features/alerts/alerts-native'
import { markOnboarded } from '@/features/onboarding/onboarding-flag'

type Slide = { key: string; title: string; body: string; art: 'mark' | 'rows' | 'hold' }

const SLIDES: Slide[] = [
  { key: 'point', title: 'Point.', body: 'Aim your camera at a logo or product you love.', art: 'mark' },
  { key: 'spot', title: 'Spot.', body: 'We find the company and every tokenized version of its stock on Solana, using live CoinGecko data.', art: 'rows' },
  { key: 'own', title: 'Own.', body: 'Buy in seconds from your own wallet, or try it free on devnet first.', art: 'hold' },
]

type Stage = 'slides' | 'connect' | 'alerts'

export default function OnboardingScreen() {
  const router = useRouter()
  const wallet = useSeekerWallet()
  const { colors, space } = useTheme()
  const { width } = useWindowDimensions()
  const list = useRef<FlatList<Slide>>(null)
  const [page, setPage] = useState(0)
  const [stage, setStage] = useState<Stage>('slides')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  async function finish() {
    await markOnboarded()
    router.replace('/spot')
  }

  function next() {
    if (page < SLIDES.length - 1) list.current?.scrollToIndex({ index: page + 1, animated: true })
    else setStage('connect')
  }

  async function connect() {
    setBusy(true)
    setMessage(undefined)
    try {
      await wallet.connect()
      setStage('alerts')
    } catch {
      // Never block: the wallet can be connected later from Profile.
      setMessage('No wallet connected. You can connect one later from Profile.')
    } finally {
      setBusy(false)
    }
  }

  async function alerts() {
    setBusy(true)
    await enableAlerts().catch(() => 'unavailable')
    setBusy(false)
    await finish()
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ height: 56, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: space.l }}>
        {stage === 'slides' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Skip intro" onPress={() => setStage('connect')} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Body muted>Skip</Body>
          </Pressable>
        ) : null}
      </View>

      {stage === 'slides' ? (
        <>
          <FlatList
            ref={list}
            data={SLIDES}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(s) => s.key}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            renderItem={({ item, index }) => (
              <View style={{ width, flex: 1, paddingHorizontal: space.xxl, justifyContent: 'center', gap: space.xxl }}>
                <View style={{ height: 240, alignItems: 'center', justifyContent: 'center' }}>
                  {item.art === 'mark' ? <BrandMark size={140} animated /> : null}
                  {item.art === 'rows' && page === index ? <RowsArt /> : null}
                  {item.art === 'hold' ? <View style={{ alignSelf: 'stretch' }}><HoldToConfirm label="Hold to buy" onConfirm={() => undefined} demo /></View> : null}
                </View>
                <View style={{ gap: space.m }}>
                  <Display>{item.title}</Display>
                  <Body muted style={{ fontSize: 17, lineHeight: 24 }}>{item.body}</Body>
                </View>
              </View>
            )}
          />
          <View style={{ padding: space.l, gap: space.l }}>
            <View accessibilityLabel={`Page ${page + 1} of ${SLIDES.length}`} style={{ flexDirection: 'row', justifyContent: 'center', gap: space.s }}>
              {SLIDES.map((s, i) => (
                <View key={s.key} style={{ width: i === page ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? colors.accent : colors.hairline }} />
              ))}
            </View>
            <Button title={page === SLIDES.length - 1 ? 'Get started' : 'Next'} onPress={next} />
          </View>
        </>
      ) : null}

      {stage === 'connect' ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1, padding: space.xxl, justifyContent: 'space-between' }}>
          <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={32} color={colors.accent} />
            </View>
            <H1>Connect your wallet</H1>
            <Body muted style={{ fontSize: 17, lineHeight: 24 }}>See what you own and buy from your own wallet. Your keys stay in the wallet: Spotted only asks it to sign.</Body>
            {message ? <Notice tone="info">{message}</Notice> : null}
          </View>
          <View style={{ gap: space.s }}>
            <Button title={busy ? 'Waiting for wallet…' : 'Connect wallet'} icon={Wallet} loading={busy} onPress={() => { void connect() }} />
            <Button variant="ghost" title="Not now" disabled={busy} onPress={() => setStage('alerts')} />
          </View>
        </Animated.View>
      ) : null}

      {stage === 'alerts' ? (
        <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1, padding: space.xxl, justifyContent: 'space-between' }}>
          <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={32} color={colors.accent} />
            </View>
            <H1>Price alerts</H1>
            <Body muted style={{ fontSize: 17, lineHeight: 24 }}>Get a notification when something you spotted moves past the alert you set.</Body>
          </View>
          <View style={{ gap: space.s }}>
            <Button title="Turn on price alerts" icon={Bell} loading={busy} onPress={() => { void alerts() }} />
            <Button variant="ghost" title="Later" disabled={busy} onPress={() => { void finish() }} />
          </View>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  )
}

/** Three skeleton rows sliding in: the shape of a result, with no numbers. */
function RowsArt() {
  const { space } = useTheme()
  return (
    <View style={{ alignSelf: 'stretch', gap: space.s }}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} entering={FadeInRight.delay(120 + i * 140).duration(380)}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <Skeleton.Circle size={36} />
              <View style={{ flex: 1, gap: space.s }}>
                <Skeleton.Line width="50%" />
                <Skeleton.Line width="30%" height={10} />
              </View>
              <Skeleton.Line width={56} />
            </View>
          </Card>
        </Animated.View>
      ))}
    </View>
  )
}
