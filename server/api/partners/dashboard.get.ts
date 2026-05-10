import { getPartnerByOwnerUserId, getPartnerDashboard } from "../../utils/repositories"
import { getAuthenticatedAppUser } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  let partnerId = typeof query.partnerId === "string" ? query.partnerId : undefined

  if (!partnerId) {
    const auth = await getAuthenticatedAppUser(event)
    const partner = await getPartnerByOwnerUserId(auth.user.id)
    partnerId = partner.profile?.id
  }

  if (!partnerId) {
    return {
      source: "supabase" as const,
      dashboard: {
        partnerId: "",
        partnerName: "Belum terdaftar",
        isActive: false,
        verificationStatus: "pending" as const,
        stats: [],
        newOrderAlert: "Lengkapi onboarding untuk menerima order.",
        recentOrders: []
      }
    }
  }

  return getPartnerDashboard(partnerId)
})
