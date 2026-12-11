import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'
import { marketStatus } from '@/features/market/market-hours'
import { Caption } from './text'

/** "NYSE open · closes 4:00 PM ET" with a coloured dot. Re-renders every 60 s. */
export function MarketStatusPill() {
  const { colors, radius, space } = useTheme()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const status = marketStatus(now)
  return (
    <View
      accessibilityLabel={status.label.replace('·', ',')}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.s,
        paddingHorizontal: space.s, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.elevated,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: status.open ? colors.gain : colors.faint }} />
      <Caption muted numberOfLines={1}>{status.label}</Caption>
    </View>
  )
}
