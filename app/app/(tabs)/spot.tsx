import { useRouter } from 'expo-router'
import { Body, Button, Card, Page, Title } from '@/components/spotted-ui'

export default function SpotScreen() {
  const router = useRouter()
  return (
    <Page>
      <Title>Spotted</Title>
      <Body muted>Find the tokenized stocks behind companies you know.</Body>
      <Card>
        <Body strong>Spot a company</Body>
        <Button disabled title="Camera · coming in Phase 2" onPress={() => undefined} />
        <Button title="Search instead" onPress={() => router.push('/search')} />
      </Card>
    </Page>
  )
}
