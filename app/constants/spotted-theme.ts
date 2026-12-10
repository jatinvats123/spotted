import { type TextStyle, useColorScheme } from 'react-native'

export type ThemeColors = {
  background: string
  surface: string
  elevated: string
  hairline: string
  text: string
  muted: string
  faint: string
  accent: string
  onAccent: string
  gain: string
  loss: string
  warn: string
  scrim: string
}

export const palette: { dark: ThemeColors; light: ThemeColors } = {
  dark: {
    background: '#0A0B0D', surface: '#14161A', elevated: '#1C1F24', hairline: '#2A2E35', text: '#F5F7FA',
    muted: '#8A93A0', faint: '#5B6470', accent: '#C6FF3D', onAccent: '#0A0B0D', gain: '#3DDC97', loss: '#FF5C6C',
    warn: '#FFB547', scrim: 'rgba(0,0,0,0.6)',
  },
  light: {
    background: '#F6F7F9', surface: '#FFFFFF', elevated: '#F0F2F5', hairline: '#E3E6EB', text: '#0D1014',
    muted: '#5B6470', faint: '#8A93A0', accent: '#4C7A00', onAccent: '#FFFFFF', gain: '#0E9F62', loss: '#D93848',
    warn: '#B26A00', scrim: 'rgba(0,0,0,0.4)',
  },
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, xxxl: 32 } as const
export const radius = { s: 8, m: 12, l: 16, xl: 24, pill: 999 } as const

// Fonts are embedded at build time (expo-font plugin). On Android the family is the file name, so
// weights are separate families: never combine these with fontWeight.
export const type = {
  display: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 40, lineHeight: 44 },
  h1: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 28, lineHeight: 34 },
  h2: { fontFamily: 'SpaceGrotesk_500Medium', fontSize: 20, lineHeight: 26 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 17, lineHeight: 22 },
  body: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: 'Inter_500Medium', fontSize: 12, lineHeight: 16 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>

export type TypeVariant = keyof typeof type

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] }

/** Adds an alpha channel (0–1) to a #RRGGBB colour. */
export function withAlpha(hex: string, alpha: number) {
  const value = Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, '0')
  return hex.length === 7 ? hex + value : hex
}

export function useTheme() {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark'
  return { colors: palette[scheme], space, radius, type, scheme } as const
}
