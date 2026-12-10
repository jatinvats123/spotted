import { useRouter } from 'expo-router'
import { Body, Button, Card, Page, Title } from '@/components/spotted-ui'

export default function CollectionScreen() {
  const router = useRouter()
  return (
    <Page>
      <Title>Collection</Title>
      <Card>
        <Body strong>No spots yet</Body>
        <Button secondary title="Explore companies" onPress={() => router.push('/search')} />
      </Card>
    </Page>
  )
}
