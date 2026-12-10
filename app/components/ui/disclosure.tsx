import { ChevronDown } from 'lucide-react-native'
import { type PropsWithChildren, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, withTiming } from 'react-native-reanimated'
import { useTheme } from '@/constants/spotted-theme'
import { BodyStrong } from './text'

export function Disclosure({ title, children, defaultOpen = false }: PropsWithChildren<{ title: string; defaultOpen?: boolean }>) {
  const { colors, space } = useTheme()
  const [open, setOpen] = useState(defaultOpen)
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: 180 }) }] }))
  return (
    <Animated.View layout={LinearTransition.duration(200)} style={{ gap: space.m }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}
      >
        <BodyStrong>{title}</BodyStrong>
        <Animated.View style={chevron}>
          <ChevronDown size={20} color={colors.muted} />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <View style={{ gap: space.m }}>{children}</View>
        </Animated.View>
      ) : null}
    </Animated.View>
  )
}
