import { updatePartnerVerification } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  const partnerId = getRouterParam(event, "partnerId")
  const body = await readBody<{
    status?: "pending" | "approved" | "rejected"
  }>(event)

  if (!partnerId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Partner ID tidak ditemukan."
    })
  }

  if (!body.status || !["pending", "approved", "rejected"].includes(body.status)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Status verifikasi tidak valid."
    })
  }

  return updatePartnerVerification(partnerId, {
    status: body.status,
    activate: body.status === "approved"
  })
})
