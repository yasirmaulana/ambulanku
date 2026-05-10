import { attachOrderPaymentProof } from "../../../utils/repositories"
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
  const bucketName = "payment-proofs"
  const { data: buckets, error: listError } = await supabase.storage.listBuckets()

  if (listError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengecek bucket bukti transfer: ${listError.message}`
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
      statusMessage: `Gagal membuat bucket bukti transfer: ${createErrorResult.message}`
    })
  }

  return bucketName
}

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const orderId = getRouterParam(event, "orderId")
  const formData = await readMultipartFormData(event)

  if (!orderId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Order ID tidak ditemukan."
    })
  }

  if (!formData?.length) {
    throw createError({
      statusCode: 400,
      statusMessage: "File bukti transfer tidak ditemukan."
    })
  }

  const filePart = formData.find((item) => item.name === "file")

  if (!filePart?.data || !filePart.filename || !filePart.type) {
    throw createError({
      statusCode: 400,
      statusMessage: "File bukti transfer tidak valid."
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
  const path = `${auth.user.id}/${orderId}-${Date.now()}.${extension}`

  const { error: uploadError } = await supabase.storage
    .from(bucketName)
    .upload(path, filePart.data, {
      contentType: filePart.type,
      upsert: true
    })

  if (uploadError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal upload bukti transfer: ${uploadError.message}`
    })
  }

  const {
    data: { publicUrl }
  } = supabase.storage.from(bucketName).getPublicUrl(path)

  await attachOrderPaymentProof(auth.user.id, orderId, {
    paymentProofUrl: publicUrl
  })

  return {
    publicUrl,
    path
  }
})
