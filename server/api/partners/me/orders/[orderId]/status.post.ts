import { updatePartnerOrderStatus } from "../../../../../utils/repositories"
import { requireAppRole } from "../../../../../utils/supabase"

const validStatuses = [
  "confirmed",
  "assigned",
  "en_route",
  "picked_up",
  "arrived_destination",
  "completed",
  "cancelled"
] as const

export default defineEventHandler(async (event) => {
  const auth = await requireAppRole(event, ["partner_admin", "admin"])
  const orderId = getRouterParam(event, "orderId")
  const body = await readBody<{
    status?: (typeof validStatuses)[number]
    note?: string
    selectedUnitId?: string | null
  }>(event)

  if (!orderId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Order ID tidak ditemukan."
    })
  }

  if (!body.status || !validStatuses.includes(body.status)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Status order tidak valid."
    })
  }

  return updatePartnerOrderStatus(auth.user.id, orderId, {
    status: body.status,
    note: typeof body.note === "string" ? body.note.trim() : null,
    selectedUnitId:
      typeof body.selectedUnitId === "string" ? body.selectedUnitId : null
  })
})
