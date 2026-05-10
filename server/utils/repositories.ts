import type {
  AdminPaymentAccount,
  AmbulanceCard,
  AmbulanceUnitRecord,
  AmbulanceUnitInput,
  CreateOrderPayload,
  CreateOrderResult,
  OrderSummary,
  OrderStatus,
  PaymentStatus,
  PartnerDashboard,
  PartnerOrderItem,
  PartnerMeResponse,
  PartnerOnboardingPayload,
  PartnerPriceInput,
  PartnerProfile,
  PartnerReviewItem,
  ServiceType
} from "~~/app/types/domain"
import {
  createFallbackOrder,
  fallbackAmbulances,
  fallbackPartnerDashboard
} from "./fallback-data"
import {
  createSupabaseServerClient,
  generateOtpCode,
  getAdminPaymentAccount,
  hashOtp,
  hasSupabaseServerConfig,
  normalizePhoneNumber,
  sendWhatsAppViaFonnte
} from "./supabase"

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function pickRole(record: Record<string, unknown> | null | undefined) {
  if (!record) {
    return null
  }

  const appRole = record.app_role
  if (typeof appRole === "string" && appRole.trim()) {
    return appRole
  }

  const role = record.role
  if (typeof role === "string" && role.trim()) {
    return role
  }

  return null
}

function resolveEffectiveRole(input: {
  user: Record<string, unknown> | null | undefined
  profile: Record<string, unknown> | null | undefined
}) {
  const profileRole = pickRole(input.profile)
  const userRole = pickRole(input.user)

  if (!profileRole) {
    return userRole ?? "patient"
  }

  if (profileRole === "patient" && userRole && userRole !== "patient") {
    return userRole
  }

  return profileRole
}

function mapPriceRule(item: Record<string, unknown>): PartnerPriceInput {
  return {
    serviceType: item.service_type as ServiceType,
    minAmount: Number(item.min_amount ?? 0),
    maxAmount: Number(item.max_amount ?? 0)
  }
}

function mapUnit(item: Record<string, unknown>): AmbulanceUnitInput {
  return {
    unitCode: String(item.unit_code ?? ""),
    serviceType: item.service_type as ServiceType,
    supportLevel: String(item.support_level ?? ""),
    badgeLabel: String(item.badge_label ?? ""),
    plateNumber: String(item.plate_number ?? ""),
    baseArea: String(item.base_area ?? ""),
    cardColor: (item.card_color as "mint" | "sand") ?? "mint"
  }
}

function mapUnitRecord(item: Record<string, unknown>): AmbulanceUnitRecord {
  return {
    id: String(item.id ?? ""),
    unitCode: String(item.unit_code ?? ""),
    serviceType: item.service_type as ServiceType,
    supportLevel: String(item.support_level ?? ""),
    badgeLabel: String(item.badge_label ?? ""),
    plateNumber: String(item.plate_number ?? ""),
    baseArea: String(item.base_area ?? ""),
    cardColor: (item.card_color as "mint" | "sand") ?? "mint",
    isActive: Boolean(item.is_active),
    isAvailable: Boolean(item.is_available)
  }
}

function formatCurrencyRange(min: number | null, max: number | null) {
  const formatter = new Intl.NumberFormat("id-ID")
  const preferredAmount = max ?? min

  if (!preferredAmount) {
    return "Hubungi operator"
  }

  return `Estimasi maks. Rp ${formatter.format(preferredAmount)}`
}

function formatMeta(dateValue: string | null, serviceType: string | null) {
  if (!dateValue) {
    return `Baru masuk · ${serviceType ?? "Order"}`
  }

  const date = new Date(dateValue)
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date)

  return `${dateLabel} · ${serviceType ?? "Order"}`
}

function formatServiceLabel(serviceType: ServiceType) {
  if (serviceType === "darurat") {
    return "Darurat"
  }

  if (serviceType === "terjadwal") {
    return "Terjadwal"
  }

  return "Jenazah"
}

function normalizeOrderStatus(status: unknown): OrderStatus {
  if (status === "arrived") {
    return "arrived_destination"
  }

  return (status as OrderStatus) ?? "pending_confirmation"
}

async function getPartnerOwnerNotificationPhone(partnerId: string) {
  const supabase = createSupabaseServerClient()
  const { data: partner, error: partnerError } = await supabase
    .from("partners")
    .select("owner_user_id")
    .eq("id", partnerId)
    .maybeSingle()

  if (partnerError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil pemilik mitra: ${partnerError.message}`
    })
  }

  const ownerUserId = typeof partner?.owner_user_id === "string" ? partner.owner_user_id : null
  if (!ownerUserId) {
    return null
  }

  const [{ data: profile, error: profileError }, { data: user, error: userError }] =
    await Promise.all([
      supabase.from("profiles").select("phone").eq("id", ownerUserId).maybeSingle(),
      supabase.from("app_users").select("phone").eq("id", ownerUserId).maybeSingle()
    ])

  const error = profileError ?? userError
  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil nomor owner mitra: ${error.message}`
    })
  }

  if (typeof profile?.phone === "string" && profile.phone.trim()) {
    return profile.phone.trim()
  }

  if (typeof user?.phone === "string" && user.phone.trim()) {
    return user.phone.trim()
  }

  return null
}

async function sendPartnerOrderNotification(input: {
  partnerId: string
  orderNumber: string
  serviceType: ServiceType
  customerName: string
  customerPhone: string
  pickupAddress: string
  destinationAddress: string
}) {
  const phone = await getPartnerOwnerNotificationPhone(input.partnerId)
  if (!phone) {
    return false
  }

  const message =
    `Order AmbulansKu baru masuk.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Layanan: ${formatServiceLabel(input.serviceType)}\n` +
    `Pemesan: ${input.customerName}\n` +
    `Jemput: ${input.pickupAddress}\n` +
    `Tujuan: ${input.destinationAddress}\n` +
    `Silakan cek dan tindak lanjuti order ini di aplikasi AmbulansKu.`

  await sendWhatsAppViaFonnte(phone, message)
  return true
}

