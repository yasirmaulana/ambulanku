import { attachOrderPaymentProof } from "../../../utils/repositories"
import { getAuthenticatedAppUser } from "../../../utils/supabase"
import { saveUploadedFile } from "../../../utils/upload"

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const orderId = getRouterParam(event, "orderId")

  if (!orderId) {
    throw createError({ statusCode: 400, statusMessage: "Order ID tidak ditemukan." })
  }

  const formData = await readMultipartFormData(event)

  if (!formData?.length) {
    throw createError({
      statusCode: 400,
      statusMessage: "File bukti transfer tidak ditemukan."
    })
  }

  const filePart = formData.find((item) => item.name === "file")

  if (!filePart?.data || !filePart.filename || !filePart.type) {
    throw createError({ statusCode: 400, statusMessage: "File bukti transfer tidak valid." })
  }

  const { publicUrl, path } = await saveUploadedFile({
    data: filePart.data,
    filename: filePart.filename,
    mimeType: filePart.type,
    subfolder: `payment-proofs/${auth.user.id}`
  })

  await attachOrderPaymentProof(auth.user.id, orderId, { paymentProofUrl: publicUrl })

  return { publicUrl, path }
})
