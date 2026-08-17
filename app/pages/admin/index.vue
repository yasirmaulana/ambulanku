<script setup lang="ts">
import type {
  AdminPaymentAccount,
  OrderStatus,
  PartnerOrderItem,
  PartnerReviewItem,
  PaymentStatus
} from "~/types/domain"
import type { AppIconName } from "~/utils/icons"
import { formatOrderStatus } from "~/utils/order-status"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Admin", icon: "admin", to: "/admin" },
  { label: "Mitra", icon: "partner", to: "/mitra" },
  { label: "Akun", icon: "account", to: "/auth" }
]

const partners = ref<PartnerReviewItem[]>([])
const orders = ref<PartnerOrderItem[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const message = ref("")
const selectedPartnerId = ref<string | null>(null)
const showAdminPaymentAccount = ref(false)
const showPartnerVerification = ref(false)
const showRecentOrders = ref(false)
const bankAccountSaving = ref(false)
const bankAccountDeleting = ref(false)
const adminPaymentSaving = ref(false)
const paymentActionState = reactive<Record<string, boolean>>({})
const bankAccountForm = reactive({
  bankName: "",
  bankAccountNumber: "",
  bankAccountHolder: ""
})
const adminPaymentForm = reactive<Required<AdminPaymentAccount>>({
  bankName: "",
  bankAccountNumber: "",
  bankAccountHolder: ""
})
const activeOrderStatusFilter = ref<"all" | OrderStatus>("all")

const selectedPartner = computed(() =>
  partners.value.find((partner) => partner.id === selectedPartnerId.value) ?? null
)
const orderStatusFilters: Array<{ value: "all" | OrderStatus; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "assigned", label: "Assigned" },
  { value: "en_route", label: "Berangkat" },
  { value: "picked_up", label: "Dijemput" },
  { value: "arrived_destination", label: "Sampai tujuan" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Batal" }
]
const filteredOrders = computed(() =>
  activeOrderStatusFilter.value === "all"
    ? orders.value
    : orders.value.filter((order) => order.status === activeOrderStatusFilter.value)
)
const orderStatusSummary = computed(() => [
  {
    label: "Assigned",
    value: orders.value.filter((order) => order.status === "assigned").length,
    badgeClass: "badge-warning"
  },
  {
    label: "Berangkat",
    value: orders.value.filter((order) => order.status === "en_route").length,
    badgeClass: "badge-info"
  },
  {
    label: "Dijemput",
    value: orders.value.filter((order) => order.status === "picked_up").length,
    badgeClass: "badge-info"
  },
  {
    label: "Sampai tujuan",
    value: orders.value.filter((order) => order.status === "arrived_destination").length,
    badgeClass: "badge-success"
  }
])

function isPdfDocument(url: string | null) {
  if (!url) {
    return false
  }

  return url.toLowerCase().includes(".pdf")
}

function formatVerificationStatus(
  status: PartnerReviewItem["verificationStatus"]
) {
  if (status === "approved") {
    return "Terverifikasi"
  }

  if (status === "rejected") {
    return "Ditolak"
  }

  return "Menunggu review"
}

function verificationBadgeClass(status: PartnerReviewItem["verificationStatus"]) {
  if (status === "approved") return "badge-success"
  if (status === "rejected") return "badge-error"
  return "badge-warning"
}

function formatPaymentStatus(status: PaymentStatus) {
  if (status === "paid") {
    return "Lunas"
  }

  if (status === "waiting_verification") {
    return "Verifikasi bayar"
  }

  return "Belum bayar"
}

function paymentBadgeClass(status: PaymentStatus) {
  if (status === "paid") return "badge-info"
  if (status === "waiting_verification") return "badge-warning"
  return "bg-gray-100 text-gray-700"
}

function orderStatusBadgeClass(status: OrderStatus) {
  switch (status) {
    case "assigned":
      return "badge-warning"
    case "en_route":
    case "picked_up":
      return "badge-info"
    case "arrived_destination":
    case "completed":
      return "badge-success"
    case "cancelled":
      return "badge-error"
    default:
      return "bg-gray-100 text-gray-700"
  }
}

function orderProgressWidth(status: OrderStatus) {
  const map: Record<string, string> = {
    assigned: "28%",
    en_route: "48%",
    picked_up: "68%",
    arrived_destination: "86%",
    completed: "100%",
    cancelled: "100%"
  }
  return map[status] ?? "16%"
}

function openPartnerReview(partnerId: string) {
  selectedPartnerId.value = partnerId
  message.value = ""
  error.value = null
}

function closePartnerReview() {
  selectedPartnerId.value = null
}

function syncBankAccountForm() {
  bankAccountForm.bankName = selectedPartner.value?.bankName ?? ""
  bankAccountForm.bankAccountNumber = selectedPartner.value?.bankAccountNumber ?? ""
  bankAccountForm.bankAccountHolder = selectedPartner.value?.bankAccountHolder ?? ""
}

async function loadAdminData() {
  if (!accessToken.value) {
    loading.value = false
    return
  }

  loading.value = true
  error.value = null

  try {
    const [partnersResponse, ordersResponse, adminPaymentResponse] = await Promise.all([
      $fetch<{ items: PartnerReviewItem[] }>("/api/admin/partners", {
        headers: { Authorization: `Bearer ${accessToken.value}` }
      }),
      $fetch<{ items: PartnerOrderItem[] }>("/api/admin/orders", {
        headers: { Authorization: `Bearer ${accessToken.value}` }
      }),
      $fetch<{ item: AdminPaymentAccount }>("/api/admin/payment-account", {
        headers: { Authorization: `Bearer ${accessToken.value}` }
      })
    ])

    partners.value = partnersResponse.items
    orders.value = ordersResponse.items
    adminPaymentForm.bankName = adminPaymentResponse.item.bankName ?? ""
    adminPaymentForm.bankAccountNumber = adminPaymentResponse.item.bankAccountNumber ?? ""
    adminPaymentForm.bankAccountHolder = adminPaymentResponse.item.bankAccountHolder ?? ""
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal memuat panel admin."
  } finally {
    loading.value = false
  }
}

async function reviewPartner(partnerId: string, status: "approved" | "rejected") {
  if (!accessToken.value) {
    return
  }

  message.value = ""

  try {
    await $fetch(`/api/admin/partners/${partnerId}/verification`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken.value}` },
      body: { status }
    })

    message.value = `Status mitra berhasil diubah menjadi ${status}.`
    closePartnerReview()
    await loadAdminData()
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal memperbarui verifikasi."
  }
}

async function updatePaymentStatus(orderId: string, paymentStatus: PaymentStatus) {
  if (!accessToken.value) {
    return
  }

  paymentActionState[orderId] = true
  message.value = ""
  error.value = null

  try {
    await $fetch(`/api/admin/orders/${orderId}/payment-status`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken.value}` },
      body: { paymentStatus }
    })

    message.value = "Status pembayaran order berhasil diperbarui."
    await loadAdminData()
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : "Gagal memperbarui status pembayaran."
  } finally {
    paymentActionState[orderId] = false
  }
}

