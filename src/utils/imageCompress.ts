export interface CompressedImageResult {
  dataUrl: string
  base64: string
  mimeType: 'image/jpeg'
  width: number
  height: number
}

const DEFAULT_MAX_EDGE = 1024
const DEFAULT_QUALITY = 0.8

/**
 * 将用户拍摄或上传的图片通过 Canvas 等比缩放到最长边不超过 1024px，
 * 转为 JPEG（质量 0.8），返回预览 dataUrl 与纯 base64 数据。
 */
export async function compressImageToJpeg(
  file: File,
  maxEdge: number = DEFAULT_MAX_EDGE,
  quality: number = DEFAULT_QUALITY,
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择有效的图片文件（JPG、PNG、WebP 等）')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('图片加载失败，请更换一张图片重试'))
      image.src = objectUrl
    })

    const srcWidth = img.naturalWidth || img.width
    const srcHeight = img.naturalHeight || img.height
    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error('无法读取图片尺寸')
    }

    const longest = Math.max(srcWidth, srcHeight)
    const scale = longest > maxEdge ? maxEdge / longest : 1
    const targetWidth = Math.max(1, Math.round(srcWidth * scale))
    const targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('浏览器不支持图片压缩画布')
    }

    // 填充白色底色，避免 PNG 透明背景转 JPEG 后变黑
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, targetWidth, targetHeight)
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    const commaIdx = dataUrl.indexOf(',')
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
      width: targetWidth,
      height: targetHeight,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
