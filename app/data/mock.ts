import type { ServiceOption } from "~/types/domain"

export const serviceOptions: ServiceOption[] = [
  {
    id: "darurat",
    title: "Darurat",
    icon: "emergency",
    subtitle: "Respon cepat untuk kondisi mendesak",
    active: true
  },
  {
    id: "terjadwal",
    title: "Terjadwal",
    icon: "booking",
    subtitle: "Booking antar jemput pasien"
  },
  {
    id: "jenazah",
    title: "Jenazah",
    icon: "hearse",
    subtitle: "Transportasi dan layanan kedukaan"
  }
]
