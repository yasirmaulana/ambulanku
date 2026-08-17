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
import { fallbackAmbulances, fallbackPartnerDashboard, createFallbackOrder } from "./fallback-data"
import {
  getAdminPaymentAccount,
  normalizePhoneNumber,
  sendWhatsAppViaFonnte
} from "./supabase"
import { getDb } from "./db"

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function formatCurrencyRange(min: number | null, max: number | null) {
  const formatter = new Intl.NumberFormat("id-ID")
  const preferredAmount = max ?? min

  if (!preferredAmount) {
    return "Hubungi operator"
  }

  return `Estimasi maks. Rp ${formatter.format(preferredAmount)}`
}

function formatServiceLabel(serviceType: ServiceType) {
  if (serviceType === "darurat") return "Darurat"
  if (serviceType === "terjadwal") return "Terjadwal"
  return "Jenazah"
}

function normalizeOrderStatus(status: string | null | undefined): OrderStatus {
  if (status === "arrived") return "arrived_destination"
  return (status as OrderStatus) ?? "pending_confirmation"
}

function mapUnitRecord(unit: {
  id: string
  unitCode: string
  serviceType: string
  supportLevel: string
  badgeLabel: string | null
  plateNumber: string | null
  baseArea: string
  cardColor: string
  isActive: boolean
  isAvailable: boolean
}): AmbulanceUnitRecord {
  return {
    id: unit.id,
    unitCode: unit.unitCode,
    serviceType: unit.serviceType as ServiceType,
    supportLevel: unit.supportLevel,
    badgeLabel: unit.badgeLabel ?? "",
    plateNumber: unit.plateNumber ?? "",
    baseArea: unit.baseArea,
    cardColor: (unit.cardColor as "mint" | "sand") ?? "mint",
    isActive: unit.isActive,
    isAvailable: unit.isAvailable
  }
}

function mapPriceRule(rule: {
  serviceType: string
  minAmount: number
  maxAmount: number
}): PartnerPriceInput {
  return {
    serviceType: rule.serviceType as ServiceType,
    minAmount: rule.minAmount,
    maxAmount: rule.maxAmount
  }
}

async function getPartnerOwnerNotificationPhone(partnerId: string) {
  const db = getDb()
  const partner = await db.ablPartner.findUnique({
    where: { id: partnerId },
    select: { ownerUserId: true }
  })

  if (!partner?.ownerUserId) {
    return null
  }

  const user = await db.ablUser.findUnique({
    where: { id: partner.ownerUserId },
    select: { phone: true }
  })

  return user?.phone ?? null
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
  if (!phone) return false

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
  if (!customerPhone) return false

  const unitLabel = [input.unitCode, input.supportLevel].filter(Boolean).join(" · ")
  const adminPaymentAccount = await getAdminPaymentAccountRecord()
  const paymentInstruction =
    adminPaymentAccount.bankName &&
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
  if (!customerPhone) return false

  await sendWhatsAppViaFonnte(
    customerPhone,
    `Armada AmbulansKu sedang berangkat.\nNo. Order: ${input.orderNumber}\nHalo ${input.customerName}, mitra telah mengubah status order Anda menjadi Berangkat.\nSilakan siapkan pasien dan tetap pantau update berikutnya di aplikasi AmbulansKu.`
  )
  return true
}

async function sendPickedUpOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) return false

  await sendWhatsAppViaFonnte(
    customerPhone,
    `Pasien sudah dijemput oleh armada AmbulansKu.\nNo. Order: ${input.orderNumber}\nHalo ${input.customerName}, mitra telah mengubah status order Anda menjadi Pasien dijemput.\nPerjalanan menuju tujuan sedang berlangsung.`
  )
  return true
}

async function sendArrivedDestinationOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) return false

  await sendWhatsAppViaFonnte(
    customerPhone,
    `Armada AmbulansKu telah sampai di tujuan.\nNo. Order: ${input.orderNumber}\nHalo ${input.customerName}, mitra telah mengubah status order Anda menjadi Sampai tujuan.`
  )
  return true
}

async function sendCompletedOrderNotification(input: {
  customerPhone: string
  customerName: string
  orderNumber: string
}) {
  const customerPhone = normalizePhoneNumber(input.customerPhone) || input.customerPhone
  if (!customerPhone) return false

  await sendWhatsAppViaFonnte(
    customerPhone,
    `Layanan AmbulansKu telah selesai.\nNo. Order: ${input.orderNumber}\nHalo ${input.customerName}, mitra telah menandai layanan Anda sebagai Selesai.\nTerima kasih telah menggunakan AmbulansKu.`
  )
  return true
}

