import { CircleCheck, Minus, X } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated'
import { Body, Caption, Card, IconButton } from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import type { ScanSteps, StepState } from './spot-logic'

const LABELS: { key: keyof ScanSteps; label: string }[] = [
  { key: 'identify', label: 'Identifying the brand' },
  { key: 'match', label: 'Matching with CoinGecko' },
  { key: 'liquidity', label: 'Checking Solana liquidity' },
]

/** Honest staged progress: each step completes only when its request does. */
export function ScanProgress({ steps, onCancel }: { steps: ScanSteps; onCancel: () => void }) {
  const { space } = useTheme()
  const current = LABELS.find((step) => steps[step.key] === 'active')
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View accessibilityLiveRegion="polite"><Caption muted>{current ? current.label + '…' : 'Done'}</Caption></View>
          <IconButton icon={X} label="Cancel scan" onPress={onCancel} />
        </View>
        <View style={{ gap: space.m }}>
          {LABELS.map((step) => <StepRow key={step.key} label={step.label} state={steps[step.key]} />)}
        </View>
      </Card>
    </Animated.View>
  )
}

function StepRow({ label, state }: { label: string; state: StepState }) {
  const { colors, space } = useTheme()
  const spoken = state === 'done' ? 'done' : state === 'active' ? 'in progress' : state === 'skipped' ? 'skipped' : 'waiting'
  return (
    <View accessible accessibilityLabel={`${label}, ${spoken}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 28 }}>
      <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
        {state === 'done' ? (
          <Animated.View entering={ZoomIn.springify().damping(14)}><CircleCheck size={22} color={colors.accent} strokeWidth={2.4} /></Animated.View>
        ) : state === 'active' ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : state === 'skipped' ? (
          <Minus size={18} color={colors.faint} />
        ) : (
          <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.hairline }} />
        )}
      </View>
      <Body muted={state !== 'done' && state !== 'active'}>{label}</Body>
    </View>
  )
}
