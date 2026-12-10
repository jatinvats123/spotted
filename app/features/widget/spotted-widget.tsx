import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, paddingAll } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget } from 'expo-widgets'

/** Plain, serializable rows: the widget runs in its own runtime and only sees its props. */
export type SpottedWidgetProps = {
  rows: { symbol: string; price: string; change: string; up: boolean | null }[]
  updated: string
}

const SpottedWidgetLayout = (props: SpottedWidgetProps) => {
  'widget'
  return (
    <Column modifiers={[fillMaxSize(), background('#0A0B0D'), cornerRadius(20), paddingAll(14)]}>
      <Text color={'#C6FF3D'} style={{ fontSize: 13, fontWeight: '700' }}>SPOTTED</Text>
      {props.rows.length === 0 ? (
        <Text color={'#F5F7FA'} style={{ fontSize: 14 }}>Spot something to track it here.</Text>
      ) : (
        props.rows.map((row) => (
          <Row key={row.symbol} modifiers={[fillMaxWidth(), paddingAll(2)]}>
            <Text color={'#F5F7FA'} style={{ fontSize: 15, fontWeight: '700' }}>{row.symbol}</Text>
            <Spacer modifiers={[fillMaxWidth(0.1)]} />
            <Text color={'#F5F7FA'} style={{ fontSize: 15 }}>{row.price}</Text>
            <Spacer modifiers={[fillMaxWidth(0.1)]} />
            <Text color={row.up === null ? '#8A93A0' : row.up ? '#3DDC97' : '#FF5C6C'} style={{ fontSize: 15, fontWeight: '700' }}>{row.change}</Text>
          </Row>
        ))
      )}
      <Text color={'#8A93A0'} style={{ fontSize: 11 }}>{props.updated}</Text>
      <Text color={'#8A93A0'} style={{ fontSize: 10 }}>Data by CoinGecko API</Text>
    </Column>
  )
}

export const SpottedWidget = createWidget<SpottedWidgetProps>('SpottedWidget', SpottedWidgetLayout, { rows: [], updated: 'Open Spotted to load prices' })