async function sendPaidOrderNotificationToPartner(input: {
  partnerId: string
  orderNumber: string
}) {
  const phone = await getPartnerOwnerNotificationPhone(input.partnerId)
  if (!phone) return false

  await sendWhatsAppViaFonnte(
    phone,
    `Pembayaran order AmbulansKu sudah dikonfirmasi admin.\nNo. Order: ${input.orderNumber}\nSilakan buka aplikasi AmbulansKu dan ubah status order menjadi Berangkat jika armada mulai jalan.`
  )
  return true
}

export async function getAdminPaymentAccountRecord(): Promise<AdminPaymentAccount> {
  const fallbackAccount = getAdminPaymentAccount() as AdminPaymentAccount
  const db = getDb()

  const setting = await db.ablAppSetting.findUnique({
    where: { key: "admin_payment_account" }
  }).catch(() => null)

  if (!setting?.valueJson) return fallbackAccount

  const value = setting.valueJson as Record<string, unknown>

  return {
    bankName:
      typeof value.bankName === "string" && value.bankName.trim()
        ? value.bankName.trim()
        : fallbackAccount.bankName,
    bankAccountNumber:
      typeof value.bankAccountNumber === "string" && value.bankAccountNumber.trim()
        ? value.bankAccountNumber.trim()
        : fallbackAccount.bankAccountNumber,
    bankAccountHolder:
      typeof value.bankAccountHolder === "string" && value.bankAccountHolder.trim()
        ? value.bankAccountHolder.trim()
        : fallbackAccount.bankAccountHolder
  }
}

export async function updateAdminPaymentAccount(input: {
  bankName: string
  bankAccountNumber: string
  bankAccountHolder: string
}) {
  const db = getDb()

  await db.ablAppSetting.upsert({
    where: { key: "admin_payment_account" },
    update: {
      valueJson: {
        bankName: input.bankName.trim(),
        bankAccountNumber: input.bankAccountNumber.trim(),
        bankAccountHolder: input.bankAccountHolder.trim()
      }
    },
    create: {
      key: "admin_payment_account",
      valueJson: {
        bankName: input.bankName.trim(),
        bankAccountNumber: input.bankAccountNumber.trim(),
        bankAccountHolder: input.bankAccountHolder.trim()
      }
    }
  })
}

export async function listAvailableAmbulances(serviceType?: ServiceType) {
  const db = getDb()

  const eligiblePartnerIds = await db.ablPartner
    .findMany({
      where: { isActive: true, verificationStatus: "approved" },
      select: { id: true }
    })
    .then((rows) => rows.map((r) => r.id))

  if (!eligiblePartnerIds.length) {
    return {
      source: "db" as const,
      items: serviceType
        ? fallbackAmbulances.filter((a) => a.serviceType === serviceType)
        : fallbackAmbulances
    }
  }

  const units = await db.ablAmbulanceUnit.findMany({
    where: {
      isAvailable: true,
      partnerId: { in: eligiblePartnerIds },
      ...(serviceType ? { serviceType } : {})
    },
    include: {
      partner: {
        include: {
          priceRules: serviceType ? { where: { serviceType } } : true
        }
      }
    },
    orderBy: { createdAt: "asc" }
  })

  const items: AmbulanceCard[] = units.map((unit) => {
    const rule = unit.partner.priceRules[0]

    return {
      id: unit.id,
      provider: unit.partner.name,
      badge: unit.badgeLabel ?? "Siap jalan",
      distance: "0 km",
      eta: "0 menit",
      support: unit.supportLevel,
      price: formatCurrencyRange(rule?.minAmount ?? null, rule?.maxAmount ?? null),
      color: (unit.cardColor as "mint" | "sand") ?? "mint",
      area: unit.baseArea,
      serviceType: unit.serviceType as ServiceType
    }
  })

  return {
    source: "db" as const,
    items
  }
}

