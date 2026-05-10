import type { AppIconName } from "~/utils/icons"

export type ServiceType = "darurat" | "terjadwal" | "jenazah"
export type PaymentStatus = "unpaid" | "waiting_verification" | "paid"
export type OrderStatus =
  | "pending_confirmation"
  | "confirmed"
  | "assigned"
  | "en_route"
  | "picked_up"
  | "arrived_destination"
  | "completed"
  | "cancelled"

export interface ServiceOption {
  id: ServiceType
  title: string
  icon: AppIconName
  subtitle: string
  active?: boolean
}

export interface AmbulanceCard {
  id: string
  provider: string
  badge: string
  distance: string
  eta: string
  support: string
  price: string
  color: "mint" | "sand"
  area: string
  serviceType: ServiceType
}

export interface PartnerStat {
  label: string
  value: string
}

export interface RecentOrder {
  patient: string
  meta: string
  status: string
}

export interface PartnerDashboard {
  partnerId: string
  partnerName: string
  isActive: boolean
  verificationStatus?: "pending" | "approved" | "rejected"
  stats: PartnerStat[]
  newOrderAlert: string
  recentOrders: RecentOrder[]
}

export interface CreateOrderPayload {
  customerName: string
  customerPhone: string
  serviceType: ServiceType
  pickupAddress: string
  destinationAddress: string
  notes?: string
  selectedAmbulanceId?: string | null
}

export interface CreateOrderResult {
  orderId: string
  status: string
  source: "supabase" | "fallback"
  message: string
}

export interface AuthProfileForm {
  fullName: string
  phone: string
  email: string
}

export interface UserProfile {
  id: string
  fullName: string
  phone: string | null
  role: "patient" | "partner_admin" | "driver" | "operator" | "admin"
}

export interface AuthSessionState {
  isAuthenticated: boolean
  email: string | null
  userId: string | null
  loading: boolean
}

export interface OrderSummary {
  id: string
  orderNumber: string
  serviceType: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: string | null
  paidAt: string | null
  paymentProofUrl: string | null
  paymentSubmittedAt: string | null
  pickupAddress: string
  destinationAddress: string
  createdAt: string
}

export interface PartnerPriceInput {
  serviceType: ServiceType
  minAmount: number
  maxAmount: number
}

export interface AmbulanceUnitInput {
  unitCode: string
  serviceType: ServiceType
  supportLevel: string
  badgeLabel: string
  plateNumber: string
  baseArea: string
  cardColor: "mint" | "sand"
}

export interface AmbulanceUnitRecord extends AmbulanceUnitInput {
  id: string
  isActive: boolean
  isAvailable: boolean
}

export interface PartnerOnboardingPayload {
  ownerFullName: string
  ownerPhone: string
  organizationName: string
  legalName: string
  city: string
  operationalRadiusKm: number
  stnkUrl: string
  sioUrl: string
  fleetPhotoUrl: string
  priceRules: PartnerPriceInput[]
  initialUnit: AmbulanceUnitInput
}

export interface PartnerProfile {
  id: string
  ownerUserId: string | null
  name: string
  legalName: string | null
  city: string
  operationalRadiusKm: number
  isActive: boolean
  verificationStatus: "pending" | "approved" | "rejected"
  stnkUrl: string | null
  sioUrl: string | null
  fleetPhotoUrl: string | null
  priceRules: PartnerPriceInput[]
  units: AmbulanceUnitRecord[]
}

export interface PartnerMeResponse {
  profile: PartnerProfile | null
}

export interface PartnerReviewItem {
  id: string
  name: string
  legalName: string | null
  city: string
  verificationStatus: "pending" | "approved" | "rejected"
  isActive: boolean
  ownerName: string | null
  ownerPhone: string | null
  stnkUrl: string | null
  sioUrl: string | null
  fleetPhotoUrl: string | null
  bankName: string | null
  bankAccountNumber: string | null
  bankAccountHolder: string | null
  createdAt: string
}

export interface PartnerOrderItem {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string
  serviceType: ServiceType
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: string | null
  paidAt: string | null
  paymentProofUrl: string | null
  paymentSubmittedAt: string | null
  pickupAddress: string
  destinationAddress: string
  selectedUnitId: string | null
  createdAt: string
}

export interface AdminPaymentAccount {
  bankName: string | null
  bankAccountNumber: string | null
  bankAccountHolder: string | null
}
