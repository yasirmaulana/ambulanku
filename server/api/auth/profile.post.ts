import { upsertPatientProfile } from "../../utils/repositories"
import { getAuthenticatedAppUser } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  const auth = await getAuthenticatedAppUser(event)
  const body = await readBody<{
    fullName?: string
    phone?: string
  }>(event)

  return upsertPatientProfile({
    id: auth.user.id,
    email: auth.user.email,
    fullName: body.fullName ?? auth.user.fullName,
    phone: body.phone ?? auth.user.phone
  })
})
