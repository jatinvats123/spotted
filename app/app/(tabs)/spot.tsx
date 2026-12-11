import { useQueryClient } from '@tanstack/react-query'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import * as ImagePicker from 'expo-image-picker'
import { type Href, useIsFocused, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Camera, Images, Search, Settings, Zap, ZapOff } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Image, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Body, Button, Card, H2, IconButton, PressableScale, TokenLogo } from '@/components/ui'
import { useTheme, withAlpha } from '@/constants/spotted-theme'
import { useCollection } from '@/features/collection/collection-provider'
import { addRecognizedScans } from '@/features/collection/scan-dedupe'
import type { NewSpot } from '@/features/collection/types'
import { queryKeys } from '@/features/data/query-keys'
import { MultiBrandOverlay } from '@/features/spot/multi-brand-overlay'
import { preparePhoto, type PreparedPhoto, type SpotPhoto } from '@/features/spot/photo'
import { ResultSheet, type SheetContent } from '@/features/spot/result-sheet'
import { ScanProgress } from '@/features/spot/scan-progress'
import { INITIAL_STEPS, retryVisionPhoto, scanErrorMessage, type ScanSteps, stepsAfterIdentify } from '@/features/spot/spot-logic'
import { Viewfinder, viewfinderBox } from '@/features/spot/viewfinder'
import { recommend } from '@/features/stock/recommend'
import { tradeHref } from '@/features/trade/trade-params'
import { getStock, getToken } from '@/services/market-api'
import { identifyImage, type VisionDetection, type VisionResult } from '@/services/vision-api'

const SCAN_TIMEOUT_MS = 50_000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
type MultiResult = { items: VisionDetection[]; spots: (NewSpot & { rwaId: string })[] }

