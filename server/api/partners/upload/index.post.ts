import { getAuthenticatedAppUser } from "../../../utils/supabase"
import { saveUploadedFile } from "../../../utils/upload"

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const formData = await readMultipartFormData(event)

  if (!formData?.length) {
    throw createError({ statusCode: 400, statusMessage: "File upload tidak ditemukan." })
  }

  const filePart = formData.find((item) => item.name === "file")
  const ownerUserId = formData
    .find((item) => item.name === "ownerUserId")
    ?.data?.toString()
    .trim()
  const kind = formData.find((item) => item.name === "kind")?.data?.toString().trim()

  if (!filePart?.data || !filePart.filename || !filePart.type) {
    throw createError({ statusCode: 400, statusMessage: "File tidak valid." })
  }

  if (!ownerUserId || !kind) {
    throw createError({ statusCode: 400, statusMessage: "Metadata upload belum lengkap." })
  }

  if (ownerUserId !== auth.user.id) {
    throw createError({
      statusCode: 403,
      statusMessage: "Upload dokumen tidak diizinkan untuk user ini."
    })
  }

  return saveUploadedFile({
    data: filePart.data,
    filename: filePart.filename,
    mimeType: filePart.type,
    subfolder: `partner-documents/${ownerUserId}/${kind}`
  })
})
