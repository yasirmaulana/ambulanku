import { writeFile, mkdir } from "node:fs/promises"
import { join, extname } from "node:path"

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), "public", "uploads")

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
])

export async function saveUploadedFile(input: {
  data: Buffer
  filename: string
  mimeType: string
  subfolder: string
}): Promise<{ publicUrl: string; path: string }> {
  if (!ALLOWED_MIME_TYPES.has(input.mimeType)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Format file tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF."
    })
  }

  const ext = extname(input.filename) || mimeToExt(input.mimeType)
  const dir = join(UPLOAD_DIR, input.subfolder)
  await mkdir(dir, { recursive: true })

  const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`
  const fullPath = join(dir, filename)
  await writeFile(fullPath, input.data)

  const publicUrl = `/uploads/${input.subfolder}/${filename}`

  return { publicUrl, path: fullPath }
}

function mimeToExt(mime: string) {
  if (mime === "image/jpeg") return ".jpg"
  if (mime === "image/png") return ".png"
  if (mime === "image/webp") return ".webp"
  if (mime === "application/pdf") return ".pdf"
  return ".bin"
}