async function sendAssignedOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
  unitCode?: string | null
  supportLevel?: string | null
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) {
    return false
  }

  const unitLabel = [input.unitCode, input.supportLevel].filter(Boolean).join(" · ")
  const adminPaymentAccount = await getAdminPaymentAccountRecord()
  const paymentInstruction = adminPaymentAccount.bankName &&
    adminPaymentAccount.bankAccountNumber &&
    adminPaymentAccount.bankAccountHolder
    ? `Silakan transfer ke rekening admin AmbulansKu:\n${adminPaymentAccount.bankName} ${adminPaymentAccount.bankAccountNumber} a.n. ${adminPaymentAccount.bankAccountHolder}.\n`
    : "Silakan lanjutkan transfer ke rekening admin AmbulansKu sesuai informasi pembayaran di aplikasi.\n"
  const message =
    `Order AmbulansKu Anda siap diproses.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Halo ${input.customerName}, armada tersedia dan sudah disiapkan untuk order Anda.\n` +
    `${unitLabel ? `Unit: ${unitLabel}\n` : ""}` +
    paymentInstruction +
    `Setelah pembayaran dikonfirmasi, mitra akan melanjutkan proses order Anda.`

  await sendWhatsAppViaFonnte(customerPhone, message)
  return true
}

async function sendEnRouteOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) {
    return false
  }

  const message =
    `Armada AmbulansKu sedang berangkat.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Halo ${input.customerName}, mitra telah mengubah status order Anda menjadi Berangkat.\n` +
    `Silakan siapkan pasien dan tetap pantau update berikutnya di aplikasi AmbulansKu.`

  await sendWhatsAppViaFonnte(customerPhone, message)
  return true
}

async function sendPickedUpOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) {
    return false
  }

  const message =
    `Pasien sudah dijemput oleh armada AmbulansKu.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Halo ${input.customerName}, mitra telah mengubah status order Anda menjadi Pasien dijemput.\n` +
    `Perjalanan menuju tujuan sedang berlangsung. Pantau update berikutnya di aplikasi AmbulansKu.`

  await sendWhatsAppViaFonnte(customerPhone, message)
  return true
}

async function sendArrivedDestinationOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) {
    return false
  }

  const message =
    `Armada AmbulansKu telah sampai di tujuan.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Halo ${input.customerName}, mitra telah mengubah status order Anda menjadi Sampai tujuan.\n` +
    `Jika layanan sudah tuntas, mitra akan melanjutkan update ke status selesai di aplikasi AmbulansKu.`

  await sendWhatsAppViaFonnte(customerPhone, message)
  return true
}

async function sendCompletedOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) {
    return false
  }

  const message =
    `Layanan AmbulansKu telah selesai.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Halo ${input.customerName}, mitra telah menandai layanan Anda sebagai Selesai.\n` +
    `Terima kasih telah menggunakan AmbulansKu.`

  await sendWhatsAppViaFonnte(customerPhone, message)
  return true
}

async function sendPaidOrderNotificationToPartner(input: {
  partnerId: string
  orderNumber: string
}) {
  const phone = await getPartnerOwnerNotificationPhone(input.partnerId)
  if (!phone) {
    return false
  }

  const message =
    `Pembayaran order AmbulansKu sudah dikonfirmasi admin.\n` +
    `No. Order: ${input.orderNumber}\n` +
    `Silakan buka aplikasi AmbulansKu dan ubah status order menjadi Berangkat jika armada mulai jalan.`

  await sendWhatsAppViaFonnte(phone, message)
  return true
}

export async function getAdminPaymentAccountRecord(): Promise<AdminPaymentAccount> {
  const fallbackAccount = getAdminPaymentAccount() as AdminPaymentAccount

  if (!hasSupabaseServerConfig()) {
    return fallbackAccount
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("app_settings")
    .select("value_json")
    .eq("key", "admin_payment_account")
    .maybeSingle()

  if (error) {
    return fallbackAccount
  }

  const value =
    data && typeof data.value_json === "object" && data.value_json
      ? (data.value_json as Record<string, unknown>)
      : null

  return {
    bankName:
      typeof value?.bankName === "string" && value.bankName.trim()
        ? value.bankName.trim()
        : fallbackAccount.bankName,
    bankAccountNumber:
      typeof value?.bankAccountNumber === "string" && value.bankAccountNumber.trim()
        ? value.bankAccountNumber.trim()
        : fallbackAccount.bankAccountNumber,
    bankAccountHolder:
      typeof value?.bankAccountHolder === "string" && value.bankAccountHolder.trim()
        ? value.bankAccountHolder.trim()
        : fallbackAccount.bankAccountHolder
  }
}

export async function updateAdminPaymentAccount(input: {
  bankName: string
  bankAccountNumber: string
  bankAccountHolder: string
}) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk menyimpan rekening admin."
    })
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("app_settings")
    .upsert(
      {
        key: "admin_payment_account",
        value_json: {
          bankName: input.bankName.trim(),
          bankAccountNumber: input.bankAccountNumber.trim(),
          bankAccountHolder: input.bankAccountHolder.trim()
        }
      },
      { onConflict: "key" }
    )
    .select("value_json")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan rekening admin: ${error.message}`
    })
  }

  return data
}

async function listEligiblePartnerIds() {
  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("partners")
    .select("id")
    .eq("is_active", true)
    .eq("verification_status", "approved")

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil partner aktif: ${error.message}`
    })
  }

  return (data ?? []).map((item: Record<string, unknown>) => String(item.id))
}

function isDuplicatePhoneError(error: { code?: string; message?: string } | null) {
  if (!error) {
    return false
  }

  return (
    error.code === "23505" &&
    (error.message?.includes("profiles_phone_key") ?? false)
  )
}

