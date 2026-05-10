import {
  findOrCreateAppUserByPhone,
  getAppSessionProfile,
  verifyOtpRequest
} from "../../utils/repositories"
import {
  createAppSessionToken,
  normalizePhoneNumber,
  setAppSessionCookie
} from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  const body = await readBody<{
    phone?: string
    otp?: string
    fullName?: string
  }>(event)

  const phone = normalizePhoneNumber(body.phone ?? "")
  const otp = String(body.otp ?? "").trim()

  if (!phone || !otp) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nomor WhatsApp dan OTP wajib diisi."
    })
  }

  await verifyOtpRequest({ phone, otp })
  const user = await findOrCreateAppUserByPhone({
    phone,
    fullName: body.fullName ?? null
  })

  if (!user) {
    throw createError({
      statusCode: 500,
      statusMessage: "User aplikasi gagal dibuat."
    })
  }

  const accessToken = createAppSessionToken(user.id, user.phone)
  setAppSessionCookie(event, accessToken)
  const sessionProfile = await getAppSessionProfile(user.id)

  return {
    accessToken,
    session: {
      isAuthenticated: true,
      email: sessionProfile?.user.email ?? null,
      userId: user.id,
      loading: false
    },
    profile: sessionProfile?.profile ?? {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role
    }
  }
})
