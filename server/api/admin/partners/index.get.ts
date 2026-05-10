import { listPartnersForAdminReview } from "../../../utils/repositories"
import { requireAppRole } from "../../../utils/supabase"

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  return {
    items: await listPartnersForAdminReview()
  }
})
