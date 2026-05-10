import { clearAppSessionCookie } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  clearAppSessionCookie(event)

  return {
    status: "ok"
  }
})