async function saveAdminPaymentAccount() {
  if (!accessToken.value) {
    return
  }

  adminPaymentSaving.value = true
  message.value = ""
  error.value = null

  try {
    await $fetch("/api/admin/payment-account", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken.value}` },
      body: {
        bankName: adminPaymentForm.bankName,
        bankAccountNumber: adminPaymentForm.bankAccountNumber,
        bankAccountHolder: adminPaymentForm.bankAccountHolder
      }
    })

    message.value = "Rekening admin berhasil disimpan."
    await loadAdminData()
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal menyimpan rekening admin."
  } finally {
    adminPaymentSaving.value = false
  }
}

async function saveBankAccount() {
  if (!accessToken.value || !selectedPartner.value) {
    return
  }

  bankAccountSaving.value = true
  message.value = ""
  error.value = null

  try {
    await $fetch(`/api/admin/partners/${selectedPartner.value.id}/bank-account`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken.value}` },
      body: {
        bankName: bankAccountForm.bankName,
        bankAccountNumber: bankAccountForm.bankAccountNumber,
        bankAccountHolder: bankAccountForm.bankAccountHolder
      }
    })

    message.value = "Rekening mitra berhasil disimpan."
    const currentPartnerId = selectedPartner.value.id
    await loadAdminData()
    selectedPartnerId.value = currentPartnerId
    syncBankAccountForm()
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal menyimpan rekening mitra."
  } finally {
    bankAccountSaving.value = false
  }
}