export async function getPartnerDashboard(partnerId: string) {
  const db = getDb()

  const partner = await db.ablPartner.findUnique({
    where: { id: partnerId },
    select: { id: true, name: true, isActive: true, verificationStatus: true }
  })

  if (!partner) {
    return { source: "fallback" as const, dashboard: fallbackPartnerDashboard }
  }

  const orders = await db.ablOrder.findMany({
    where: { partnerId },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, customerName: true, serviceType: true, status: true, createdAt: true }
  })

  const totalOrders = await db.ablOrder.count({ where: { partnerId } })
  const completedOrders = await db.ablOrder.count({
    where: { partnerId, status: "completed" }
  })

  const dashboard: PartnerDashboard = {
    partnerId: partner.id,
    partnerName: partner.name,
    isActive: partner.isActive,
    verificationStatus:
      (partner.verificationStatus as "pending" | "approved" | "rejected") ?? "pending",
    stats: [
      { label: "Total order", value: String(totalOrders) },
      { label: "Selesai", value: String(completedOrders) }
    ],
    newOrderAlert:
      totalOrders > 0
        ? `${totalOrders} order masuk — pantau status di bawah.`
        : "Belum ada order masuk. Lengkapi onboarding untuk menerima order.",
    recentOrders: orders.map((o) => ({
      patient: o.customerName,
      meta: `${o.serviceType} · ${o.createdAt.toLocaleDateString("id-ID")}`,
      status: normalizeOrderStatus(o.status)
    }))
  }

  return { source: "db" as const, dashboard }
}

export async function createOrder(
  payload: CreateOrderPayload,
  patientUserId?: string
): Promise<CreateOrderResult> {
  const db = getDb()
  const orderNumber = `AMB-${Date.now()}`
  let partnerId: string | null = null
  let estimatedPriceMin: number | null = null
  let estimatedPriceMax: number | null = null

  if (payload.selectedAmbulanceId) {
    const unit = await db.ablAmbulanceUnit.findUnique({
      where: { id: payload.selectedAmbulanceId, isAvailable: true },
      include: {
        partner: {
          include: { priceRules: { where: { serviceType: payload.serviceType } } }
        }
      }
    })

    if (!unit) {
      throw createError({
        statusCode: 400,
        statusMessage: "Unit ambulans tidak ditemukan atau tidak tersedia."
      })
    }

    partnerId = unit.partnerId
    const rule = unit.partner.priceRules[0]
    estimatedPriceMin = rule?.minAmount ?? null
    estimatedPriceMax = rule?.maxAmount ?? null
  }

  const order = await db.ablOrder.create({
    data: {
      orderNumber,
      patientUserId: patientUserId ?? null,
      partnerId,
      serviceType: payload.serviceType,
      status: "pending_confirmation",
      paymentStatus: "unpaid",
      paymentMethod: "manual_transfer_admin",
      customerName: payload.customerName,
      customerPhone: normalizePhoneNumber(payload.customerPhone) || payload.customerPhone,
      pickupAddress: payload.pickupAddress,
      destinationAddress: payload.destinationAddress,
      notes: payload.notes ?? null,
      selectedUnitId: payload.selectedAmbulanceId ?? null,
      estimatedPriceMin,
      estimatedPriceMax,
      statusHistory: {
        create: { status: "pending_confirmation", note: "Order dibuat dari aplikasi web" }
      }
    },
    select: { id: true, status: true }
  })

  if (partnerId) {
    sendPartnerOrderNotification({
      partnerId,
      orderNumber,
      serviceType: payload.serviceType,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      pickupAddress: payload.pickupAddress,
      destinationAddress: payload.destinationAddress
    }).catch((err) => console.error("Gagal mengirim notifikasi order ke mitra", err))
  }

  return {
    orderId: order.id,
    status: normalizeOrderStatus(order.status),
    source: "db",
    message: "Order berhasil dibuat dan menunggu konfirmasi operator."
  }
}

export async function findOrCreateAppUserByPhone(input: {
  phone: string
  fullName?: string | null
}) {
  const db = getDb()
  const normalizedPhone = normalizePhoneNumber(input.phone)

  const existing = await db.ablUser.findUnique({
    where: { phone: normalizedPhone }
  })

  if (existing) {
    await db.ablUser.update({
      where: { id: existing.id },
      data: { lastLoginAt: new Date() }
    })

    return {
      id: existing.id,
      phone: existing.phone,
      fullName: existing.fullName,
      role: existing.role
    }
  }

  const fullName = input.fullName?.trim() || `User ${normalizedPhone.slice(-4)}`
  const created = await db.ablUser.create({
    data: {
      phone: normalizedPhone,
      fullName,
      role: "patient",
      isActive: true,
      lastLoginAt: new Date(),
      profiles: {
        create: { id: `profile-${Date.now()}`, fullName, phone: normalizedPhone, role: "patient" }
      }
    },
    select: { id: true, phone: true, fullName: true, role: true }
  })

  return {
    id: created.id,
    phone: created.phone,
    fullName: created.fullName,
    role: created.role
  }
}

