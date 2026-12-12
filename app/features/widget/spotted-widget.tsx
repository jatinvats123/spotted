import { Box, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget } from 'expo-widgets'
import { marketStatus } from '@/features/market/market-hours'

/** Plain, serializable rows: the widget runs in its own runtime and only sees its props. */
export type SpottedWidgetProps = {
  rows: { symbol: string; price: string; change: string; up: boolean | null }[]
  updated: string
  market: 'NYSE open' | 'NYSE closed'
  portfolio: { value: string; pnl: string; gain: boolean | null } | null
}

const SpottedWidgetLayout = (props: SpottedWidgetProps) => {
  'widget'
  return (
    <Box modifiers={[fillMaxSize(), background('#0A0B0D'), cornerRadius(20), paddingAll(16)]} contentAlignment="bottomStart">
      <Box modifiers={[fillMaxSize()]} contentAlignment="topStart">
        <Column modifiers={[fillMaxWidth()]}>
          <Box modifiers={[fillMaxWidth()]} contentAlignment="topStart">
            <Box modifiers={[fillMaxWidth()]} contentAlignment="topEnd">
              <Text color="#8A93A0" style={{ fontSize: 10 }}>{props.market}</Text>
            </Box>
            <Row verticalAlignment="center">
              <Text color="#C6FF3D" style={{ fontSize: 9 }}>● </Text>
              <Text color="#F5F7FA" style={{ fontSize: 12, fontWeight: '700' }}>Spotted</Text>
            </Row>
          </Box>
          <Spacer modifiers={[height(4)]} />
      {props.portfolio ? (
        <Column>
          <Text color="#8A93A0" style={{ fontSize: 10 }}>Tokenized stocks</Text>
          <Row modifiers={[fillMaxWidth()]} verticalAlignment="center">
            <Text color="#F5F7FA" style={{ fontSize: 20, fontWeight: '700' }}>{props.portfolio.value}</Text>
            <Spacer modifiers={[width(8)]} />
            <Text color={props.portfolio.gain === null ? '#8A93A0' : props.portfolio.gain ? '#3DDC97' : '#FF5C6C'}
              style={{ fontSize: 12, fontWeight: '700' }}>{props.portfolio.pnl}</Text>
          </Row>
        </Column>
      ) : null}
      {props.rows.length === 0 && !props.portfolio ? (
        <Text color="#F5F7FA" style={{ fontSize: 13 }}>Spot something to track it here.</Text>
      ) : null}
      {props.rows.map((row) => (
        <Row key={row.symbol} modifiers={[fillMaxWidth()]} verticalAlignment="center">
          <Text color="#F5F7FA" style={{ fontSize: 12, fontWeight: '700' }}>{row.symbol}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color="#F5F7FA" style={{ fontSize: 12 }}>{row.price + '  '}</Text>
          <Text color={row.up === null ? '#8A93A0' : row.up ? '#3DDC97' : '#FF5C6C'}
            style={{ fontSize: 12, fontWeight: '700' }}>{row.change}</Text>
        </Row>
      ))}
        </Column>
      </Box>
      <Text color="#8A93A0" style={{ fontSize: 10 }}>{props.updated}</Text>
    </Box>
  )
}

export const SpottedWidget = createWidget<SpottedWidgetProps>('SpottedWidget', SpottedWidgetLayout, {
  rows: [], portfolio: null, market: marketStatus(Date.now()).open ? 'NYSE open' : 'NYSE closed',
  updated: 'Open Spotted · Data by CoinGecko API',
})
