import type { NewSpot, SpotRecord } from './types'

export const SCAN_DEDUPE_MS = 10 * 60_000

/** False when the newest collection item is a spot of the same stock from the last 10 minutes. */
export function shouldAddScan(items: readonly SpotRecord[], rwaId: string, now: number): boolean {
  const newest = items[0]
  if (!newest) return true
  return !(newest.rwaId === rwaId && now - newest.ts < SCAN_DEDUPE_MS)
}

/** Adds a scan unless it repeats the newest item from the last 10 minutes. */
export function addScanIfNew(
  collection: { items: readonly SpotRecord[]; add: (spot: NewSpot) => SpotRecord },
  spot: NewSpot & { rwaId: string },
): void {
  if (shouldAddScan(collection.items, spot.rwaId, Date.now())) collection.add(spot)
}

export function addRecognizedScans(
  collection: { items: readonly SpotRecord[]; add: (spot: NewSpot) => SpotRecord },
  spots: (NewSpot & { rwaId: string })[],
  now = Date.now(),
) {
  const recent = new Set(collection.items.filter(({ ts }) => now - ts < SCAN_DEDUPE_MS).map(({ rwaId }) => rwaId))
  // Add lower-confidence matches first so the top match remains the latest spot.
  const unique = spots.filter((spot) => {
    if (recent.has(spot.rwaId)) return false
    recent.add(spot.rwaId)
    return true
  })
  for (const spot of unique.reverse()) collection.add({ ...spot, ts: now })
}