export async function listAvailableAmbulances(serviceType?: ServiceType) {
  if (!hasSupabaseServerConfig()) {
    return {
      source: "fallback" as const,
      items: serviceType
        ? fallbackAmbulances.filter((item) => item.serviceType === serviceType)
        : fallbackAmbulances
    }
  }

  const supabase = createSupabaseServerClient()
  const eligiblePartnerIds = await listEligiblePartnerIds()

  if (!eligiblePartnerIds.length) {
    return {
      source: "supabase" as const,
      items: [] as AmbulanceCard[]
    }
  }

  let query = supabase
    .from("ambulance_catalog")
    .select("*")
    .eq("is_available", true)
    .in("partner_id", eligiblePartnerIds)
    .order("distance_km", { ascending: true })

  if (serviceType) {
    query = query.eq("service_type", serviceType)
  }

  const { data, error } = await query

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil katalog ambulans: ${error.message}`
    })
  }

  const items: AmbulanceCard[] = (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.unit_id),
    provider: String(row.partner_name),
    badge: String(row.badge_label ?? "Siap jalan"),
    distance: `${row.distance_km ?? "0"} km`,
    eta: `${row.eta_minutes ?? "0"} menit`,
    support: String(row.support_level ?? "Basic support"),
    price: formatCurrencyRange(
      row.price_min_amount as number | null,
      row.price_max_amount as number | null
    ),
    color: (row.card_color as "mint" | "sand") ?? "mint",
    area: String(row.coverage_area ?? "Jabodetabek"),
    serviceType: String(row.service_type) as ServiceType
  }))

  return {
    source: "supabase" as const,
    items
  }
}

export async function getPartnerDashboard(partnerId?: string) {
  if (!hasSupabaseServerConfig()) {
    return {
      source: "fallback" as const,
      dashboard: fallbackPartnerDashboard
    }
  }

  const supabase = createSupabaseServerClient()
  const resolvedPartnerId = partnerId ?? "partner-yssm"

  const [{ data: partner, error: partnerError }, { data: stats, error: statsError }, { data: recentOrders, error: ordersError }] =
    await Promise.all([
      supabase
        .from("partners")
        .select("id, name, is_active, verification_status")
        .eq("id", resolvedPartnerId)
        .single(),
      supabase
        .from("partner_dashboard_stats")
        .select("label, value")
        .eq("partner_id", resolvedPartnerId),
      supabase
        .from("partner_recent_orders")
        .select("patient_name, meta, status_label")
        .eq("partner_id", resolvedPartnerId)
        .limit(5)
    ])

  const error = partnerError ?? statsError ?? ordersError
  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil dashboard mitra: ${error.message}`
    })
  }

  const dashboard: PartnerDashboard = {
    partnerId: String(partner?.id ?? resolvedPartnerId),
    partnerName: String(partner?.name ?? "Mitra AmbulansKu"),
    isActive: Boolean(partner?.is_active),
    verificationStatus:
      (partner?.verification_status as "pending" | "approved" | "rejected" | undefined) ??
      "pending",
    stats: (stats ?? []).map((item: Record<string, unknown>) => ({
      label: String(item.label),
      value: String(item.value)
    })),
    newOrderAlert: "Order baru masuk dari dispatcher AmbulansKu",
    recentOrders: (recentOrders ?? []).map((item: Record<string, unknown>) => ({
      patient: String(item.patient_name),
      meta: String(item.meta),
      status: String(item.status_label)
    }))
  }

  return {
    source: "supabase" as const,
    dashboard
  }
}

export async function createOrder(
  payload: CreateOrderPayload,
  patientUserId?: string
): Promise<CreateOrderResult> {
  if (!hasSupabaseServerConfig()) {
    return createFallbackOrder(payload)
  }

  const supabase = createSupabaseServerClient()
  const orderNumber = `AMB-${Date.now()}`
  let partnerId: string | null = null
  let estimatedPriceMin: number | null = null
  let estimatedPriceMax: number | null = null

  if (payload.selectedAmbulanceId) {
    const eligiblePartnerIds = await listEligiblePartnerIds()
    const { data: unit, error: unitError } = await supabase
      .from("ambulance_catalog")
      .select("partner_id, price_min_amount, price_max_amount")
      .eq("unit_id", payload.selectedAmbulanceId)
      .in("partner_id", eligiblePartnerIds)
      .single()

    if (unitError) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unit ambulans tidak ditemukan: ${unitError.message}`
      })
    }

    partnerId = String(unit.partner_id)
    estimatedPriceMin = (unit.price_min_amount as number | null) ?? null
    estimatedPriceMax = (unit.price_max_amount as number | null) ?? null
  }

  const orderPayload = {
    order_number: orderNumber,
    patient_user_id: patientUserId ?? null,
    partner_id: partnerId,
    service_type: payload.serviceType,
    status: "pending_confirmation",
    payment_status: "unpaid",
    payment_method: "manual_transfer_admin",
    customer_name: payload.customerName,
    customer_phone: normalizePhoneNumber(payload.customerPhone) || payload.customerPhone,
    pickup_address: payload.pickupAddress,
    destination_address: payload.destinationAddress,
    notes: payload.notes ?? null,
    selected_unit_id: payload.selectedAmbulanceId ?? null,
    estimated_price_min: estimatedPriceMin,
    estimated_price_max: estimatedPriceMax
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert(orderPayload)
    .select("id, status")
    .single()

  if (orderError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membuat order: ${orderError.message}`
    })
  }

  const { error: historyError } = await supabase.from("order_status_history").insert({
    order_id: order.id,
    status: order.status,
    note: "Order dibuat dari aplikasi web"
  })

  if (historyError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Order tersimpan tetapi histori status gagal dibuat: ${historyError.message}`
    })
  }

  if (partnerId) {
    sendPartnerOrderNotification({
      partnerId,
      orderNumber,
      serviceType: payload.serviceType,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      pickupAddress: payload.pickupAddress,
      destinationAddress: payload.destinationAddress
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi order ke mitra", {
        partnerId,
        orderNumber,
        error: notificationError
      })
    })
  }

  return {
    orderId: String(order.id),
    status: normalizeOrderStatus(order.status),
    source: "supabase",
    message: "Order berhasil dibuat dan menunggu konfirmasi operator."
  }
}

export async function upsertPatientProfile(input: {
  id: string
  email?: string | null
  fullName?: string | null
  phone?: string | null
  toleratePhoneConflict?: boolean
}) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const fullName =
    input.fullName?.trim() || input.email?.split("@")[0] || "Pengguna AmbulansKu"
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", input.id)
    .maybeSingle()

  const effectiveRole = resolveEffectiveRole({
    user: null,
    profile: existingProfile as Record<string, unknown> | null
  })
  const profilePayload = {
    id: input.id,
    full_name: fullName,
    phone: input.phone?.trim() || null,
    role: effectiveRole
  }

  const { data, error } = await supabase
    .from("profiles")
    .upsert(profilePayload, { onConflict: "id" })
    .select("id, full_name, phone, role")
    .single()

  if (error) {
    if (isDuplicatePhoneError(error)) {
      if (input.toleratePhoneConflict) {
        const fallbackPayload = {
          id: input.id,
          full_name: fullName,
          phone: existingProfile?.phone ? String(existingProfile.phone) : null,
          role: effectiveRole
        }
        const { data: fallbackData, error: fallbackError } = await supabase
          .from("profiles")
          .upsert(fallbackPayload, { onConflict: "id" })
          .select("id, full_name, phone, role")
          .single()

        if (!fallbackError) {
          return fallbackData
        }
      }

      throw createError({
        statusCode: 409,
        statusMessage:
          "Nomor HP ini sudah dipakai akun lain. Gunakan nomor yang berbeda atau masuk dengan akun yang sesuai."
      })
    }

    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan profil pengguna: ${error.message}`
    })
  }

  return data
}

