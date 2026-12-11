import { marketRequest, type StockHit } from './market-api'

type StockMatch = StockHit & { type: 'stock' }
type CoinMatch = { type: 'coin'; id: string; name: string; symbol: string; solanaMint: string | null }

export interface VisionResult {
  identification: {
    kind: 'stock' | 'commodity' | 'crypto' | 'unknown'
    brand: string | null
    company: string | null
    ticker: string | null
    commodity: 'gold' | 'silver' | null
    cryptoSymbol: string | null
    confidence: 'high' | 'medium' | 'low'
    reason: string
  }
  match: StockMatch | CoinMatch | null
  alternatives: StockMatch[]
  items?: VisionDetection[]
}

export type VisionDetection = Omit<VisionResult, 'items'> & { box: { x: number; y: number; w: number; h: number } | null }

export function identifyImage(image: string, signal: AbortSignal) {
  return marketRequest<VisionResult>('/v1/vision/identify', signal, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image, mediaType: 'image/jpeg', multi: true }),
  })
}
