import type { LucideIcon } from 'lucide-react-native'
import { useTheme } from '@/constants/spotted-theme'
import { PressableScale } from './pressable-scale'
import type { Tone } from './text'

export function IconButton({
  icon: Icon, onPress, label, size = 44, tone, filled = false, disabled = false,
}: {
  icon: LucideIcon
  onPress: () => void
  label: string
  size?: number
  tone?: Tone
  filled?: boolean
  disabled?: boolean
}) {
  const { colors } = useTheme()
  const touch = Math.max(44, size)
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: touch, height: touch, borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled ? colors.elevated : 'transparent', opacity: disabled ? 0.45 : 1,
      }}
    >
      <Icon size={Math.round(size * 0.5)} color={tone ? colors[tone] : colors.text} strokeWidth={2.2} />
    </PressableScale>
  )
}