export async function upsertPatientProfile(input: {
  id: string
  email?: string | null
  fullName?: string | null
  phone?: string | null
}) {
  const db = getDb()
  const fullName =
    input.fullName?.trim() || input.email?.split("@")[0] || "Pengguna AmbulansKu"

  await db.ablProfile.upsert({
    where: { id: input.id },
    update: { fullName, phone: input.phone?.trim() ?? null },
    create: { id: input.id, fullName, phone: input.phone?.trim() ?? null, role: "patient" }
  })
}

export async function createOtpRequest(input: {
  phone: string
  purpose?: "login"
  fullName?: string | null
}) {
  const db = getDb()
  const { generateOtpCode, hashOtp } = await import("./supabase")
  const normalizedPhone = normalizePhoneNumber(input.phone)
  const otp = generateOtpCode()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

  await db.ablOtp.create({
    data: {
      phone: normalizedPhone,
      purpose: input.purpose ?? "login",
      otpHash: hashOtp(normalizedPhone, otp),
      expiresAt
    }
  })

  return { otp, phone: normalizedPhone, expiresAt: expiresAt.toISOString() }
}

export async function verifyOtpRequest(input: { phone: string; otp: string }) {
  const db = getDb()
  const { hashOtp } = await import("./supabase")
  const normalizedPhone = normalizePhoneNumber(input.phone)
  const otpHash = hashOtp(normalizedPhone, input.otp)

  const otpRow = await db.ablOtp.findFirst({
    where: { phone: normalizedPhone },
    orderBy: { createdAt: "desc" }
  })

  if (!otpRow) {
    throw createError({ statusCode: 400, statusMessage: "OTP belum diminta untuk nomor ini." })
  }

  if (otpRow.verifiedAt) {
    throw createError({ statusCode: 400, statusMessage: "OTP ini sudah digunakan." })
  }

  if (otpRow.expiresAt.getTime() < Date.now()) {
    throw createError({ statusCode: 400, statusMessage: "OTP sudah kedaluwarsa. Minta kode baru." })
  }

  if ((otpRow.attemptCount ?? 0) >= 5) {
    throw createError({ statusCode: 429, statusMessage: "Percobaan OTP terlalu banyak. Minta kode baru." })
  }

  if (otpRow.otpHash !== otpHash) {
    await db.ablOtp.update({
      where: { id: otpRow.id },
      data: { attemptCount: (otpRow.attemptCount ?? 0) + 1 }
    })

    throw createError({ statusCode: 400, statusMessage: "Kode OTP tidak valid." })
  }

  await db.ablOtp.update({
    where: { id: otpRow.id },
    data: { verifiedAt: new Date() }
  })

  return { phone: normalizedPhone }
}

export async function getAppSessionProfile(userId: string) {
  const db = getDb()

  const [user, profile] = await Promise.all([
    db.ablUser.findUnique({ where: { id: userId } }),
    db.ablProfile.findUnique({ where: { id: userId } })
  ])

  if (!user || !user.isActive) return null

  const role = profile?.role && profile.role !== "patient" ? profile.role : user.role

  return {
    user: {
      id: user.id,
      phone: user.phone,
      email: null as string | null,
      fullName: user.fullName,
      role
    },
    profile: {
      id: profile?.id ?? user.id,
      fullName: profile?.fullName ?? user.fullName,
      phone: profile?.phone ?? user.phone,
      role
    }
  }
}

