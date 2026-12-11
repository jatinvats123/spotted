import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { loadSpots, makeSpotId, MAX_SPOTS, saveSpots } from './storage'
import type { NewSpot, SpotRecord, SpotStatus } from './types'

export type CollectionContextValue = {
  items: SpotRecord[]
  ready: boolean
  add: (spot: NewSpot) => SpotRecord
  remove: (id: string) => void
  setStatus: (id: string, status: SpotStatus) => void
  setAlert: (id: string, thresholdPct: number | null) => void
  reload: () => Promise<void>
}

const CollectionContext = createContext<CollectionContextValue | null>(null)

export function useCollection(): CollectionContextValue {
  const value = useContext(CollectionContext)
  if (!value) throw new Error('useCollection must be used inside CollectionProvider')
  return value
}

export function CollectionProvider({ children }: PropsWithChildren) {
  const [items, setItems] = useState<SpotRecord[]>([])
  const [ready, setReady] = useState(false)
  // Writes are chained so a fast add() right after load can't be lost or reordered.
  const writes = useRef(Promise.resolve())

  const reload = useCallback(async () => {
    setItems(await loadSpots())
    setReady(true)
  }, [])

  useEffect(() => {
    let alive = true
    loadSpots().then(
      (spots) => { if (alive) { setItems(spots); setReady(true) } },
      () => { if (alive) setReady(true) },
    )
    return () => { alive = false }
  }, [])

  const update = useCallback((change: (current: SpotRecord[]) => SpotRecord[]) => {
    setItems((current) => {
      const next = change(current).slice(0, MAX_SPOTS)
      writes.current = writes.current.then(() => saveSpots(next)).catch(() => undefined)
      return next
    })
  }, [])

  const value = useMemo<CollectionContextValue>(() => ({
    items,
    ready,
    reload,
    add(spot) {
      const ts = spot.ts ?? Date.now()
      const record: SpotRecord = { ...spot, ts, id: makeSpotId(ts) }
      update((current) => [record, ...current])
      return record
    },
    remove(id) {
      update((current) => current.filter((spot) => spot.id !== id))
    },
    setStatus(id, status) {
      update((current) => current.map((spot) => spot.id === id ? { ...spot, status } : spot))
    },
    setAlert(id, thresholdPct) {
      update((current) => current.map((spot) => spot.id !== id ? spot : {
        ...spot,
        alert: thresholdPct === null ? undefined : { thresholdPct },
      }))
    },
  }), [items, ready, reload, update])

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>
}