export async function createOtpRequest(input: {
  phone: string
  purpose?: "login"
  fullName?: string | null
}) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const normalizedPhone = normalizePhoneNumber(input.phone)
  const otp = generateOtpCode()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()

  const { error } = await supabase.from("auth_otps").insert({
    phone: normalizedPhone,
    purpose: input.purpose ?? "login",
    otp_hash: hashOtp(normalizedPhone, otp),
    expires_at: expiresAt
  })

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membuat OTP: ${error.message}`
    })
  }

  return {
    otp,
    phone: normalizedPhone,
    expiresAt
  }
}

export async function verifyOtpRequest(input: { phone: string; otp: string }) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const normalizedPhone = normalizePhoneNumber(input.phone)
  const otpHash = hashOtp(normalizedPhone, input.otp)

  const { data: otpRow, error } = await supabase
    .from("auth_otps")
    .select("id, phone, otp_hash, expires_at, verified_at, attempt_count")
    .eq("phone", normalizedPhone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memverifikasi OTP: ${error.message}`
    })
  }

  if (!otpRow) {
    throw createError({
      statusCode: 400,
      statusMessage: "OTP belum diminta untuk nomor ini."
    })
  }

  if (otpRow.verified_at) {
    throw createError({
      statusCode: 400,
      statusMessage: "OTP ini sudah digunakan."
    })
  }

  if (new Date(String(otpRow.expires_at)).getTime() < Date.now()) {
    throw createError({
      statusCode: 400,
      statusMessage: "OTP sudah kedaluwarsa. Minta kode baru."
    })
  }

  if (Number(otpRow.attempt_count ?? 0) >= 5) {
    throw createError({
      statusCode: 429,
      statusMessage: "Percobaan OTP terlalu banyak. Minta kode baru."
    })
  }

  if (String(otpRow.otp_hash) !== otpHash) {
    await supabase
      .from("auth_otps")
      .update({
        attempt_count: Number(otpRow.attempt_count ?? 0) + 1
      })
      .eq("id", otpRow.id)

    throw createError({
      statusCode: 400,
      statusMessage: "Kode OTP tidak valid."
    })
  }

  await supabase
    .from("auth_otps")
    .update({
      verified_at: new Date().toISOString()
    })
    .eq("id", otpRow.id)

  return {
    phone: normalizedPhone
  }
}

export async function findOrCreateAppUserByPhone(input: {
  phone: string
  fullName?: string | null
}) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const normalizedPhone = normalizePhoneNumber(input.phone)
  const { data: existingUser, error: findError } = await supabase
    .from("app_users")
    .select("id, phone, email, full_name, role, is_active")
    .eq("phone", normalizedPhone)
    .maybeSingle()

  if (findError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mencari user aplikasi: ${findError.message}`
    })
  }

  if (existingUser) {
    await supabase
      .from("app_users")
      .update({
        last_login_at: new Date().toISOString()
      })
      .eq("id", existingUser.id)

    return {
      id: String(existingUser.id),
      phone: String(existingUser.phone),
      fullName: String(existingUser.full_name),
      role: String(existingUser.role)
    }
  }

  const fullName = input.fullName?.trim() || `User ${normalizedPhone.slice(-4)}`
  const { data: createdUser, error: createErrorResult } = await supabase
    .from("app_users")
    .insert({
      phone: normalizedPhone,
      full_name: fullName,
      role: "patient",
      is_active: true,
      last_login_at: new Date().toISOString()
    })
    .select("id, phone, full_name, role")
    .single()

  if (createErrorResult) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membuat user aplikasi: ${createErrorResult.message}`
    })
  }

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: createdUser.id,
      full_name: String(createdUser.full_name),
      phone: normalizedPhone,
      role: "patient"
    },
    { onConflict: "id" }
  )

  if (profileError) {
    if (isDuplicatePhoneError(profileError)) {
      throw createError({
        statusCode: 409,
        statusMessage:
          "Nomor WhatsApp ini sudah dipakai akun lain. Hubungi admin untuk sinkronisasi akun."
      })
    }

    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membuat profil pengguna: ${profileError.message}`
    })
  }

  return {
    id: String(createdUser.id),
    phone: String(createdUser.phone),
    fullName: String(createdUser.full_name),
    role: String(createdUser.role)
  }
}

export async function getAppSessionProfile(userId: string) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const [{ data: user, error: userError }, { data: profile, error: profileError }] =
    await Promise.all([
      supabase
        .from("app_users")
        .select("*")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle()
    ])

  const error = userError ?? profileError
  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil sesi profil: ${error.message}`
    })
  }

  if (!user || !user.is_active) {
    return null
  }

  const effectiveRole = resolveEffectiveRole({
    user: user as Record<string, unknown> | null,
    profile: profile as Record<string, unknown> | null
  })

  return {
    user: {
      id: String(user.id),
      phone: String(user.phone),
      email: typeof user.email === "string" ? user.email : null,
      fullName: String(user.full_name),
      role: effectiveRole
    },
    profile: profile
      ? {
          id: String(profile.id),
          fullName: String(profile.full_name),
          phone: profile.phone ? String(profile.phone) : null,
          role: effectiveRole
        }
      : {
          id: String(user.id),
          fullName: String(user.full_name),
          phone: String(user.phone),
          role: effectiveRole
        }
  }
}

