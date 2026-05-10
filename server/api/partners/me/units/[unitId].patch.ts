import type { AmbulanceUnitInput, ServiceType } from "~~/app/types/domain"
import { updatePartnerUnit } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

const validServiceTypes: ServiceType[] = ["darurat", "terjadwal", "jenazah"]

export default defineEventHandler(async (event) => {
  const auth = await requireAppRole(event, ["partner_admin", "admin"])
  const unitId = getRouterParam(event, "unitId")
  const body = await readBody<
    Partial<AmbulanceUnitInput> & {
      isActive?: boolean
      isAvailable?: boolean
    }
  >(event)

  if (!unitId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Unit ID tidak ditemukan."
    })
  }

  if (body.serviceType && !validServiceTypes.includes(body.serviceType)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Jenis layanan armada tidak valid."
    })
  }

  return updatePartnerUnit(auth.user.id, unitId, body)
})
