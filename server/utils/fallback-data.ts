import type {
  AmbulanceCard,
  CreateOrderPayload,
  CreateOrderResult,
  PartnerDashboard,
  ServiceOption
} from "~~/app/types/domain"

export const serviceOptions: ServiceOption[] = [
  {
    id: "darurat",
    title: "Darurat",
    icon: "✦",
    subtitle: "Respon cepat untuk kondisi mendesak",
    active: true
  },
  {
    id: "terjadwal",
    title: "Terjadwal",
    icon: "🗓",
    subtitle: "Booking antar jemput pasien"
  },
  {
    id: "jenazah",
    title: "Jenazah",
    icon: "◼",
    subtitle: "Transportasi dan layanan kedukaan"
  }
]

export const fallbackAmbulances: AmbulanceCard[] = [
  {
    id: "unit-yssm-01",
    provider: "Yayasan Sehat Mandiri",
    badge: "Terdekat",
    distance: "1.2 km",
    eta: "8 menit",
    support: "Basic life support",
    price: "Estimasi maks. Rp 400.000",
    color: "mint",
    area: "Depok",
    serviceType: "darurat"
  },
  {
    id: "unit-pmi-icu-02",
    provider: "PMI Kota Depok",
    badge: "ICU Mobile",
    distance: "2.8 km",
    eta: "14 menit",
    support: "Advanced support",
    price: "Estimasi maks. Rp 700.000",
    color: "sand",
    area: "Depok",
    serviceType: "darurat"
  }
]

export const fallbackPartnerDashboard: PartnerDashboard = {
  partnerId: "partner-yssm",
  partnerName: "Yayasan Sehat Mandiri",
  isActive: true,
  stats: [
    { label: "Order bulan ini", value: "12" },
    { label: "Pendapatan bersih", value: "Rp 3,2jt" },
    { label: "Armada aktif", value: "2" },
    { label: "Rating rata-rata", value: "4,8" }
  ],
  newOrderAlert: "Jl. Margonda → RS Mitra Keluarga · Darurat",
  recentOrders: [
    {
      patient: "Budi Santoso",
      meta: "Hari ini 09:41 · Terjadwal",
      status: "Selesai"
    },
    {
      patient: "Siti Rahayu",
      meta: "Kemarin 14:22 · Darurat",
      status: "Selesai"
    },
    {
      patient: "Ahmad Fauzi",
      meta: "2 hari lalu · Jenazah",
      status: "Selesai"
    }
  ]
}

export function createFallbackOrder(
  payload: CreateOrderPayload
): CreateOrderResult {
  return {
    orderId: `demo-${crypto.randomUUID()}`,
    status: "pending_confirmation",
    source: "fallback",
    message: `Order demo untuk ${payload.customerName} berhasil dibuat. Sambungkan env Supabase untuk menyimpan data asli.`
  }
}
