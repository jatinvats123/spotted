import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Attribution, Button, Caption, H2, ListRow, TokenLogo } from '@/components/ui'
import { useTheme } from '@/constants/spotted-theme'
import type { VisionDetection } from '@/services/vision-api'
import { brandBoxPosition } from './brand-box-position'
import type { SpotPhoto } from './photo'

function brandName(item: VisionDetection) {
  return item.identification.brand ?? item.identification.company ?? item.identification.ticker ?? 'Recognized asset'
}

export function MultiBrandOverlay({ items, photo, width, height, top, onSelect, onDone }: {
  items: VisionDetection[]
  photo: SpotPhoto
  width: number
  height: number
  top: number
  onSelect: (item: VisionDetection) => void
  onDone: () => void
}) {
  const { colors, radius, space } = useTheme()
  const unboxed = items.filter((item) => !item.box)
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {items.map((item, index) => {
        if (!item.box) return null
        const name = brandName(item)
        const symbol = item.identification.ticker ?? item.identification.cryptoSymbol
        const label = symbol ? `${name} · ${symbol}` : name
        const position = brandBoxPosition(item.box, width, height, photo.width, photo.height)
        const edge = Math.max(0, position.left + 160 - width)
        return (
          <Animated.View entering={FadeIn.duration(240)} key={index} style={{ position: 'absolute', ...position }}>
            <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onSelect(item)}
              hitSlop={{ top: 28, bottom: 14, left: 14, right: 14 }}
              style={{ flex: 1, borderWidth: 2, borderColor: '#C6FF3D', borderRadius: radius.s }}>
              <View pointerEvents="none" style={{ position: 'absolute', left: -edge, bottom: '100%', minWidth: 75, maxWidth: 160, padding: 4, borderRadius: radius.s, backgroundColor: '#0A0B0D' }}>
                <Caption style={{ color: '#C6FF3D' }}>{label}</Caption>
              </View>
            </Pressable>
          </Animated.View>
        )
      })}
      <View pointerEvents="none" style={{ position: 'absolute', top, left: space.l, right: space.l, alignItems: 'center' }}>
        <View style={{ borderRadius: radius.m, paddingHorizontal: space.m, paddingVertical: space.s, backgroundColor: colors.surface }}>
          <H2>{`We spotted ${items.length} brands`}</H2>
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: space.l, left: space.l, right: space.l, gap: space.s,
        borderRadius: radius.l, padding: space.m, backgroundColor: colors.surface }}>
        {unboxed.map((item, index) => (
          <ListRow key={index} left={<TokenLogo label={brandName(item)} size={32} />} title={brandName(item)}
            subtitle={item.identification.ticker ?? undefined} onPress={() => onSelect(item)} />
        ))}
        <Attribution kind="market" />
        <Button variant="secondary" size="md" title="Scan another photo" onPress={onDone} />
      </View>
    </View>
  )
}
