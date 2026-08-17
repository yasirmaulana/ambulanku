import { createHmac, randomInt } from "node:crypto"
import { getDb } from "./db"

const SESSION_COOKIE_NAME = "ambulansku_session"
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14

type SessionPayload = {
  sub: string
  phone: string
  exp: number
}

function toBase64Url(input: string) {
  return Buffer.from(input, "utf8").toString("base64url")
}

function fromBase64Url(input: string) {
  return Buffer.from(input, "base64url").toString("utf8")
}

function getAuthSecret() {
  const config = useRuntimeConfig()
  const secret = config.appAuthSecret

  if (!secret) {
    throw createError({
      statusCode: 500,
      statusMessage:
        "APP_AUTH_SECRET belum diisi. Tambahkan secret auth aplikasi ke env."
    })
  }

  return secret
}

function signPayload(value: string) {
  return createHmac("sha256", getAuthSecret()).update(value).digest("base64url")
}

export function normalizePhoneNumber(input: string) {
  const digits = input.replace(/\D+/g, "")

  if (!digits) {
    return ""
  }

  if (digits.startsWith("62")) {
    return digits
  }

  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`
  }

  return digits
}

export function generateOtpCode() {
  return String(randomInt(100000, 1000000))
}

export function hashOtp(phone: string, otp: string) {
  return signPayload(`${normalizePhoneNumber(phone)}:${otp}`)
}

export function createAppSessionToken(userId: string, phone: string) {
  const payload: SessionPayload = {
    sub: userId,
    phone: normalizePhoneNumber(phone),
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS
  }
  const encodedPayload = toBase64Url(JSON.stringify(payload))
  const signature = signPayload(encodedPayload)

  return `${encodedPayload}.${signature}`
}

export function verifyAppSessionToken(token: string) {
  const [encodedPayload, signature] = token.split(".")

  if (!encodedPayload || !signature) {
    throw createError({
      statusCode: 401,
      statusMessage: "Session aplikasi tidak valid."
    })
  }

  const expectedSignature = signPayload(encodedPayload)
  if (signature !== expectedSignature) {
    throw createError({
      statusCode: 401,
      statusMessage: "Signature session tidak valid."
    })
  }

  const payload = JSON.parse(fromBase64Url(encodedPayload)) as SessionPayload

  if (!payload.sub || !payload.phone || !payload.exp) {
    throw createError({
      statusCode: 401,
      statusMessage: "Payload session tidak lengkap."
    })
  }

  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw createError({
      statusCode: 401,
      statusMessage: "Session sudah kedaluwarsa."
    })
  }

  return payload
}

export function setAppSessionCookie(
  event: Parameters<typeof setCookie>[0],
  token: string
) {
  setCookie(event, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS
  })
}

export function clearAppSessionCookie(event: Parameters<typeof deleteCookie>[0]) {
  deleteCookie(event, SESSION_COOKIE_NAME, {
    path: "/"
  })
}

export function getAdminPaymentAccount() {
  const config = useRuntimeConfig()

  return {
    bankName:
      typeof config.adminBankName === "string" && config.adminBankName.trim()
        ? config.adminBankName.trim()
        : null,
    bankAccountNumber:
      typeof config.adminBankAccountNumber === "string" &&
      config.adminBankAccountNumber.trim()
        ? config.adminBankAccountNumber.trim()
        : null,
    bankAccountHolder:
      typeof config.adminBankAccountHolder === "string" &&
      config.adminBankAccountHolder.trim()
        ? config.adminBankAccountHolder.trim()
        : null
  }
}

export function getFonnteToken() {
  const config = useRuntimeConfig()
  return config.fonnteToken as string | undefined
}

export function getBearerToken(event: Parameters<typeof getHeader>[0]) {
  const authorization = getHeader(event, "authorization")

  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length)
  }

  const cookieToken = getCookie(event, SESSION_COOKIE_NAME)
  if (cookieToken) {
    return cookieToken
  }

  throw createError({
    statusCode: 401,
    statusMessage: "Session tidak ditemukan."
  })
}

export async function getAuthenticatedAppUser(event: Parameters<typeof getHeader>[0]) {
  const token = getBearerToken(event)
  const payload = verifyAppSessionToken(token)
  const db = getDb()

  const [user, profile] = await Promise.all([
    db.ablUser.findUnique({ where: { id: payload.sub } }),
    db.ablProfile.findUnique({ where: { id: payload.sub } })
  ])

  if (!user || !user.isActive) {
    throw createError({
      statusCode: 401,
      statusMessage: "Akun tidak ditemukan atau belum aktif."
    })
  }

  const effectiveRole = resolveEffectiveRole(user.role, profile?.role ?? null)

  return {
    token,
    user: {
      id: user.id,
      phone: user.phone,
      email: null as string | null,
      fullName: user.fullName,
      role: effectiveRole
    },
    profile: profile
      ? {
          id: profile.id,
          full_name: profile.fullName,
          phone: profile.phone ?? null,
          role: effectiveRole
        }
      : null
  }
}

export async function requireAppRole(
  event: Parameters<typeof getHeader>[0],
  allowedRoles: string[]
) {
  const auth = await getAuthenticatedAppUser(event)
  const role = String(auth.profile?.role ?? auth.user.role)

  if (!allowedRoles.includes(role)) {
    throw createError({
      statusCode: 403,
      statusMessage: "Anda tidak memiliki akses ke area ini."
    })
  }

  return auth
}

function resolveEffectiveRole(userRole: string, profileRole: string | null) {
  if (!profileRole) {
    return userRole ?? "patient"
  }

  if (profileRole === "patient" && userRole && userRole !== "patient") {
    return userRole
  }

  return profileRole
}

export async function sendWhatsAppViaFonnte(phone: string, message: string) {
  const fonnteToken = getFonnteToken()

  if (!fonnteToken) {
    throw createError({
      statusCode: 500,
      statusMessage: "FONNTE_TOKEN belum diisi."
    })
  }

  const response = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: {
      Authorization: fonnteToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      target: normalizePhoneNumber(phone),
      message,
      countryCode: "62",
      typing: false,
      preview: false
    })
  })

  const result = (await response.json().catch(() => null)) as
    | { status?: boolean; reason?: string; detail?: string }
    | null

  if (!response.ok || !result?.status) {
    throw createError({
      statusCode: 502,
      statusMessage:
        result?.reason ??
        result?.detail ??
        "Gagal mengirim OTP WhatsApp melalui Fonnte."
    })
  }

  return result
}

export async function sendOtpViaFonnte(phone: string, otp: string) {
  return sendWhatsAppViaFonnte(
    phone,
    `Kode OTP AmbulansKu Anda: ${otp}\nBerlaku 5 menit.\nJangan berikan kode ini ke siapa pun.`
  )
}
