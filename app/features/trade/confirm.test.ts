import type { Client } from '@wallet-ui/react-native-kit'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NewSpot } from '@/features/collection/types'
import { trackSubmittedSpot, waitForConfirmation } from './confirm'

const sig = '3yKE3AbmKhuLGv9CfXXgMwnAdscrPLAzEXfJvSXwzTi51wjdZUYbftNN9DHV9hCKpMo5PPQsQVmHtYJjFWvx9FE7'
const clientWith = (send: ReturnType<typeof vi.fn>) => ({ rpc: { getSignatureStatuses: () => ({ send }) } }) as unknown as Client

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('transaction confirmation', () => {
  it('switches to the Worker after two successive transport errors', async () => {
    vi.useFakeTimers()
    const send = vi.fn().mockRejectedValue(new TypeError('Could not resolve host'))
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: 'finalized', err: null }))
    vi.stubGlobal('fetch', fetch)
    const confirmation = waitForConfirmation(clientWith(send), sig, 'devnet')
    await vi.advanceTimersByTimeAsync(1500)
    expect(send).toHaveBeenCalledTimes(2)
    expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3000)
    await expect(confirmation).resolves.toBe('confirmed')
    expect(fetch.mock.calls[0]?.[0]).toContain(`/v1/solana/signature/${sig}?cluster=devnet`)
  })

  it('returns pending when the deadline is reached', async () => {
    vi.useFakeTimers()
    const send = vi.fn().mockResolvedValue({ value: [null] })
    const confirmation = waitForConfirmation(clientWith(send), sig, 'devnet', 4000)
    await vi.advanceTimersByTimeAsync(4000)
    await expect(confirmation).resolves.toBe('pending')
  })

  it('saves the paper spot and opens the receipt before confirmation can finish', async () => {
    const spot: NewSpot = {
      kind: 'paper', symbol: 'TSLAx', name: 'Tesla', priceUsd: 150,
      mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', signature: sig, cluster: 'solana:devnet',
    }
    const add = vi.fn((value: NewSpot) => ({ ...value, id: 'submit', ts: 0 }))
    const setStatus = vi.fn()
    const openReceipt = vi.fn()
    const confirm = vi.fn(async () => {
      expect(add).toHaveBeenCalledWith({ ...spot, status: 'pending' })
      expect(openReceipt).toHaveBeenCalledOnce()
      expect(setStatus).not.toHaveBeenCalled()
      return 'confirmed' as const
    })

    await expect(trackSubmittedSpot({ add, setStatus }, spot, openReceipt, confirm)).resolves.toBe('confirmed')
    expect(setStatus).toHaveBeenCalledWith('submit', 'confirmed')

    const send = vi.fn().mockResolvedValue({ value: [{ confirmationStatus: 'confirmed', err: 'InstructionError' }] })
    await expect(trackSubmittedSpot({ add, setStatus }, spot, openReceipt,
      () => waitForConfirmation(clientWith(send), sig, 'devnet'))).resolves.toBe('failed')
    expect(setStatus).toHaveBeenLastCalledWith('submit', 'failed')
  })
})
