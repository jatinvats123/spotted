import { expect, it } from 'vitest'
import { walletErrorMessage } from './wallet-errors'

it.each([
  ['authorization-declined', 'You declined in your wallet.'],
  ['request-declined', 'You declined in your wallet.'],
  ['cancelled', null],
  ['no-wallet-found', null],
  ['session-closed', "Couldn't reach your wallet. Open it and try again."],
  ['association-failed', "Couldn't reach your wallet. Open it and try again."],
  ['no-activity', "Couldn't reach your wallet. Open it and try again."],
  ['wallet-error', 'Something went wrong with the wallet. Try again.'],
])('maps wallet error %s', (code, message) => {
  expect(walletErrorMessage(code)).toBe(message)
})
