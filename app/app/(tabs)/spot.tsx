import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import * as ImagePicker from 'expo-image-picker'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Camera, Images, Search } from 'lucide-react-native'
import { Linking, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Body, BodyStrong, Button, Caption, H1, Notice } from '@/components/ui'
import { radius, space, useTheme } from '@/constants/spotted-theme'
import { preparePhoto, type SpotPhoto } from '@/features/spot/photo'
import { SpotResult } from '@/features/spot/result'
import { Scanning } from '@/features/spot/scanning'
import { identifyImage, type VisionResult } from '@/services/vision-api'

type ScanState = 'idle' | 'opening' | 'scanning'

export default function SpotScreen() {
  const router = useRouter()
  const { colors } = useTheme()
  const camera = useRef<CameraView>(null)
  const active = useRef<AbortController | null>(null)
  const [lastPhoto, setLastPhoto] = useState<SpotPhoto | null>(null)
  const [permission, requestPermission] = useCameraPermissions()
  const [focused, setFocused] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState<string>()
  const [status, setStatus] = useState<ScanState>('idle')
  const [error, setError] = useState<string>()
  const [result, setResult] = useState<VisionResult>()

  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => {
        active.current?.abort()
        active.current = null
        setLastPhoto(null)
        setFocused(false)
        setCameraReady(false)
        setStatus('idle')
        setError(undefined)
        setResult(undefined)
      }
    }, []),
  )

  async function scan(getPhoto: () => Promise<SpotPhoto | null>) {
    if (active.current) return
    const request = new AbortController()
    active.current = request
    setError(undefined)
    setStatus('opening')
    let timeout: ReturnType<typeof setTimeout> | undefined

    try {
      const photo = await getPhoto()
      if (!photo || request.signal.aborted) return
      setLastPhoto(photo)
      setStatus('scanning')
      const image = await preparePhoto(photo)
      if (request.signal.aborted) return
      timeout = setTimeout(() => {
        setError('The scan took too long. Try again.')
        request.abort()
      }, 35_000)
      const identified = await identifyImage(image, request.signal)
      if (!request.signal.aborted) {
        setLastPhoto(null)
        setResult(identified)
      }
    } catch (error) {
      if (!request.signal.aborted) setError(error instanceof Error ? error.message : 'The scan failed. Try again.')
    } finally {
      clearTimeout(timeout)
      if (active.current === request) {
        active.current = null
        setStatus('idle')
      }
    }
  }

  function takePhoto() {
    void scan(async () => {
      const view = camera.current
      if (!view || !cameraReady) return null
      setLastPhoto(null)
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
      const photo = await view.takePictureAsync({ quality: 0.85 })
      if (!photo) throw new Error('The camera could not take a photo. Try again.')
      return photo
    })
  }

  function pickPhoto() {
    void scan(async () => {
      setLastPhoto(null)
      const selection = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] })
      return selection.canceled ? null : selection.assets[0]
    })
  }

  const hasCamera = focused && permission?.granted && !cameraError
  const busy = status !== 'idle'

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={{ gap: space.xs }}>
        <H1>Spot</H1>
        <Caption muted>Point. Spot. Own.</Caption>
      </View>
      <View style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
        {hasCamera && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            onCameraReady={() => setCameraReady(true)}
            onMountError={() => {
              setCameraReady(false)
              setCameraError('Camera preview is unavailable.')
            }}
          />
        )}
        {status === 'scanning' ? (
          <View style={[styles.center, { backgroundColor: colors.surface }]}>
            <Scanning />
          </View>
        ) : !hasCamera ? (
          <View style={styles.center}>
            <BodyStrong>Spot a brand or asset</BodyStrong>
            <Body muted>
              {cameraError ??
                (permission?.granted === false
                  ? 'Enable camera access to scan, or pick a photo from your gallery.'
                  : 'Point your camera at a logo or product label.')}
            </Body>
            {cameraError ? (
              <Button title="Retry camera" variant="secondary" size="md" onPress={() => setCameraError(undefined)} />
            ) : permission && !permission.granted ? (
              <Button
                title={permission.canAskAgain ? 'Enable camera' : 'Open settings'}
                variant="secondary"
                size="md"
                icon={Camera}
                onPress={() => {
                  const action = permission.canAskAgain ? requestPermission() : Linking.openSettings()
                  void action.catch(() => setError('Could not open camera permissions.'))
                }}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      {error && (
        <Notice tone="error">
          <View style={{ gap: space.s }}>
          <Body>{error}</Body>
          {lastPhoto && (
            <Button
              title="Retry scan"
              variant="secondary"
              size="md"
              disabled={busy}
              onPress={() => {
                void scan(async () => lastPhoto)
              }}
            />
          )}
          </View>
        </Notice>
      )}
      {hasCamera && <Button title="Take photo" icon={Camera} loading={status === 'opening'} disabled={busy || !cameraReady} onPress={takePhoto} />}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}>
          <Button title="Pick a photo" icon={Images} variant={hasCamera ? 'secondary' : 'primary'} size="md" disabled={busy} onPress={pickPhoto} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Search" icon={Search} variant="secondary" size="md" onPress={() => router.push('/search')} />
        </View>
      </View>
      {result && <SpotResult result={result} dismiss={() => setResult(undefined)} />}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.l, gap: space.m },
  preview: { flex: 1, minHeight: 120, overflow: 'hidden', borderWidth: 1, borderRadius: radius.xl },
  center: { flex: 1, justifyContent: 'center', gap: space.m, padding: space.l },
})
