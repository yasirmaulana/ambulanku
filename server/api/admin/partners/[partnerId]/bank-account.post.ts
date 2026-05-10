import { updatePartnerBankAccount } from "../../../../utils/repositories"
import { requireAppRole } from "../../../../utils/supabase"

export default defineEventHandler(async (event) => {
  await requireAppRole(event, ["admin", "operator"])

  const partnerId = getRouterParam(event, "partnerId")
  const body = await readBody<{
    bankName?: string
    bankAccountNumber?: string
    bankAccountHolder?: string
  }>(event)

  if (!partnerId) {
    throw createError({
      statusCode: 400,
      statusMessage: "Partner ID tidak ditemukan."
    })
  }

  if (!body.bankName?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nama bank wajib diisi."
    })
  }

  if (!body.bankAccountNumber?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nomor rekening wajib diisi."
    })
  }

  if (!body.bankAccountHolder?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: "Nama pemilik rekening wajib diisi."
    })
  }

  return updatePartnerBankAccount(partnerId, {
    bankName: body.bankName,
    bankAccountNumber: body.bankAccountNumber,
    bankAccountHolder: body.bankAccountHolder
  })
})
