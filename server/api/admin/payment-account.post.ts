import { updateAdminPaymentAccount } from "../../utils/repositories"
import { requireAppRole } from "../../utils/supabase"

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  const body = await readBody<{
    bankName?: string
    bankAccountNumber?: string
    bankAccountHolder?: string
  }>(event)

  if (!body.bankName?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nama bank admin wajib diisi."
    })
  }

  if (!body.bankAccountNumber?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nomor rekening admin wajib diisi."
    })
  }

  if (!body.bankAccountHolder?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nama pemilik rekening admin wajib diisi."
    })
  }

  return updateAdminPaymentAccount({
    bankName: body.bankName,
    bankAccountNumber: body.bankAccountNumber,
    bankAccountHolder: body.bankAccountHolder
  })
})