export async function listOrdersForPatient(patientUserId: string) {
  if (!hasSupabaseServerConfig()) {
    return {
      source: "fallback" as const,
      items: [] as OrderSummary[],
      paymentAccount: await getAdminPaymentAccountRecord()
    }
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, service_type, status, payment_status, payment_method, paid_at, payment_proof_url, payment_submitted_at, pickup_address, destination_address, created_at"
    )
    .eq("patient_user_id", patientUserId)
    .order("created_at", { ascending: false })
    .limit(10)

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil riwayat order: ${error.message}`
    })
  }

  const items: OrderSummary[] = (data ?? []).map((order: Record<string, unknown>) => ({
    id: String(order.id),
    orderNumber: String(order.order_number),
    serviceType: String(order.service_type),
    status: String(order.status),
    paymentStatus: (order.payment_status as PaymentStatus | null) ?? "unpaid",
    paymentMethod: (order.payment_method as string | null) ?? null,
    paidAt: (order.paid_at as string | null) ?? null,
    paymentProofUrl: (order.payment_proof_url as string | null) ?? null,
    paymentSubmittedAt: (order.payment_submitted_at as string | null) ?? null,
    pickupAddress: String(order.pickup_address),
    destinationAddress: String(order.destination_address),
    createdAt: String(order.created_at)
  }))

  return {
    source: "supabase" as const,
    items,
    paymentAccount: await getAdminPaymentAccountRecord()
  }
}

export async function upsertPartnerAdminProfile(input: {
  id: string
  fullName: string
  phone: string
}) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const { error } = await supabase.from("profiles").upsert(
    {
      id: input.id,
      full_name: input.fullName.trim(),
      phone: input.phone.trim(),
      role: "partner_admin"
    },
    { onConflict: "id" }
  )

  if (error) {
    if (isDuplicatePhoneError(error)) {
      throw createError({
        statusCode: 409,
        statusMessage:
          "Nomor HP ini sudah dipakai akun lain. Gunakan nomor yang berbeda untuk profil mitra."
      })
    }

    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memperbarui profil admin mitra: ${error.message}`
    })
  }
}

export async function isPhoneAvailable(phone: string, excludeUserId?: string) {
  if (!hasSupabaseServerConfig()) {
    return { available: true }
  }

  const normalizedPhone = phone.trim()
  if (!normalizedPhone) {
    return { available: true }
  }

  const supabase = createSupabaseServerClient()
  let query = supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("phone", normalizedPhone)

  if (excludeUserId) {
    query = query.neq("id", excludeUserId)
  }

  const { count, error } = await query

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memeriksa nomor HP: ${error.message}`
    })
  }

  return {
    available: (count ?? 0) === 0
  }
}

export async function getPartnerByOwnerUserId(
  ownerUserId: string
): Promise<PartnerMeResponse> {
  if (!hasSupabaseServerConfig()) {
    return { profile: null }
  }

  const supabase = createSupabaseServerClient()
  const { data: partner, error } = await supabase
    .from("partners")
    .select(
      "id, owner_user_id, name, legal_name, city, operational_radius_km, is_active, verification_status, stnk_url, sio_url, fleet_photo_url"
    )
    .eq("owner_user_id", ownerUserId)
    .maybeSingle()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil profil mitra: ${error.message}`
    })
  }

  if (!partner) {
    return { profile: null }
  }

  const [{ data: priceRules, error: priceError }, { data: units, error: unitError }] =
    await Promise.all([
      supabase
        .from("partner_price_rules")
        .select("service_type, min_amount, max_amount")
        .eq("partner_id", partner.id),
      supabase
        .from("ambulance_units")
        .select(
          "id, unit_code, service_type, support_level, badge_label, plate_number, base_area, card_color, is_active, is_available"
        )
        .eq("partner_id", partner.id)
        .order("created_at", { ascending: true })
    ])

  const nestedError = priceError ?? unitError
  if (nestedError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil detail mitra: ${nestedError.message}`
    })
  }

  const profile: PartnerProfile = {
    id: String(partner.id),
    ownerUserId: (partner.owner_user_id as string | null) ?? null,
    name: String(partner.name),
    legalName: (partner.legal_name as string | null) ?? null,
    city: String(partner.city),
    operationalRadiusKm: Number(partner.operational_radius_km ?? 0),
    isActive: Boolean(partner.is_active),
    verificationStatus:
      (partner.verification_status as "pending" | "approved" | "rejected") ?? "pending",
    stnkUrl: (partner.stnk_url as string | null) ?? null,
    sioUrl: (partner.sio_url as string | null) ?? null,
    fleetPhotoUrl: (partner.fleet_photo_url as string | null) ?? null,
    priceRules: (priceRules ?? []).map((item: Record<string, unknown>) =>
      mapPriceRule(item)
    ),
    units: (units ?? []).map((item: Record<string, unknown>) => mapUnitRecord(item))
  }

  return { profile }
}

export async function upsertPartnerOnboarding(
  ownerUserId: string,
  payload: PartnerOnboardingPayload
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk onboarding mitra."
    })
  }

  await upsertPartnerAdminProfile({
    id: ownerUserId,
    fullName: payload.ownerFullName,
    phone: payload.ownerPhone
  })

  const supabase = createSupabaseServerClient()
  const partnerSlugBase = slugify(payload.organizationName)
  const partnerId = `partner-${partnerSlugBase || ownerUserId.slice(0, 8)}`

  const { data: partner, error: partnerError } = await supabase
    .from("partners")
    .upsert(
      {
        id: partnerId,
        owner_user_id: ownerUserId,
        name: payload.organizationName.trim(),
        legal_name: payload.legalName.trim(),
        slug: partnerSlugBase || partnerId,
        city: payload.city.trim(),
        operational_radius_km: payload.operationalRadiusKm,
        verification_status: "pending",
        is_active: false,
        stnk_url: payload.stnkUrl,
        sio_url: payload.sioUrl,
        fleet_photo_url: payload.fleetPhotoUrl
      },
      { onConflict: "id" }
    )
    .select("id")
    .single()

  if (partnerError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan profil mitra: ${partnerError.message}`
    })
  }

  const partnerDbId = String(partner.id)

  const { error: deletePriceError } = await supabase
    .from("partner_price_rules")
    .delete()
    .eq("partner_id", partnerDbId)

  if (deletePriceError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mereset aturan harga mitra: ${deletePriceError.message}`
    })
  }

  const { error: insertPriceError } = await supabase.from("partner_price_rules").insert(
    payload.priceRules.map((rule) => ({
      partner_id: partnerDbId,
      service_type: rule.serviceType,
      min_amount: rule.minAmount,
      max_amount: rule.maxAmount
    }))
  )

  if (insertPriceError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan aturan harga: ${insertPriceError.message}`
    })
  }

  const unitId = `${partnerDbId}-${slugify(payload.initialUnit.unitCode)}`
  const { error: unitError } = await supabase.from("ambulance_units").upsert(
    {
      id: unitId,
      partner_id: partnerDbId,
      unit_code: payload.initialUnit.unitCode.trim(),
      service_type: payload.initialUnit.serviceType,
      support_level: payload.initialUnit.supportLevel.trim(),
      card_color: payload.initialUnit.cardColor,
      badge_label: payload.initialUnit.badgeLabel.trim() || null,
      plate_number: payload.initialUnit.plateNumber.trim() || null,
      base_area: payload.initialUnit.baseArea.trim(),
      is_active: true,
      is_available: true
    },
    { onConflict: "id" }
  )

  if (unitError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan armada awal: ${unitError.message}`
    })
  }

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function getProfileByUserId(userId: string) {
  if (!hasSupabaseServerConfig()) {
    return null
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role")
    .eq("id", userId)
    .maybeSingle()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil profil user: ${error.message}`
    })
  }

  return data
}

