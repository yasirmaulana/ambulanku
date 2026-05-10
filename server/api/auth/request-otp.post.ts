import { createOtpRequest } from "../../utils/repositories"
import { normalizePhoneNumber, sendOtpViaFonnte } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  const body = await readBody<{
    phone?: string
    fullName?: string
  }>(event)

  const phone = normalizePhoneNumber(body.phone ?? "")
  if (!phone) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nomor WhatsApp wajib diisi."
    })
  }

  const otpRequest = await createOtpRequest({
    phone,
    fullName: body.fullName ?? null
  })

  if (!otpRequest) {
    return {
      status: "fallback"
    }
  }

  await sendOtpViaFonnte(phone, otpRequest.otp)

  return {
    status: "sent",
    phone,
    expiresAt: otpRequest.expiresAt
  }
})
