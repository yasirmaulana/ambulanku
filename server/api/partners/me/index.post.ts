import type { PartnerOnboardingPayload } from "~~/app/types/domain"
import { upsertPartnerOnboarding } from "../../../utils/repositories"
import { getAuthenticatedAppUser } from "../../../utils/supabase"

function assertNumber(value: unknown, field: string) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw createError({
      statusCode: 400,
      statusMessage: `${field} harus berupa angka.`
    })
  }
}

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const body = await readBody<PartnerOnboardingPayload>(event)

  if (!body.ownerFullName?.trim()) {
    throw createError({ statusCode: 400, statusMessage: "Nama PIC wajib diisi." })
  }
  if (!body.ownerPhone?.trim()) {
    throw createError({ statusCode: 400, statusMessage: "No. HP PIC wajib diisi." })
  }
  if (!body.organizationName?.trim()) {
    throw createError({ statusCode: 400, statusMessage: "Nama organisasi wajib diisi." })
  }
  if (!body.city?.trim()) {
    throw createError({ statusCode: 400, statusMessage: "Kota operasional wajib diisi." })
  }
  assertNumber(body.operationalRadiusKm, "Radius operasional")

  if (!body.priceRules?.length) {
    throw createError({
      statusCode: 400,
      statusMessage: "Aturan harga minimal satu layanan wajib diisi."
    })
  }

  if (!body.initialUnit?.unitCode?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Kode armada awal wajib diisi."
    })
  }

  return upsertPartnerOnboarding(auth.user.id, body)
})
