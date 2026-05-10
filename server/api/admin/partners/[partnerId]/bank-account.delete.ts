import { clearPartnerBankAccount } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  const partnerId = getRouterParam(event, "partnerId")

  if (!partnerId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Partner ID tidak ditemukan."
    })
  }

  return clearPartnerBankAccount(partnerId)
})
