import { listOrdersForPatient } from "../../utils/repositories"
import { getAuthenticatedAppUser } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)

  return listOrdersForPatient(auth.user.id)
})
