import { getAppSessionProfile } from "../../utils/repositories"
import { getBearerToken, verifyAppSessionToken } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  try {
    const token = getBearerToken(event)
    const payload = verifyAppSessionToken(token)
    const sessionProfile = await getAppSessionProfile(payload.sub)

    if (!sessionProfile) {
      return {
        accessToken: null,
        session: {
          isAuthenticated: false,
          email: null,
          userId: null,
          loading: false
        },
        profile: null
      }
    }

    return {
      accessToken: token,
      session: {
        isAuthenticated: true,
        email: sessionProfile.user.email,
        userId: sessionProfile.user.id,
        loading: false
      },
      profile: sessionProfile.profile
    }
  } catch {
    return {
      accessToken: null,
      session: {
        isAuthenticated: false,
        email: null,
        userId: null,
        loading: false
      },
      profile: null
    }
  }
})