export async function listPartnersForAdminReview() {
  if (!hasSupabaseServerConfig()) {
    return [] as PartnerReviewItem[]
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("partners")
    .select(
      "id, name, legal_name, city, verification_status, is_active, stnk_url, sio_url, fleet_photo_url, bank_name, bank_account_number, bank_account_holder, created_at, owner_user_id"
    )
    .order("created_at", { ascending: false })

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil daftar verifikasi mitra: ${error.message}`
    })
  }

  const ownerIds = (data ?? [])
    .map((item: Record<string, unknown>) => item.owner_user_id as string | null)
    .filter((item): item is string => Boolean(item))

  const profileMap = new Map<string, Record<string, unknown>>()

  if (ownerIds.length) {
    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("id, full_name, phone")
      .in("id", ownerIds)

    if (profilesError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Gagal mengambil profil pemilik mitra: ${profilesError.message}`
      })
    }

    for (const profile of profiles ?? []) {
      profileMap.set(String(profile.id), profile as Record<string, unknown>)
    }
  }

  return (data ?? []).map((item: Record<string, unknown>) => {
    const owner = profileMap.get(String(item.owner_user_id ?? ""))

    return {
      id: String(item.id),
      name: String(item.name),
      legalName: (item.legal_name as string | null) ?? null,
      city: String(item.city ?? "Depok"),
      verificationStatus:
        (item.verification_status as "pending" | "approved" | "rejected") ?? "pending",
      isActive: Boolean(item.is_active),
      ownerName: (owner?.full_name as string | null) ?? null,
      ownerPhone: (owner?.phone as string | null) ?? null,
      stnkUrl: (item.stnk_url as string | null) ?? null,
      sioUrl: (item.sio_url as string | null) ?? null,
      fleetPhotoUrl: (item.fleet_photo_url as string | null) ?? null,
      bankName: (item.bank_name as string | null) ?? null,
      bankAccountNumber: (item.bank_account_number as string | null) ?? null,
      bankAccountHolder: (item.bank_account_holder as string | null) ?? null,
      createdAt: String(item.created_at ?? "")
    } satisfies PartnerReviewItem
  })
}

export async function updatePartnerBankAccount(
  partnerId: string,
  input: {
    bankName: string
    bankAccountNumber: string
    bankAccountHolder: string
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk menyimpan rekening mitra."
    })
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("partners")
    .update({
      bank_name: input.bankName.trim(),
      bank_account_number: input.bankAccountNumber.trim(),
      bank_account_holder: input.bankAccountHolder.trim()
    })
    .eq("id", partnerId)
    .select("id, bank_name, bank_account_number, bank_account_holder")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan rekening mitra: ${error.message}`
    })
  }

  return data
}

export async function clearPartnerBankAccount(partnerId: string) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk menghapus rekening mitra."
    })
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("partners")
    .update({
      bank_name: null,
      bank_account_number: null,
      bank_account_holder: null
    })
    .eq("id", partnerId)
    .select("id")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menghapus rekening mitra: ${error.message}`
    })
  }

  return data
}

