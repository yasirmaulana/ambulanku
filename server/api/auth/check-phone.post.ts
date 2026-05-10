import { isPhoneAvailable } from "../../utils/repositories"

export default defineEventHandler(async (event) => {
  const body = await readBody<{ phone?: string }>(event)
  const phone = body.phone?.trim() ?? ""

  if (!phone) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nomor HP wajib diisi."
    })
  }

  return isPhoneAvailable(phone)
})
