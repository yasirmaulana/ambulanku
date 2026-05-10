import type { AmbulanceUnitInput, ServiceType } from "~~/app/types/domain"
import { createPartnerUnit } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

const validServiceTypes: ServiceType[] = ["darurat", "terjadwal", "jenazah"]
const validCardColors = ["mint", "sand"] as const

function assertString(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: `${field} wajib diisi.`
    })
  }
}

export default defineEventHandler(async (event) => {
  const auth = await requireAppRole(event, ["partner_admin", "admin"])
  const body = await readBody<Partial<AmbulanceUnitInput>>(event)

  assertString(body.unitCode, "Kode unit")
  assertString(body.supportLevel, "Level dukungan")
  assertString(body.baseArea, "Area dasar")

  if (!body.serviceType || !validServiceTypes.includes(body.serviceType)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Jenis layanan armada tidak valid."
    })
  }

  const cardColor = validCardColors.includes(body.cardColor as "mint" | "sand")
    ? body.cardColor
    : "mint"

  return createPartnerUnit(auth.user.id, {
    unitCode: body.unitCode.trim(),
    serviceType: body.serviceType,
    supportLevel: body.supportLevel.trim(),
    badgeLabel: typeof body.badgeLabel === "string" ? body.badgeLabel.trim() : "",
    plateNumber: typeof body.plateNumber === "string" ? body.plateNumber.trim() : "",
    baseArea: body.baseArea.trim(),
    cardColor
  })
})