export async function updatePartnerVerification(
  partnerId: string,
  input: {
    status: "pending" | "approved" | "rejected"
    activate: boolean
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk verifikasi mitra."
    })
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("partners")
    .update({
      verification_status: input.status,
      is_active: input.activate
    })
    .eq("id", partnerId)
    .select("id, verification_status, is_active")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memperbarui status mitra: ${error.message}`
    })
  }

  if (input.status === "rejected" || !input.activate) {
    const { error: unitError } = await supabase
      .from("ambulance_units")
      .update({
        is_active: false,
        is_available: false
      })
      .eq("partner_id", partnerId)

    if (unitError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Status mitra berubah, tetapi armada gagal dinonaktifkan: ${unitError.message}`
      })
    }
  }

  if (input.status === "approved" && input.activate) {
    const { error: unitError } = await supabase
      .from("ambulance_units")
      .update({
        is_active: true,
        is_available: true
      })
      .eq("partner_id", partnerId)

    if (unitError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Mitra sudah disetujui, tetapi armada gagal diaktifkan ulang: ${unitError.message}`
      })
    }
  }

  return data
}

export async function createPartnerUnit(ownerUserId: string, payload: AmbulanceUnitInput) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk menambah armada."
    })
  }

  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({
      statusCode: 404,
      statusMessage: "Profil mitra belum ditemukan."
    })
  }

  const supabase = createSupabaseServerClient()
  const unitId = `${partner.profile.id}-${slugify(payload.unitCode)}`

  const { error } = await supabase.from("ambulance_units").upsert(
    {
      id: unitId,
      partner_id: partner.profile.id,
      unit_code: payload.unitCode.trim(),
      service_type: payload.serviceType,
      support_level: payload.supportLevel.trim(),
      card_color: payload.cardColor,
      badge_label: payload.badgeLabel.trim() || null,
      plate_number: payload.plateNumber.trim() || null,
      base_area: payload.baseArea.trim(),
      is_active: true,
      is_available: true
    },
    { onConflict: "id" }
  )

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan armada: ${error.message}`
    })
  }

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function updatePartnerUnit(
  ownerUserId: string,
  unitId: string,
  payload: Partial<AmbulanceUnitInput> & {
    isActive?: boolean
    isAvailable?: boolean
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk memperbarui armada."
    })
  }

  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({
      statusCode: 404,
      statusMessage: "Profil mitra belum ditemukan."
    })
  }

  const supabase = createSupabaseServerClient()
  const updatePayload: Record<string, unknown> = {}

  if (payload.unitCode !== undefined) {
    updatePayload.unit_code = payload.unitCode.trim()
  }
  if (payload.serviceType !== undefined) {
    updatePayload.service_type = payload.serviceType
  }
  if (payload.supportLevel !== undefined) {
    updatePayload.support_level = payload.supportLevel.trim()
  }
  if (payload.badgeLabel !== undefined) {
    updatePayload.badge_label = payload.badgeLabel.trim() || null
  }
  if (payload.plateNumber !== undefined) {
    updatePayload.plate_number = payload.plateNumber.trim() || null
  }
  if (payload.baseArea !== undefined) {
    updatePayload.base_area = payload.baseArea.trim()
  }
  if (payload.cardColor !== undefined) {
    updatePayload.card_color = payload.cardColor
  }
  if (payload.isActive !== undefined) {
    updatePayload.is_active = payload.isActive
  }
  if (payload.isAvailable !== undefined) {
    updatePayload.is_available = payload.isAvailable
  }

  const { error } = await supabase
    .from("ambulance_units")
    .update(updatePayload)
    .eq("id", unitId)
    .eq("partner_id", partner.profile.id)

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memperbarui armada: ${error.message}`
    })
  }

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function listOrdersForPartner(ownerUserId: string) {
  if (!hasSupabaseServerConfig()) {
    return [] as PartnerOrderItem[]
  }

  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    return [] as PartnerOrderItem[]
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, service_type, status, payment_status, payment_method, paid_at, payment_proof_url, payment_submitted_at, pickup_address, destination_address, selected_unit_id, created_at"
    )
    .eq("partner_id", partner.profile.id)
    .order("created_at", { ascending: false })
    .limit(20)

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil order mitra: ${error.message}`
    })
  }

  return (data ?? []).map((item: Record<string, unknown>) => ({
    id: String(item.id),
    orderNumber: String(item.order_number),
    customerName: String(item.customer_name),
    customerPhone: String(item.customer_phone),
    serviceType: item.service_type as ServiceType,
    status: normalizeOrderStatus(item.status),
    paymentStatus: (item.payment_status as PaymentStatus | null) ?? "unpaid",
    paymentMethod: (item.payment_method as string | null) ?? null,
    paidAt: (item.paid_at as string | null) ?? null,
    paymentProofUrl: (item.payment_proof_url as string | null) ?? null,
    paymentSubmittedAt: (item.payment_submitted_at as string | null) ?? null,
    pickupAddress: String(item.pickup_address),
    destinationAddress: String(item.destination_address),
    selectedUnitId: (item.selected_unit_id as string | null) ?? null,
    createdAt: String(item.created_at)
  }))
}