async function deleteBankAccount() {
  if (!accessToken.value || !selectedPartner.value) {
    return
  }

  bankAccountDeleting.value = true
  message.value = ""
  error.value = null

  try {
    await $fetch(`/api/admin/partners/${selectedPartner.value.id}/bank-account`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken.value}` }
    })

    message.value = "Rekening mitra berhasil dihapus."
    const currentPartnerId = selectedPartner.value.id
    await loadAdminData()
    selectedPartnerId.value = currentPartnerId
    syncBankAccountForm()
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal menghapus rekening mitra."
  } finally {
    bankAccountDeleting.value = false
  }
}

watch(selectedPartner, () => {
  syncBankAccountForm()
})

onMounted(async () => {
  await initAuth()
  await loadAdminData()
})
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_20%_10%,rgba(250,188,63,0.14),transparent_26%),linear-gradient(180deg,#fffbf2_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Panel admin"
      subtitle="Verifikasi mitra · monitoring order"
      back-to="/"
      action-to="/mitra"
      action-label="Mitra"
      action-icon="external"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <template v-if="!session.isAuthenticated">
          <section class="surface-card border-white/70 bg-white/90 p-5 backdrop-blur min-[460px]:p-6">
            <p class="section-label">Login admin diperlukan</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              Masuk dulu untuk membuka panel operasional.
            </h2>
            <NuxtLink
              class="btn-primary-lg mt-4 inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)]"
              to="/auth"
            >
              Masuk ke akun
            </NuxtLink>
          </section>
        </template>

        <template v-else-if="profile?.role !== 'admin' && profile?.role !== 'operator'">
          <section class="surface-card border-white/70 bg-white/90 p-5 backdrop-blur min-[460px]:p-6">
            <p class="section-label">Akses terbatas</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              Akun ini belum memiliki role admin/operator.
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              Ubah role user di tabel `profiles` menjadi `admin` atau `operator` agar panel ini bisa digunakan.
            </p>
          </section>
        </template>

        <template v-else-if="loading">
          <p class="text-sm text-gray-500">Memuat panel admin...</p>
        </template>

        <template v-else>
          <p v-if="message" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">{{ message }}</p>
          <p v-if="error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm text-error-700">{{ error }}</p>

          <!-- Rekening admin -->
          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="section-label">Rekening admin</p>
              <button
                class="pill badge-info cursor-pointer"
                type="button"
                @click="showAdminPaymentAccount = !showAdminPaymentAccount"
              >
                {{ showAdminPaymentAccount ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showAdminPaymentAccount" class="text-sm leading-6 text-gray-500">
              Form rekening admin disembunyikan. Klik <strong>Tampilkan</strong> untuk membuka tujuan transfer pasien.
            </p>

            <form v-else class="grid gap-3" @submit.prevent="saveAdminPaymentAccount">
              <label class="grid gap-2 label-text">
                <span>Nama bank</span>
                <input v-model="adminPaymentForm.bankName" class="input-field" type="text" placeholder="BCA" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Nomor rekening</span>
                <input v-model="adminPaymentForm.bankAccountNumber" class="input-field" type="text" placeholder="1234567890" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Nama pemilik rekening</span>
                <input v-model="adminPaymentForm.bankAccountHolder" class="input-field" type="text" placeholder="PT AmbulansKu Indonesia" required>
              </label>
              <button
                class="btn-primary inline-flex items-center justify-center !rounded-2xl disabled:opacity-70"
                :disabled="adminPaymentSaving"
              >
                {{ adminPaymentSaving ? "Menyimpan..." : "Simpan rekening admin" }}
              </button>
            </form>
          </section>

          <!-- Verifikasi mitra -->
          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="section-label">Verifikasi mitra</p>
              <button
                class="pill badge-info cursor-pointer"
                type="button"
                @click="showPartnerVerification = !showPartnerVerification"
              >
                {{ showPartnerVerification ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showPartnerVerification" class="text-sm leading-6 text-gray-500">
              Daftar verifikasi mitra disembunyikan. Klik <strong>Tampilkan</strong> untuk membuka {{ partners.length }} akun.
            </p>

            <div v-else class="grid gap-3">
              <button
                v-for="partner in partners"
                :key="partner.id"
                class="grid gap-2 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 text-left transition hover:border-gray-300 hover:bg-white"
                :class="selectedPartnerId === partner.id ? 'border-brand-400 bg-brand-400/5' : ''"
                type="button"
                @click="openPartnerReview(partner.id)"
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <strong class="text-sm font-extrabold text-gray-900">{{ partner.name }}</strong>
                    <p class="m-0 text-sm text-gray-500">{{ partner.city }} · {{ partner.ownerName || "PIC belum ada" }}</p>
                  </div>
                  <span class="pill" :class="verificationBadgeClass(partner.verificationStatus)">
                    {{ formatVerificationStatus(partner.verificationStatus) }}
                  </span>
                </div>
                <p class="m-0 text-sm leading-6 text-gray-600">
                  Klik untuk lihat detail mitra dan dokumen sebelum ambil keputusan review.
                </p>
              </button>
            </div>

            <section
              v-if="showPartnerVerification && selectedPartner"
              class="mt-4 grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/80 p-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="section-label">Detail review</p>
                  <h3 class="mt-2 text-lg font-extrabold tracking-[-0.02em] text-gray-900">{{ selectedPartner.name }}</h3>
                  <p class="m-0 mt-1 text-sm text-gray-500">
                    {{ selectedPartner.city }} · {{ selectedPartner.legalName || "Legal name belum diisi" }}
                  </p>
                </div>
                <button
                  class="btn-secondary inline-flex items-center justify-center !rounded-xl !px-3 !py-2 !text-sm"
                  type="button"
                  @click="closePartnerReview()"
                >
                  Tutup
                </button>
              </div>

              <div class="grid gap-4 rounded-2xl bg-white/80 p-4">
                <div>
                  <p class="section-label">PIC mitra</p>
                  <p class="mt-2 text-sm text-gray-700">{{ selectedPartner.ownerName || "Nama PIC belum ada" }}</p>
                  <p class="mt-1 text-sm text-gray-500">{{ selectedPartner.ownerPhone || "Nomor PIC belum ada" }}</p>
                </div>

                <form class="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4" @submit.prevent="saveBankAccount">
                  <div>
                    <p class="section-label">Rekening mitra</p>
                    <p class="mt-2 text-sm text-gray-500">
                      Simpan rekening aktif yang akan dipakai untuk instruksi transfer pelanggan.
                    </p>
                  </div>
                  <label class="grid gap-2 label-text">
                    <span>Nama bank</span>
                    <input v-model="bankAccountForm.bankName" class="input-field" type="text" placeholder="BCA" required>
                  </label>
                  <label class="grid gap-2 label-text">
                    <span>Nomor rekening</span>
                    <input v-model="bankAccountForm.bankAccountNumber" class="input-field" type="text" placeholder="1234567890" required>
                  </label>
                  <label class="grid gap-2 label-text">
                    <span>Nama pemilik rekening</span>
                    <input v-model="bankAccountForm.bankAccountHolder" class="input-field" type="text" placeholder="PT Ambulans Sejahtera" required>
                  </label>
                  <div class="grid grid-cols-2 gap-3">
                    <button
                      class="btn-secondary inline-flex items-center justify-center !rounded-2xl disabled:opacity-70"
                      type="button"
                      :disabled="bankAccountDeleting"
                      @click="deleteBankAccount()"
                    >
                      {{ bankAccountDeleting ? "Menghapus..." : "Hapus rekening" }}
                    </button>
                    <button
                      class="btn-primary inline-flex items-center justify-center !rounded-2xl disabled:opacity-70"
                    >
                      {{ bankAccountSaving ? "Menyimpan..." : "Simpan rekening" }}
                    </button>
                  </div>
                </form>

                <div>
                  <p class="section-label">Dokumen</p>
                  <div class="mt-3 grid gap-3">
                    <div v-for="doc in [
                      { label: 'STNK', url: selectedPartner.stnkUrl },
                      { label: 'SIO', url: selectedPartner.sioUrl },
                      { label: 'Foto Armada', url: selectedPartner.fleetPhotoUrl }
                    ]" :key="doc.label" class="grid gap-2 rounded-2xl border border-gray-200 bg-white p-3">
                      <div class="flex items-center justify-between gap-3">
                        <strong class="text-sm text-gray-900">{{ doc.label }}</strong>
                        <a
                          v-if="doc.url"
                          class="text-sm font-bold text-blue-600"
                          :href="doc.url"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Buka tab baru
                        </a>
                        <span v-else class="text-sm text-gray-400">belum ada</span>
                      </div>
                      <iframe
                        v-if="doc.url && isPdfDocument(doc.url)"
                        :src="doc.url"
                        class="h-72 w-full rounded-2xl border border-gray-200"
                        :title="`Preview ${doc.label}`"
                      />
                      <img
                        v-else-if="doc.url"
                        :src="doc.url"
                        :alt="`Preview ${doc.label}`"
                        class="h-72 w-full rounded-2xl object-cover"
                      >
                    </div>
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <button
                  class="btn-secondary inline-flex items-center justify-center !rounded-2xl"
                  type="button"
                  @click="reviewPartner(selectedPartner.id, 'rejected')"
                >
                  Tolak mitra
                </button>
                <button
                  class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)]"
                  type="button"
                  @click="reviewPartner(selectedPartner.id, 'approved')"
                >
                  Approve mitra
                </button>
              </div>
            </section>
          </section>

          <!-- Monitoring order -->
          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="section-label">Monitoring operasional order</p>
              <button
                class="pill badge-info cursor-pointer"
                type="button"
                @click="showRecentOrders = !showRecentOrders"
              >
                {{ showRecentOrders ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showRecentOrders" class="text-sm leading-6 text-gray-500">
              Monitoring order disembunyikan. Klik <strong>Tampilkan</strong> untuk membuka {{ orders.length }} order.
            </p>

            <template v-else>
              <div class="mb-4 grid grid-cols-2 gap-3">
                <article
                  v-for="item in orderStatusSummary"
                  :key="item.label"
                  class="pill rounded-[20px] border px-4 py-3"
                  :class="item.badgeClass"
                >
                  <p class="m-0 text-xs font-extrabold uppercase tracking-[0.18em]">{{ item.label }}</p>
                  <strong class="mt-2 block text-[1.8rem] font-extrabold leading-none">{{ item.value }}</strong>
                </article>
              </div>

              <div class="mb-4 flex flex-wrap gap-2">
                <button
                  v-for="filter in orderStatusFilters"
                  :key="filter.value"
                  class="inline-flex items-center rounded-full px-3 py-2 text-xs font-bold transition"
                  :class="
                    activeOrderStatusFilter === filter.value
                      ? 'bg-gray-900 text-white'
                      : 'border border-gray-200 bg-white text-gray-600'
                  "
                  type="button"
                  @click="activeOrderStatusFilter = filter.value"
                >
                  {{ filter.label }}
                </button>
              </div>

              <article
                v-for="order in filteredOrders"
                :key="order.id"
                class="mb-3 grid gap-3 rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-3 last:mb-0"
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <strong class="text-sm font-extrabold text-gray-900">{{ order.orderNumber }}</strong>
                    <p class="m-0 text-sm text-gray-500">{{ order.customerName }} · {{ order.serviceType }} · {{ formatOrderStatus(order.status as OrderStatus) }}</p>
                    <p class="m-0 mt-1 text-sm text-gray-500">{{ order.pickupAddress }} → {{ order.destinationAddress }}</p>
                  </div>
                  <div class="flex flex-col items-end gap-2">
                    <span class="pill" :class="orderStatusBadgeClass(order.status as OrderStatus)">
                      {{ formatOrderStatus(order.status as OrderStatus) }}
                    </span>
                    <span class="pill badge-warning">{{ order.selectedUnitId ? "Assigned" : "Open" }}</span>
                  </div>
                </div>

                <div class="grid gap-2 rounded-2xl bg-gray-100/80 px-4 py-3 text-sm text-gray-600">
                  <div class="flex items-center justify-between gap-3">
                    <span>Workflow lapangan</span>
                    <strong class="text-gray-900">{{ formatOrderStatus(order.status as OrderStatus) }}</strong>
                  </div>
                  <div class="h-2 overflow-hidden rounded-full bg-gray-200">
                    <div
                      class="h-full rounded-full bg-gradient-to-r from-brand-400 via-blue-500 to-success-500"
                      :style="{ width: orderProgressWidth(order.status as OrderStatus) }"
                    />
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <span class="pill" :class="paymentBadgeClass(order.paymentStatus)">
                    {{ formatPaymentStatus(order.paymentStatus) }}
                  </span>
                  <span v-if="order.paidAt" class="text-xs text-gray-400">Paid at {{ order.paidAt }}</span>
                </div>

                <div
                  v-if="order.paymentProofUrl"
                  class="grid gap-2 rounded-2xl border border-gray-200 bg-white p-3"
                >
                  <div class="flex items-center justify-between gap-3">
                    <strong class="text-sm text-gray-900">Bukti transfer</strong>
                    <a
                      class="text-sm font-bold text-blue-600"
                      :href="order.paymentProofUrl"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka tab baru
                    </a>
                  </div>
                  <p v-if="order.paymentSubmittedAt" class="m-0 text-xs text-gray-500">
                    Dikirim pada {{ order.paymentSubmittedAt }}
                  </p>
                  <iframe
                    v-if="isPdfDocument(order.paymentProofUrl)"
                    :src="order.paymentProofUrl"
                    class="h-72 w-full rounded-2xl border border-gray-200"
                    title="Preview bukti transfer"
                  />
                  <img
                    v-else
                    :src="order.paymentProofUrl"
                    alt="Preview bukti transfer"
                    class="h-72 w-full rounded-2xl object-cover"
                  >
                </div>
                <p v-else class="text-sm text-gray-500">
                  Bukti transfer belum diunggah pasien.
                </p>

                <div class="grid grid-cols-3 gap-2">
                  <button
                    class="btn-secondary inline-flex items-center justify-center !rounded-2xl !px-3 !py-2 !text-xs disabled:opacity-70"
                    :disabled="paymentActionState[order.id]"
                    type="button"
                    @click="updatePaymentStatus(order.id, 'unpaid')"
                  >
                    Belum bayar
                  </button>
                  <button
                    class="inline-flex items-center justify-center rounded-2xl border border-warning-200 bg-warning-50 px-3 py-2 text-xs font-bold text-warning-700 disabled:opacity-70"
                    :disabled="paymentActionState[order.id]"
                    type="button"
                    @click="updatePaymentStatus(order.id, 'waiting_verification')"
                  >
                    Tunggu verif
                  </button>
                  <button
                    class="inline-flex items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-70"
                    :disabled="paymentActionState[order.id]"
                    type="button"
                    @click="updatePaymentStatus(order.id, 'paid')"
                  >
                    Tandai lunas
                  </button>
                </div>
              </article>

              <p v-if="!filteredOrders.length" class="text-sm leading-6 text-gray-500">
                Tidak ada order untuk filter status ini.
              </p>
            </template>
          </section>
        </template>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
