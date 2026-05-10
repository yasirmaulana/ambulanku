import {
  createSupabaseServerClient,
  getAuthenticatedAppUser
} from "../../../utils/supabase"

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
])

async function ensureBucket() {
  const supabase = createSupabaseServerClient()
  const bucketName = "partner-documents"
  const { data: buckets, error: listError } = await supabase.storage.listBuckets()

  if (listError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengecek bucket storage: ${listError.message}`
    })
  }

  if (buckets?.some((bucket) => bucket.name === bucketName)) {
    return bucketName
  }

  const { error: createErrorResult } = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024
  })

  if (createErrorResult) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membuat bucket storage: ${createErrorResult.message}`
    })
  }

  return bucketName
}

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const formData = await readMultipartFormData(event)

  if (!formData?.length) {
    throw createError({
      statusCode: 400,
      statusMessage: "File upload tidak ditemukan."
    })
  }

  const filePart = formData.find((item) => item.name === "file")
  const ownerUserId = formData.find((item) => item.name === "ownerUserId")?.data
    ?.toString()
    .trim()
  const kind = formData.find((item) => item.name === "kind")?.data?.toString().trim()

  if (!filePart?.data || !filePart.filename || !filePart.type) {
    throw createError({
      statusCode: 400,
      statusMessage: "File tidak valid."
    })
  }

  if (!ownerUserId || !kind) {
    throw createError({
      statusCode: 400,
      statusMessage: "Metadata upload belum lengkap."
    })
  }

  if (ownerUserId !== auth.user.id) {
    throw createError({
      statusCode: 403,
      statusMessage: "Upload dokumen tidak diizinkan untuk user ini."
    })
  }

  if (!allowedMimeTypes.has(filePart.type)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Format file belum didukung. Gunakan JPG, PNG, WEBP, atau PDF."
    })
  }

  const bucketName = await ensureBucket()
  const supabase = createSupabaseServerClient()
  const extension = filePart.filename.includes(".")
    ? filePart.filename.split(".").pop()
    : "bin"
  const path = `${ownerUserId}/${kind}-${Date.now()}.${extension}`

  const { error: uploadError } = await supabase.storage
    .from(bucketName)
    .upload(path, filePart.data, {
      contentType: filePart.type,
      upsert: true
    })

  if (uploadError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal upload dokumen: ${uploadError.message}`
    })
  }

  const {
    data: { publicUrl }
  } = supabase.storage.from(bucketName).getPublicUrl(path)

  return {
    publicUrl,
    path
  }
})