export async function listOrdersForPatient(patientUserId: string) {
  const db = getDb()

  const orders = await db.ablOrder.findMany({
    where: { patientUserId },
    orderBy: { createdAt: "desc" },
    take: 10
  })

  const items: OrderSummary[] = orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    serviceType: order.serviceType,
    status: order.status,
    paymentStatus: (order.paymentStatus as PaymentStatus) ?? "unpaid",
    paymentMethod: order.paymentMethod ?? null,
    paidAt: order.paidAt?.toISOString() ?? null,
    paymentProofUrl: order.paymentProofUrl ?? null,
    paymentSubmittedAt: order.paymentSubmittedAt?.toISOString() ?? null,
    pickupAddress: order.pickupAddress,
    destinationAddress: order.destinationAddress,
    createdAt: order.createdAt.toISOString()
  }))

  return {
    source: "db" as const,
    items,
    paymentAccount: await getAdminPaymentAccountRecord()
  }
}

export async function getPartnerByOwnerUserId(ownerUserId: string): Promise<PartnerMeResponse> {
  const db = getDb()

  const partner = await db.ablPartner.findFirst({
    where: { ownerUserId },
    include: {
      priceRules: true,
      units: { orderBy: { createdAt: "asc" } }
    }
  })

  if (!partner) return { profile: null }

  const profile: PartnerProfile = {
    id: partner.id,
    ownerUserId: partner.ownerUserId,
    name: partner.name,
    legalName: partner.legalName ?? null,
    city: partner.city,
    operationalRadiusKm: partner.operationalRadiusKm,
    isActive: partner.isActive,
    verificationStatus: (partner.verificationStatus as "pending" | "approved" | "rejected") ?? "pending",
    stnkUrl: partner.stnkUrl ?? null,
    sioUrl: partner.sioUrl ?? null,
    fleetPhotoUrl: partner.fleetPhotoUrl ?? null,
    priceRules: partner.priceRules.map(mapPriceRule),
    units: partner.units.map(mapUnitRecord)
  }

  return { profile }
}

