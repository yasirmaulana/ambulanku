import type { PaymentStatus } from "~~/app/types/domain"
import { updateOrderPaymentStatus } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

const validPaymentStatuses: PaymentStatus[] = [
  "unpaid",
  "waiting_verification",
  "paid"
]

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  const orderId = getRouterParam(event, "orderId")
  const body = await readBody<{
    paymentStatus?: PaymentStatus
  }>(event)

  if (!orderId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Order ID tidak ditemukan."
    })
  }

  if (!body.paymentStatus || !validPaymentStatuses.includes(body.paymentStatus)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Status pembayaran tidak valid."
    })
  }

  return updateOrderPaymentStatus(orderId, {
    paymentStatus: body.paymentStatus
  })
})