export async function listOrdersForAdmin() {
  if (!hasSupabaseServerConfig()) {
    return [] as PartnerOrderItem[]
  }

  const supabase = createSupabaseServerClient()
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, service_type, status, payment_status, payment_method, paid_at, payment_proof_url, payment_submitted_at, pickup_address, destination_address, selected_unit_id, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(20)

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mengambil order admin: ${error.message}`
    })
  }

  return (data ?? []).map((item: Record<string, unknown>) => ({
    id: String(item.id),
    orderNumber: String(item.order_number),
    customerName: String(item.customer_name),
    customerPhone: String(item.customer_phone),
    serviceType: item.service_type as ServiceType,
    status: normalizeOrderStatus(item.status),
    paymentStatus: (item.payment_status as PaymentStatus | null) ?? "unpaid",
    paymentMethod: (item.payment_method as string | null) ?? null,
    paidAt: (item.paid_at as string | null) ?? null,
    paymentProofUrl: (item.payment_proof_url as string | null) ?? null,
    paymentSubmittedAt: (item.payment_submitted_at as string | null) ?? null,
    pickupAddress: String(item.pickup_address),
    destinationAddress: String(item.destination_address),
    selectedUnitId: (item.selected_unit_id as string | null) ?? null,
    createdAt: String(item.created_at)
  }))
}

export async function updatePartnerOrderStatus(
  ownerUserId: string,
  orderId: string,
  input: {
    status: "confirmed" | "assigned" | "en_route" | "picked_up" | "arrived_destination" | "completed" | "cancelled"
    note?: string | null
    selectedUnitId?: string | null
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk memperbarui order."
    })
  }

  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({
      statusCode: 404,
      statusMessage: "Profil mitra belum ditemukan."
    })
  }

  const supabase = createSupabaseServerClient()
  const updatePayload: Record<string, unknown> = {
    status: input.status
  }

  if (input.selectedUnitId !== undefined) {
    updatePayload.selected_unit_id = input.selectedUnitId
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .update(updatePayload)
    .eq("id", orderId)
    .eq("partner_id", partner.profile.id)
    .select("id, status, selected_unit_id, customer_name, customer_phone, order_number")
    .single()

  if (orderError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memperbarui status order: ${orderError.message}`
    })
  }

  const { error: historyError } = await supabase.from("order_status_history").insert({
    order_id: order.id,
    status: order.status,
    note: input.note ?? "Status order diperbarui oleh mitra"
  })

  if (historyError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Status order berubah tetapi histori gagal ditulis: ${historyError.message}`
    })
  }

  if (input.status === "assigned" && order.selected_unit_id) {
    const { error: assignmentError } = await supabase.from("driver_assignments").upsert(
      {
        order_id: order.id,
        unit_id: order.selected_unit_id
      },
      { onConflict: "order_id" }
    )

    if (assignmentError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Status order berubah tetapi assignment gagal disimpan: ${assignmentError.message}`
      })
    }

    const { data: unit, error: unitError } = await supabase
      .from("ambulance_units")
      .select("unit_code, support_level")
      .eq("id", order.selected_unit_id)
      .maybeSingle()

    if (unitError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Status order berubah tetapi data unit gagal diambil: ${unitError.message}`
      })
    }

    sendAssignedOrderNotification({
      customerPhone: String(order.customer_phone ?? ""),
      customerName: String(order.customer_name ?? "Pelanggan"),
      orderNumber: String(order.order_number ?? ""),
      unitCode: (unit?.unit_code as string | null) ?? null,
      supportLevel: (unit?.support_level as string | null) ?? null
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi assignment order ke pelanggan", {
        orderId,
        error: notificationError
      })
    })
  }

  if (input.status === "en_route") {
    sendEnRouteOrderNotification({
      customerPhone: String(order.customer_phone ?? ""),
      customerName: String(order.customer_name ?? "Pelanggan"),
      orderNumber: String(order.order_number ?? "")
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi status berangkat ke pelanggan", {
        orderId,
        error: notificationError
      })
    })
  }

  if (input.status === "picked_up") {
    sendPickedUpOrderNotification({
      customerPhone: String(order.customer_phone ?? ""),
      customerName: String(order.customer_name ?? "Pelanggan"),
      orderNumber: String(order.order_number ?? "")
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi status pasien dijemput ke pelanggan", {
        orderId,
        error: notificationError
      })
    })
  }

  if (input.status === "arrived_destination") {
    sendArrivedDestinationOrderNotification({
      customerPhone: String(order.customer_phone ?? ""),
      customerName: String(order.customer_name ?? "Pelanggan"),
      orderNumber: String(order.order_number ?? "")
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi status sampai tujuan ke pelanggan", {
        orderId,
        error: notificationError
      })
    })
  }

  if (input.status === "completed") {
    sendCompletedOrderNotification({
      customerPhone: String(order.customer_phone ?? ""),
      customerName: String(order.customer_name ?? "Pelanggan"),
      orderNumber: String(order.order_number ?? "")
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi status selesai ke pelanggan", {
        orderId,
        error: notificationError
      })
    })
  }

  return order
}

export async function updateOrderPaymentStatus(
  orderId: string,
  input: {
    paymentStatus: PaymentStatus
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk memperbarui pembayaran order."
    })
  }

  const supabase = createSupabaseServerClient()
  const updatePayload: Record<string, unknown> = {
    payment_status: input.paymentStatus
  }

  if (input.paymentStatus === "paid") {
    updatePayload.paid_at = new Date().toISOString()
  }

  if (input.paymentStatus !== "paid") {
    updatePayload.paid_at = null
  }

  const { data, error } = await supabase
    .from("orders")
    .update(updatePayload)
    .eq("id", orderId)
    .select("id, status, payment_status, paid_at, partner_id, order_number")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal memperbarui status pembayaran: ${error.message}`
    })
  }

  const note =
    input.paymentStatus === "paid"
      ? "Pembayaran diverifikasi admin"
      : input.paymentStatus === "waiting_verification"
        ? "Menunggu verifikasi pembayaran admin"
        : "Pembayaran belum diterima"

  const { error: historyError } = await supabase.from("order_status_history").insert({
    order_id: data.id,
    status: data.status,
    note
  })

  if (historyError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Status pembayaran berubah tetapi histori gagal ditulis: ${historyError.message}`
    })
  }

  if (input.paymentStatus === "paid" && typeof data.partner_id === "string" && data.partner_id) {
    sendPaidOrderNotificationToPartner({
      partnerId: data.partner_id,
      orderNumber: String(data.order_number ?? "")
    }).catch((notificationError) => {
      console.error("Gagal mengirim notifikasi pembayaran lunas ke mitra", {
        orderId,
        error: notificationError
      })
    })
  }

  return data
}

export async function attachOrderPaymentProof(
  patientUserId: string,
  orderId: string,
  input: {
    paymentProofUrl: string
  }
) {
  if (!hasSupabaseServerConfig()) {
    throw createError({
      statusCode: 500,
      statusMessage: "Supabase belum tersambung untuk upload bukti transfer."
    })
  }

  const supabase = createSupabaseServerClient()
  const submittedAt = new Date().toISOString()
  const { data, error } = await supabase
    .from("orders")
    .update({
      payment_proof_url: input.paymentProofUrl,
      payment_submitted_at: submittedAt,
      payment_status: "waiting_verification"
    })
    .eq("id", orderId)
    .eq("patient_user_id", patientUserId)
    .select("id, status")
    .single()

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal menyimpan bukti transfer: ${error.message}`
    })
  }

  const { error: historyError } = await supabase.from("order_status_history").insert({
    order_id: data.id,
    status: data.status,
    note: "Pasien mengunggah bukti transfer dan menunggu verifikasi admin"
  })

  if (historyError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Bukti transfer tersimpan tetapi histori gagal ditulis: ${historyError.message}`
    })
  }

  return data
}