export async function upsertPartnerOnboarding(
  ownerUserId: string,
  payload: PartnerOnboardingPayload
) {
  const db = getDb()
  const partnerSlugBase = slugify(payload.organizationName)
  const partnerId = `partner-${partnerSlugBase || ownerUserId.slice(0, 8)}`

  await db.ablProfile.upsert({
    where: { id: ownerUserId },
    update: { fullName: payload.ownerFullName, phone: payload.ownerPhone, role: "partner_admin" },
    create: { id: ownerUserId, fullName: payload.ownerFullName, phone: payload.ownerPhone, role: "partner_admin" }
  })

  await db.ablPartner.upsert({
    where: { id: partnerId },
    update: {
      name: payload.organizationName.trim(),
      legalName: payload.legalName.trim(),
      city: payload.city.trim(),
      operationalRadiusKm: payload.operationalRadiusKm,
      stnkUrl: payload.stnkUrl || null,
      sioUrl: payload.sioUrl || null,
      fleetPhotoUrl: payload.fleetPhotoUrl || null
    },
    create: {
      id: partnerId,
      ownerUserId,
      name: payload.organizationName.trim(),
      legalName: payload.legalName.trim(),
      slug: partnerSlugBase || partnerId,
      city: payload.city.trim(),
      operationalRadiusKm: payload.operationalRadiusKm,
      verificationStatus: "pending",
      isActive: false,
      stnkUrl: payload.stnkUrl || null,
      sioUrl: payload.sioUrl || null,
      fleetPhotoUrl: payload.fleetPhotoUrl || null
    }
  })

  await db.ablPartnerPriceRule.deleteMany({ where: { partnerId } })
  await db.ablPartnerPriceRule.createMany({
    data: payload.priceRules.map((rule) => ({
      partnerId,
      serviceType: rule.serviceType,
      minAmount: rule.minAmount,
      maxAmount: rule.maxAmount
    }))
  })

  const unitId = `${partnerId}-${slugify(payload.initialUnit.unitCode)}`
  await db.ablAmbulanceUnit.upsert({
    where: { id: unitId },
    update: {
      unitCode: payload.initialUnit.unitCode.trim(),
      serviceType: payload.initialUnit.serviceType,
      supportLevel: payload.initialUnit.supportLevel.trim(),
      cardColor: payload.initialUnit.cardColor,
      badgeLabel: payload.initialUnit.badgeLabel.trim() || null,
      plateNumber: payload.initialUnit.plateNumber.trim() || null,
      baseArea: payload.initialUnit.baseArea.trim()
    },
    create: {
      id: unitId,
      partnerId,
      unitCode: payload.initialUnit.unitCode.trim(),
      serviceType: payload.initialUnit.serviceType,
      supportLevel: payload.initialUnit.supportLevel.trim(),
      cardColor: payload.initialUnit.cardColor,
      badgeLabel: payload.initialUnit.badgeLabel.trim() || null,
      plateNumber: payload.initialUnit.plateNumber.trim() || null,
      baseArea: payload.initialUnit.baseArea.trim(),
      isActive: true,
      isAvailable: true
    }
  })

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function getProfileByUserId(userId: string) {
  const db = getDb()
  const profile = await db.ablProfile.findUnique({ where: { id: userId } })
  if (!profile) return null

  return {
    id: profile.id,
    full_name: profile.fullName,
    phone: profile.phone ?? null,
    role: profile.role
  }
}

export async function listPartnersForAdminReview() {
  const db = getDb()

  const partners = await db.ablPartner.findMany({
    orderBy: { createdAt: "desc" },
    include: { owner: true }
  })

  return partners.map((p) => ({
    id: p.id,
    name: p.name,
    legalName: p.legalName ?? null,
    city: p.city,
    verificationStatus: (p.verificationStatus as "pending" | "approved" | "rejected") ?? "pending",
    isActive: p.isActive,
    ownerName: p.owner.fullName ?? null,
    ownerPhone: p.owner.phone ?? null,
    stnkUrl: p.stnkUrl ?? null,
    sioUrl: p.sioUrl ?? null,
    fleetPhotoUrl: p.fleetPhotoUrl ?? null,
    bankName: p.bankName ?? null,
    bankAccountNumber: p.bankAccountNumber ?? null,
    bankAccountHolder: p.bankAccountHolder ?? null,
    createdAt: p.createdAt.toISOString()
  })) satisfies PartnerReviewItem[]
}

export async function updatePartnerBankAccount(
  partnerId: string,
  input: { bankName: string; bankAccountNumber: string; bankAccountHolder: string }
) {
  const db = getDb()

  return db.ablPartner.update({
    where: { id: partnerId },
    data: {
      bankName: input.bankName.trim(),
      bankAccountNumber: input.bankAccountNumber.trim(),
      bankAccountHolder: input.bankAccountHolder.trim()
    },
    select: { id: true, bankName: true, bankAccountNumber: true, bankAccountHolder: true }
  })
}

export async function clearPartnerBankAccount(partnerId: string) {
  const db = getDb()

  return db.ablPartner.update({
    where: { id: partnerId },
    data: { bankName: null, bankAccountNumber: null, bankAccountHolder: null },
    select: { id: true }
  })
}

export async function updatePartnerVerification(
  partnerId: string,
  input: { status: "pending" | "approved" | "rejected"; activate: boolean }
) {
  const db = getDb()

  const partner = await db.ablPartner.update({
    where: { id: partnerId },
    data: { verificationStatus: input.status, isActive: input.activate },
    select: { id: true, verificationStatus: true, isActive: true }
  })

  if (input.status === "rejected" || !input.activate) {
    await db.ablAmbulanceUnit.updateMany({
      where: { partnerId },
      data: { isActive: false, isAvailable: false }
    })
  } else if (input.status === "approved" && input.activate) {
    await db.ablAmbulanceUnit.updateMany({
      where: { partnerId },
      data: { isActive: true, isAvailable: true }
    })
  }

  return partner
}

export async function createPartnerUnit(ownerUserId: string, payload: AmbulanceUnitInput) {
  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({ statusCode: 404, statusMessage: "Profil mitra belum ditemukan." })
  }

  const db = getDb()
  const unitId = `${partner.profile.id}-${slugify(payload.unitCode)}`

  await db.ablAmbulanceUnit.upsert({
    where: { id: unitId },
    update: {
      unitCode: payload.unitCode.trim(),
      serviceType: payload.serviceType,
      supportLevel: payload.supportLevel.trim(),
      cardColor: payload.cardColor,
      badgeLabel: payload.badgeLabel.trim() || null,
      plateNumber: payload.plateNumber.trim() || null,
      baseArea: payload.baseArea.trim()
    },
    create: {
      id: unitId,
      partnerId: partner.profile.id,
      unitCode: payload.unitCode.trim(),
      serviceType: payload.serviceType,
      supportLevel: payload.supportLevel.trim(),
      cardColor: payload.cardColor,
      badgeLabel: payload.badgeLabel.trim() || null,
      plateNumber: payload.plateNumber.trim() || null,
      baseArea: payload.baseArea.trim(),
      isActive: true,
      isAvailable: true
    }
  })

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function updatePartnerUnit(
  ownerUserId: string,
  unitId: string,
  payload: Partial<AmbulanceUnitInput> & { isActive?: boolean; isAvailable?: boolean }
) {
  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({ statusCode: 404, statusMessage: "Profil mitra belum ditemukan." })
  }

  const db = getDb()
  const data: Record<string, unknown> = {}

  if (payload.unitCode !== undefined) data.unitCode = payload.unitCode.trim()
  if (payload.serviceType !== undefined) data.serviceType = payload.serviceType
  if (payload.supportLevel !== undefined) data.supportLevel = payload.supportLevel.trim()
  if (payload.badgeLabel !== undefined) data.badgeLabel = payload.badgeLabel.trim() || null
  if (payload.plateNumber !== undefined) data.plateNumber = payload.plateNumber.trim() || null
  if (payload.baseArea !== undefined) data.baseArea = payload.baseArea.trim()
  if (payload.cardColor !== undefined) data.cardColor = payload.cardColor
  if (payload.isActive !== undefined) data.isActive = payload.isActive
  if (payload.isAvailable !== undefined) data.isAvailable = payload.isAvailable

  await db.ablAmbulanceUnit.update({
    where: { id: unitId, partnerId: partner.profile.id },
    data
  })

  return getPartnerByOwnerUserId(ownerUserId)
}

