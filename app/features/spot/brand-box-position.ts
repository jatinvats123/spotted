import type { VisionDetection } from '@/services/vision-api'

export function brandBoxPosition(box: NonNullable<VisionDetection['box']>, width: number, height: number, imageWidth: number, imageHeight: number) {
  const scale = Math.min(width / imageWidth, height / imageHeight)
  const fittedWidth = imageWidth * scale
  const fittedHeight = imageHeight * scale
  return {
    left: (width - fittedWidth) / 2 + box.x * fittedWidth,
    top: (height - fittedHeight) / 2 + box.y * fittedHeight,
    width: box.w * fittedWidth,
    height: box.h * fittedHeight,
  }
}
