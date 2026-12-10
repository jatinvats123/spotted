import { createContext, type PropsWithChildren, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/constants/spotted-theme'
import { Notice, type NoticeTone } from './notice'

type ToastValue = { show: (message: string, tone?: NoticeTone) => void }
const ToastContext = createContext<ToastValue>({ show: () => undefined })

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: PropsWithChildren) {
  const { colors, radius, space } = useTheme()
  const insets = useSafeAreaInsets()
  const [toast, setToast] = useState<{ id: number; message: string; tone: NoticeTone } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const show = useCallback((message: string, tone: NoticeTone = 'success') => {
    clearTimeout(timer.current)
    setToast({ id: Date.now(), message, tone })
    timer.current = setTimeout(() => setToast(null), 2200)
  }, [])
  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="none" style={{ position: 'absolute', left: space.l, right: space.l, bottom: insets.bottom + 88 }}>
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={FadeInDown.duration(180)}
            exiting={FadeOutDown.duration(180)}
            accessibilityLiveRegion="polite"
            style={{ borderRadius: radius.m, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, overflow: 'hidden' }}
          >
            <Notice tone={toast.tone}>{toast.message}</Notice>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  )
}