export async function listOrdersForPartner(ownerUserId: string) {
  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) return [] as PartnerOrderItem[]

  const db = getDb()
  const orders = await db.ablOrder.findMany({
    where: { partnerId: partner.profile.id },
    orderBy: { createdAt: "desc" },
    take: 20
  })

  return orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    serviceType: o.serviceType as ServiceType,
    status: normalizeOrderStatus(o.status),
    paymentStatus: (o.paymentStatus as PaymentStatus) ?? "unpaid",
    paymentMethod: o.paymentMethod ?? null,
    paidAt: o.paidAt?.toISOString() ?? null,
    paymentProofUrl: o.paymentProofUrl ?? null,
    paymentSubmittedAt: o.paymentSubmittedAt?.toISOString() ?? null,
    pickupAddress: o.pickupAddress,
    destinationAddress: o.destinationAddress,
    selectedUnitId: o.selectedUnitId ?? null,
    createdAt: o.createdAt.toISOString()
  })) satisfies PartnerOrderItem[]
}

export async function listOrdersForAdmin() {
  const db = getDb()

  const orders = await db.ablOrder.findMany({
    orderBy: { createdAt: "desc" },
    take: 20
  })

  return orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    serviceType: o.serviceType as ServiceType,
    status: normalizeOrderStatus(o.status),
    paymentStatus: (o.paymentStatus as PaymentStatus) ?? "unpaid",
    paymentMethod: o.paymentMethod ?? null,
    paidAt: o.paidAt?.toISOString() ?? null,
    paymentProofUrl: o.paymentProofUrl ?? null,
    paymentSubmittedAt: o.paymentSubmittedAt?.toISOString() ?? null,
    pickupAddress: o.pickupAddress,
    destinationAddress: o.destinationAddress,
    selectedUnitId: o.selectedUnitId ?? null,
    createdAt: o.createdAt.toISOString()
  })) satisfies PartnerOrderItem[]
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
  const partner = await getPartnerByOwnerUserId(ownerUserId)
  if (!partner.profile) {
    throw createError({ statusCode: 404, statusMessage: "Profil mitra belum ditemukan." })
  }

  const db = getDb()
  const data: Record<string, unknown> = { status: input.status }

  if (input.selectedUnitId !== undefined) {
    data.selectedUnitId = input.selectedUnitId
  }

  const order = await db.ablOrder.update({
    where: { id: orderId, partnerId: partner.profile.id },
    data,
    select: {
      id: true,
      status: true,
      selectedUnitId: true,
      customerName: true,
      customerPhone: true,
      orderNumber: true
    }
  })

  await db.ablOrderStatusHistory.create({
    data: {
      orderId: order.id,
      status: order.status,
      note: input.note ?? "Status order diperbarui oleh mitra"
    }
  })

  if (input.status === "assigned" && order.selectedUnitId) {
    await db.ablDriverAssignment.upsert({
      where: { orderId: order.id },
      update: { unitId: order.selectedUnitId },
      create: { orderId: order.id, unitId: order.selectedUnitId }
    })

    const unit = await db.ablAmbulanceUnit.findUnique({
      where: { id: order.selectedUnitId },
      select: { unitCode: true, supportLevel: true }
    })

    sendAssignedOrderNotification({
      customerPhone: order.customerPhone ?? "",
      customerName: order.customerName ?? "Pelanggan",
      orderNumber: order.orderNumber ?? "",
      unitCode: unit?.unitCode ?? null,
      supportLevel: unit?.supportLevel ?? null
    }).catch((err) => console.error("Gagal kirim notifikasi assigned ke pelanggan", err))
  }

  if (input.status === "en_route") {
    sendEnRouteOrderNotification({
      customerPhone: order.customerPhone ?? "",
      customerName: order.customerName ?? "Pelanggan",
      orderNumber: order.orderNumber ?? ""
    }).catch((err) => console.error("Gagal kirim notifikasi en_route", err))
  }

  if (input.status === "picked_up") {
    sendPickedUpOrderNotification({
      customerPhone: order.customerPhone ?? "",
      customerName: order.customerName ?? "Pelanggan",
      orderNumber: order.orderNumber ?? ""
    }).catch((err) => console.error("Gagal kirim notifikasi picked_up", err))
  }

  if (input.status === "arrived_destination") {
    sendArrivedDestinationOrderNotification({
      customerPhone: order.customerPhone ?? "",
      customerName: order.customerName ?? "Pelanggan",
      orderNumber: order.orderNumber ?? ""
    }).catch((err) => console.error("Gagal kirim notifikasi arrived", err))
  }

  if (input.status === "completed") {
    sendCompletedOrderNotification({
      customerPhone: order.customerPhone ?? "",
      customerName: order.customerName ?? "Pelanggan",
      orderNumber: order.orderNumber ?? ""
    }).catch((err) => console.error("Gagal kirim notifikasi completed", err))
  }

  return order
}

