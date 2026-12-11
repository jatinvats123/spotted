import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

export type SpotPhoto = { uri: string; width: number; height: number }
export type PreparedPhoto = { image: string; preview: SpotPhoto }

export async function preparePhoto(photo: SpotPhoto): Promise<PreparedPhoto> {
  const context = ImageManipulator.manipulate(photo.uri)
  if (Math.max(photo.width, photo.height) > 768) {
    context.resize(photo.width >= photo.height ? { width: 768 } : { height: 768 })
  }
  const image = await context.renderAsync()
  const output = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true })
  if (!output.base64) throw new Error('Could not prepare this photo. Try another one.')
  return { image: output.base64, preview: { uri: output.uri, width: output.width, height: output.height } }
}
