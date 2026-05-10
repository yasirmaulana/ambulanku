import type { CreateOrderPayload, ServiceType } from "~~/app/types/domain"
import { createOrder, upsertPatientProfile } from "../../utils/repositories"
import { getAuthenticatedAppUser } from "../../utils/supabase"

const validServiceTypes: ServiceType[] = ["darurat", "terjadwal", "jenazah"]

function assertString(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: `${field} wajib diisi.`
    })
  }
}

export default defineEventHandler(async (event) => {
  const body = await readBody<Partial<CreateOrderPayload>>(event)
  const auth = await getAuthenticatedAppUser(event)

  assertString(body.customerName, "Nama pemesan")
  assertString(body.customerPhone, "Nomor telepon")
  assertString(body.pickupAddress, "Lokasi jemput")
  assertString(body.destinationAddress, "Lokasi tujuan")

  if (!body.serviceType || !validServiceTypes.includes(body.serviceType)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Jenis layanan tidak valid."
    })
  }

  await upsertPatientProfile({
    id: auth.user.id,
    email: auth.user.email,
    fullName: auth.user.fullName,
    phone: auth.user.phone,
    toleratePhoneConflict: true
  })

  return createOrder({
    customerName: body.customerName.trim(),
    customerPhone: body.customerPhone.trim(),
    pickupAddress: body.pickupAddress.trim(),
    destinationAddress: body.destinationAddress.trim(),
    serviceType: body.serviceType,
    notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
    selectedAmbulanceId:
      typeof body.selectedAmbulanceId === "string"
        ? body.selectedAmbulanceId
        : null
  }, auth.user.id)
})
