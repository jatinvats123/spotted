import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import {
  createSolanaDevnet,
  createSolanaMainnet,
  SolanaCluster,
} from '@wallet-ui/react-native-kit'

export class AppConfig {
  static identity: DappIdentity = {
    name: 'Spotted',
    uri: process.env.EXPO_PUBLIC_APP_URI ?? 'https://spotted-api.spotted-worker.workers.dev',
    icon: process.env.EXPO_PUBLIC_APP_ICON ?? '/icon.png',
  }
  static networks: SolanaCluster[] = [
    createSolanaDevnet({ url: process.env.EXPO_PUBLIC_SOLANA_DEVNET_RPC_URL ?? 'https://api.devnet.solana.com' }),
    createSolanaMainnet({ url: process.env.EXPO_PUBLIC_SOLANA_MAINNET_RPC_URL ?? 'https://api.mainnet-beta.solana.com' }),
  ]
}