export default function SpotScreen() {
  const router = useRouter()
  const focused = useIsFocused()
  const queryClient = useQueryClient()
  const collection = useCollection()
  const insets = useSafeAreaInsets()
  const { colors, space, type } = useTheme()
  const { width } = useWindowDimensions()
  const camera = useRef<CameraView>(null)
  const active = useRef<AbortController | null>(null)
  const [permission, requestPermission] = useCameraPermissions()
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState<string>()
  const [torch, setTorch] = useState(false)
  const [height, setHeight] = useState(0)
  const [photo, setPhoto] = useState<SpotPhoto | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [steps, setSteps] = useState<ScanSteps>(INITIAL_STEPS)
  const [sheet, setSheet] = useState<SheetContent | null>(null)
  const [multiResult, setMultiResult] = useState<MultiResult | null>(null)
  const savedMulti = useRef<MultiResult | null>(null)
  const [focusedBefore, setFocusedBefore] = useState(focused)

  // Leaving the tab resets the camera UI (state adjusted during render) and aborts a scan in flight (effect).
  if (focusedBefore !== focused) {
    setFocusedBefore(focused)
    if (!focused) {
      setPhoto(null)
      setSheet(null)
      setMultiResult(null)
      setCameraReady(false)
      setTorch(false)
    }
  }
  useEffect(() => {
    if (focused) return
    active.current?.abort()
    active.current = null
  }, [focused])
  useEffect(() => {
    if (!multiResult || !collection.ready || savedMulti.current === multiResult) return
    savedMulti.current = multiResult
    addRecognizedScans(collection, multiResult.spots)
  }, [collection, multiResult])

  async function loadScannedAsset(result: VisionResult) {
    const match = result.match
    if (match?.type === 'stock') {
      const stock = await queryClient.fetchQuery({
        queryKey: queryKeys.stock(match.id), queryFn: ({ signal }) => getStock(match.id, signal), staleTime: 30_000,
      }).catch(() => null)
      const best = stock ? recommend(stock.versions, stock.fair.referenceKind).best?.version : null
      const company = stock?.company ?? match.company
      const ticker = stock?.ticker ?? match.ticker
      const spot: NewSpot & { rwaId: string } = {
        kind: 'scan', company, ticker, rwaId: match.id, symbol: best?.symbol ?? ticker, name: best?.name ?? company,
        mint: best?.solanaMint ?? null, issuer: best?.issuer ?? undefined, priceUsd: best?.priceUsd ?? null,
      }
      return spot
    }
    if (match?.type === 'coin' && match.solanaMint) {
      const mint = match.solanaMint
      await queryClient.fetchQuery({ queryKey: queryKeys.token(mint), queryFn: ({ signal }) => getToken(mint, signal), staleTime: 30_000 }).catch(() => null)
    }
    return null
  }

  async function scan(getPhoto: () => Promise<SpotPhoto | null>, preparedPhoto?: PreparedPhoto) {
    if (active.current) return
    const request = new AbortController()
    active.current = request
    let timeout: ReturnType<typeof setTimeout> | undefined
    let prepared: { shot: SpotPhoto; payload: PreparedPhoto } | undefined
    try {
      const shot = await getPhoto()
      if (!shot || request.signal.aborted) return
      setPhoto(shot)
      setSheet(null)
      setMultiResult(null)
      setSteps(INITIAL_STEPS)
      const payload = preparedPhoto ?? await preparePhoto(shot)
      prepared = { shot, payload }
      if (request.signal.aborted) return
      timeout = setTimeout(() => request.abort(new Error('The scan took too long. Try again.')), SCAN_TIMEOUT_MS)

      // Step 1: the vision call.
      const result = await identifyImage(payload.image, request.signal)
      if (request.signal.aborted) return
      const items = result.items?.length && result.items.length > 1 ? result.items : null
      const matches = items ?? [result]
      const hasMatch = matches.some((item) => item.match)
      setSteps({ identify: 'done', match: hasMatch ? 'active' : 'skipped', liquidity: hasMatch ? 'waiting' : 'skipped' })
      // Step 2 comes from the same response; shown 200 ms later only so it can be read.
      await wait(200)
      if (request.signal.aborted) return
      setSteps(stepsAfterIdentify(hasMatch))

      // Step 3: the stock (or token) data the sheet needs.
      const found = await Promise.all(matches.map(loadScannedAsset))
      if (request.signal.aborted) return
      if (hasMatch) {
        setSteps({ identify: 'done', match: 'done', liquidity: 'done' })
        await wait(250)
        if (request.signal.aborted) return
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      if (items) {
        setPhoto(payload.preview)
        setMultiResult({ items, spots: found.filter((spot) => spot !== null) })
      } else {
        setSheet({ kind: 'result', result })
      }
    } catch (error) {
      if (request.signal.aborted && !(request.signal.reason instanceof Error)) return
      const reason = request.signal.aborted ? request.signal.reason : error
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
      const captured = prepared
      const retry = captured && retryVisionPhoto(reason, () => { void scan(async () => captured.shot, captured.payload) })
      setSheet({ kind: 'error', message: scanErrorMessage(reason), retry })
    } finally {
      clearTimeout(timeout)
      if (active.current === request) active.current = null
    }
  }

  function cancel() {
    active.current?.abort()
    active.current = null
    void queryClient.cancelQueries({ queryKey: ['stock'] })
    void queryClient.cancelQueries({ queryKey: ['token'] })
    setPhoto(null)
  }

  function closeSheet() {
    setSheet(null)
    if (!multiResult) setPhoto(null)
  }

  function takePhoto() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
    void scan(async () => {
      const view = camera.current
      if (!view || !cameraReady) return null
      const shot = await view.takePictureAsync({ quality: 0.85 })
      if (!shot) throw new Error('The camera could not take a photo. Try again.')
      return shot
    })
  }

  function pickPhoto() {
    void scan(async () => {
      const selection = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] })
      if (selection.canceled) return null
      setPicked(selection.assets[0].uri)
      return selection.assets[0]
    })
  }

  const newest = collection.items[0]
  const granted = !!permission?.granted
  const showCamera = focused && granted && !cameraError && !photo
  const scanning = photo !== null && sheet === null && !multiResult
  const box = viewfinderBox(0, height)

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {focused ? <StatusBar style="light" /> : null}
      {showCamera ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          onCameraReady={() => setCameraReady(true)}
          onMountError={() => {
            setCameraReady(false)
            setCameraError('Camera preview is unavailable.')
          }}
        />
      ) : null}
      {photo ? (
        <Animated.View entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
          <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode={multiResult ? 'contain' : 'cover'} accessibilityIgnoresInvertColors />
          {!multiResult ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.4)' }]} /> : null}
        </Animated.View>
      ) : null}

      {!multiResult && ((granted && !cameraError) || photo) && height > 0 ? (
        <>
          <Viewfinder locked={photo !== null} height={height} />
          {!photo ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: box.top - 48, alignItems: 'center' }}>
              <View style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' }}>
                <Text maxFontSizeMultiplier={1.3} style={[type.caption, { color: '#fff' }]}>Point at a logo or product</Text>
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {(!granted || cameraError) && !photo ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: space.l, backgroundColor: colors.background }}>
          <Card>
            <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.accent, 0.14) }}>
              <Camera size={26} color={colors.accent} />
            </View>
            <H2>{cameraError ? 'Camera unavailable' : 'Spotted needs your camera to recognise brands'}</H2>
            <Body muted>{cameraError ?? 'Point it at a logo or product, or pick a photo from your gallery.'}</Body>
            {cameraError ? (
              <Button title="Retry camera" icon={Camera} onPress={() => setCameraError(undefined)} />
            ) : permission && !permission.canAskAgain ? (
              <Button title="Open settings" icon={Settings} onPress={() => { void Linking.openSettings().catch(() => undefined) }} />
            ) : (
              <Button title="Allow camera" icon={Camera} onPress={() => { void requestPermission().catch(() => undefined) }} />
            )}
            <Button title="Pick a photo instead" variant="secondary" icon={Images} disabled={scanning} onPress={pickPhoto} />
          </Card>
        </View>
      ) : null}

      {/* Top bar */}
      {granted && !cameraError ? (
        <View style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l, flexDirection: 'row', justifyContent: 'space-between' }}>
          <IconButton icon={torch ? Zap : ZapOff} label={torch ? 'Turn flash off' : 'Turn flash on'} filled disabled={!showCamera} onPress={() => setTorch((on) => !on)} />
          <IconButton icon={Search} label="Search companies" filled onPress={() => router.push('/search')} />
        </View>
      ) : null}

      {/* Bottom: progress while scanning, otherwise the capture bar */}
      {scanning ? (
        <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l }}>
          <ScanProgress steps={steps} onCancel={cancel} />
        </View>
      ) : granted && !cameraError && !photo ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Pick a photo from your gallery"
            onPress={pickPhoto}
            style={{ width: 48, height: 48, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}
          >
            {picked ? <Image source={{ uri: picked }} style={{ width: 48, height: 48 }} /> : <Images size={22} color="#fff" />}
          </PressableScale>
          <Shutter disabled={!cameraReady} onPress={takePhoto} />
          {newest ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Open your latest spot, ${newest.symbol}`}
              onPress={() => {
                if (newest.rwaId) router.push(`/stock/${newest.rwaId}` as Href)
                else if (newest.mint) router.push(tradeHref({ mint: newest.mint, symbol: newest.symbol, name: newest.name, issuer: newest.issuer }))
              }}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <TokenLogo label={newest.symbol} size={44} />
            </PressableScale>
          ) : <View style={{ width: 48 }} />}
        </View>
      ) : null}

      {multiResult && photo ? <MultiBrandOverlay items={multiResult.items} photo={photo} width={width} height={height}
        top={insets.top + space.l + 44} onSelect={(result) => setSheet({ kind: 'result', result })}
        onDone={() => { setMultiResult(null); setSheet(null); setPhoto(null) }} /> : null}
      <ResultSheet content={sheet} onClose={closeSheet} saveScan={!multiResult} />
    </View>
  )
}

/** 76 dp: white 4 px ring around an accent disc that shrinks to 0.86 while pressed. */
function Shutter({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const { colors } = useTheme()
  const scale = useSharedValue(1)
  const inner = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Take photo"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => scale.set(withSpring(0.86, { damping: 15, stiffness: 400 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 15, stiffness: 400 }))}
      onPress={onPress}
      style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent }, inner]} />
    </Pressable>
  )
}