export async function updateOrderPaymentStatus(
  orderId: string,
  input: { paymentStatus: PaymentStatus }
) {
  const db = getDb()
  const data: Record<string, unknown> = { paymentStatus: input.paymentStatus }

  if (input.paymentStatus === "paid") {
    data.paidAt = new Date()
  } else {
    data.paidAt = null
  }

  const order = await db.ablOrder.update({
    where: { id: orderId },
    data,
    select: { id: true, status: true, paymentStatus: true, paidAt: true, partnerId: true, orderNumber: true }
  })

  const note =
    input.paymentStatus === "paid"
      ? "Pembayaran diverifikasi admin"
      : input.paymentStatus === "waiting_verification"
        ? "Menunggu verifikasi pembayaran admin"
        : "Pembayaran belum diterima"

  await db.ablOrderStatusHistory.create({
    data: { orderId: order.id, status: order.status, note }
  })

  if (input.paymentStatus === "paid" && order.partnerId) {
    sendPaidOrderNotificationToPartner({
      partnerId: order.partnerId,
      orderNumber: order.orderNumber ?? ""
    }).catch((err) => console.error("Gagal kirim notifikasi paid ke mitra", err))
  }

  return order
}

export async function attachOrderPaymentProof(
  patientUserId: string,
  orderId: string,
  input: { paymentProofUrl: string }
) {
  const db = getDb()
  const submittedAt = new Date()

  const order = await db.ablOrder.update({
    where: { id: orderId, patientUserId },
    data: {
      paymentProofUrl: input.paymentProofUrl,
      paymentSubmittedAt: submittedAt,
      paymentStatus: "waiting_verification"
    },
    select: { id: true, status: true }
  })

  await db.ablOrderStatusHistory.create({
    data: {
      orderId: order.id,
      status: order.status,
      note: "Pasien mengunggah bukti transfer dan menunggu verifikasi admin"
    }
  })

  return order
}

export async function isPhoneAvailable(phone: string, excludeUserId?: string) {
  const db = getDb()
  const normalizedPhone = phone.trim()
  if (!normalizedPhone) return { available: true }

  const existing = await db.ablProfile.findFirst({
    where: {
      phone: normalizedPhone,
      ...(excludeUserId ? { NOT: { id: excludeUserId } } : {})
    },
    select: { id: true }
  })

  return { available: !existing }
}
