import Clipboard from '@react-native-clipboard/clipboard'
import * as Haptics from 'expo-haptics'
import { Copy } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'
import { shortAddress } from './format'
import { PressableScale } from './pressable-scale'
import { Body, Caption } from './text'
import { useToast } from './toast'

export function CopyField({ label, value, display }: { label: string; value: string; display?: string }) {
  const { colors, radius, space } = useTheme()
  const toast = useToast()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={'Copy ' + label}
      accessibilityHint={value}
      onPress={() => {
        try {
          Clipboard.setString(value)
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
          toast.show('Copied')
        } catch {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
          toast.show('Could not copy. Try again.', 'error')
        }
      }}
      style={{
        minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m,
        borderRadius: radius.m, backgroundColor: colors.elevated,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Caption muted>{label}</Caption>
        <Body tabular numberOfLines={1}>{display ?? shortAddress(value)}</Body>
      </View>
      <Copy size={18} color={colors.muted} />
    </PressableScale>
  )
}
