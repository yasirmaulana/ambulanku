import { listOrdersForPartner } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

export default defineEventHandler(async (event) => {
  const auth = await requireAppRole(event, ["partner_admin", "admin"])

  return {
    items: await listOrdersForPartner(auth.user.id)
  }
})
