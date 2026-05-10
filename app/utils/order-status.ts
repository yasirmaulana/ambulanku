import type { OrderStatus } from "~/types/domain"

export function formatOrderStatus(status: OrderStatus | string) {
  switch (status) {
    case "pending_confirmation":
      return "Menunggu konfirmasi"
    case "confirmed":
      return "Terkonfirmasi"
    case "assigned":
      return "Unit ditugaskan"
    case "en_route":
      return "Berangkat"
    case "picked_up":
      return "Pasien dijemput"
    case "arrived_destination":
      return "Sampai tujuan"
    case "completed":
      return "Selesai"
    case "cancelled":
      return "Dibatalkan"
    case "arrived":
      return "Sampai tujuan"
    default:
      return status
  }
}
