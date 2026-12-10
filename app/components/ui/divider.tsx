import { View } from 'react-native'
import { useTheme } from '@/constants/spotted-theme'

export function Divider() {
  const { colors } = useTheme()
  return <View style={{ height: 1, backgroundColor: colors.hairline, alignSelf: 'stretch' }} />
}
