<script setup lang="ts">
import type {
  AdminPaymentAccount,
  OrderStatus,
  PartnerOrderItem,
  PartnerReviewItem,
  PaymentStatus
} from "~/types/domain"
import { formatOrderStatus } from "~/utils/order-status"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems = [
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
    tone: "amber"
  },
  {
    label: "Berangkat",
    value: orders.value.filter((order) => order.status === "en_route").length,
    tone: "blue"
  },
  {
    label: "Dijemput",
    value: orders.value.filter((order) => order.status === "picked_up").length,
    tone: "indigo"
  },
  {
    label: "Sampai tujuan",
    value: orders.value.filter((order) => order.status === "arrived_destination").length,
    tone: "emerald"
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

function formatPaymentStatus(status: PaymentStatus) {
  if (status === "paid") {
    return "Lunas"
  }

  if (status === "waiting_verification") {
    return "Verifikasi bayar"
  }

  return "Belum bayar"
}

function orderStatusBadgeClass(status: OrderStatus) {
  switch (status) {
    case "assigned":
      return "bg-amber-100 text-amber-700"
    case "en_route":
      return "bg-blue-100 text-blue-700"
    case "picked_up":
      return "bg-indigo-100 text-indigo-700"
    case "arrived_destination":
      return "bg-emerald-100 text-emerald-700"
    case "completed":
      return "bg-stone-900 text-white"
    case "cancelled":
      return "bg-rose-100 text-rose-700"
    case "confirmed":
      return "bg-sky-100 text-sky-700"
    default:
      return "bg-stone-200 text-stone-700"
  }
}

function summaryCardClass(tone: string) {
  if (tone === "blue") {
    return "border-blue-100 bg-blue-50/80 text-blue-700"
  }

  if (tone === "indigo") {
    return "border-indigo-100 bg-indigo-50/80 text-indigo-700"
  }

  if (tone === "emerald") {
    return "border-emerald-100 bg-emerald-50/80 text-emerald-700"
  }

  return "border-amber-100 bg-amber-50/80 text-amber-700"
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
        headers: {
          Authorization: `Bearer ${accessToken.value}`
        }
      }),
      $fetch<{ items: PartnerOrderItem[] }>("/api/admin/orders", {
        headers: {
          Authorization: `Bearer ${accessToken.value}`
        }
      }),
      $fetch<{ item: AdminPaymentAccount }>("/api/admin/payment-account", {
        headers: {
          Authorization: `Bearer ${accessToken.value}`
        }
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
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: {
        status
      }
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
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: {
        paymentStatus
      }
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
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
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
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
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
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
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
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_20%_10%,rgba(241,180,83,0.2),transparent_24%),linear-gradient(180deg,#fff8ef_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Panel admin"
      subtitle="Verifikasi mitra · monitoring order"
      back-to="/"
      action-to="/mitra"
      action-label="Mitra"
      action-icon="external"
    >
      <div class="grid gap-4 px-4 py-5">
        <template v-if="!session.isAuthenticated">
          <section class="rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Login admin diperlukan</p>
            <h2 class="mt-2 font-['Space_Grotesk'] text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-stone-900">Masuk dulu untuk membuka panel operasional.</h2>
            <NuxtLink class="mt-4 inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-rose-500 to-rose-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(234,77,71,0.28)]" to="/auth">Masuk ke akun</NuxtLink>
          </section>
        </template>

        <template v-else-if="profile?.role !== 'admin' && profile?.role !== 'operator'">
          <section class="rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Akses terbatas</p>
            <h2 class="mt-2 font-['Space_Grotesk'] text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-stone-900">Akun ini belum memiliki role admin/operator.</h2>
            <p class="mt-3 text-sm leading-6 text-stone-600">
              Ubah role user di tabel `profiles` menjadi `admin` atau `operator` agar panel ini bisa digunakan.
            </p>
          </section>
        </template>

        <template v-else-if="loading">
          <p class="info-text">Memuat panel admin...</p>
        </template>

        <template v-else>
          <p v-if="message" class="rounded-[20px] bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{{ message }}</p>
          <p v-if="error" class="rounded-[20px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{{ error }}</p>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Rekening admin</p>
              <button
                class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600"
                type="button"
                @click="showAdminPaymentAccount = !showAdminPaymentAccount"
              >
                {{ showAdminPaymentAccount ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showAdminPaymentAccount" class="text-sm leading-6 text-stone-500">
              Form rekening admin disembunyikan. Klik tombol <strong>Tampilkan</strong> untuk membuka tujuan transfer pasien.
            </p>

            <form v-else class="grid gap-3" @submit.prevent="saveAdminPaymentAccount">
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Nama bank</span>
                <input v-model="adminPaymentForm.bankName" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="BCA" required>
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Nomor rekening</span>
                <input v-model="adminPaymentForm.bankAccountNumber" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="1234567890" required>
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Nama pemilik rekening</span>
                <input v-model="adminPaymentForm.bankAccountHolder" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="PT AmbulansKu Indonesia" required>
              </label>
              <button class="inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-amber-500 to-amber-600 px-3 py-3 text-sm font-bold text-white shadow-[0_14px_24px_rgba(217,119,6,0.22)] disabled:opacity-70" :disabled="adminPaymentSaving">
                {{ adminPaymentSaving ? "Menyimpan..." : "Simpan rekening admin" }}
              </button>
            </form>
          </section>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Verifikasi mitra</p>
              <button
                class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600"
                type="button"
                @click="showPartnerVerification = !showPartnerVerification"
              >
                {{ showPartnerVerification ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showPartnerVerification" class="text-sm leading-6 text-stone-500">
              Daftar verifikasi mitra disembunyikan. Klik tombol <strong>Tampilkan</strong> untuk membuka {{ partners.length }} akun.
            </p>

            <div v-else class="grid gap-3">
              <button
                v-for="partner in partners"
                :key="partner.id"
                class="grid gap-3 rounded-[22px] border border-stone-200/80 bg-white/70 p-4 text-left transition hover:border-stone-300 hover:bg-white"
                :class="selectedPartnerId === partner.id ? 'border-amber-300 bg-amber-50/70' : ''"
                type="button"
                @click="openPartnerReview(partner.id)"
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <strong class="text-sm font-extrabold text-stone-900">{{ partner.name }}</strong>
                    <p class="m-0 text-sm text-stone-500">{{ partner.city }} · {{ partner.ownerName || "PIC belum ada" }}</p>
                  </div>
                  <span
                    class="inline-flex rounded-full px-3 py-1 text-xs font-bold"
                    :class="
                      partner.verificationStatus === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : partner.verificationStatus === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                    "
                  >
                    {{ formatVerificationStatus(partner.verificationStatus) }}
                  </span>
                </div>
                <p class="m-0 text-sm leading-6 text-stone-600">
                  Klik untuk lihat detail mitra dan dokumen sebelum ambil keputusan review.
                </p>
              </button>
            </div>

            <section
              v-if="showPartnerVerification && selectedPartner"
              class="mt-4 grid gap-4 rounded-[22px] border border-stone-200/90 bg-stone-50/90 p-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="m-0 text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Detail review</p>
                  <h3 class="mt-2 text-lg font-extrabold tracking-[-0.02em] text-stone-900">{{ selectedPartner.name }}</h3>
                  <p class="m-0 mt-1 text-sm text-stone-500">
                    {{ selectedPartner.city }} · {{ selectedPartner.legalName || "Legal name belum diisi" }}
                  </p>
                </div>
                <button
                  class="inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold text-stone-700"
                  type="button"
                  @click="closePartnerReview()"
                >
                  Tutup
                </button>
              </div>

              <div class="grid gap-3 rounded-[18px] bg-white/80 p-4">
                <div>
                  <p class="m-0 text-xs font-extrabold uppercase tracking-[0.18em] text-stone-500">PIC mitra</p>
                  <p class="m-0 mt-2 text-sm text-stone-700">{{ selectedPartner.ownerName || "Nama PIC belum ada" }}</p>
                  <p class="m-0 mt-1 text-sm text-stone-500">{{ selectedPartner.ownerPhone || "Nomor PIC belum ada" }}</p>
                </div>

                <form class="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4" @submit.prevent="saveBankAccount">
                  <div>
                    <p class="m-0 text-xs font-extrabold uppercase tracking-[0.18em] text-stone-500">Rekening mitra</p>
                    <p class="m-0 mt-2 text-sm text-stone-500">
                      Simpan rekening aktif yang akan dipakai untuk instruksi transfer pelanggan.
                    </p>
                  </div>
                  <label class="grid gap-2 text-sm font-bold text-stone-700">
                    <span>Nama bank</span>
                    <input v-model="bankAccountForm.bankName" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="BCA" required>
                  </label>
                  <label class="grid gap-2 text-sm font-bold text-stone-700">
                    <span>Nomor rekening</span>
                    <input v-model="bankAccountForm.bankAccountNumber" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="1234567890" required>
                  </label>
                  <label class="grid gap-2 text-sm font-bold text-stone-700">
                    <span>Nama pemilik rekening</span>
                    <input v-model="bankAccountForm.bankAccountHolder" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-amber-300" type="text" placeholder="PT Ambulans Sejahtera" required>
                  </label>
                  <div class="grid grid-cols-2 gap-3">
                    <button class="inline-flex items-center justify-center rounded-2xl border border-stone-200 bg-white px-3 py-3 text-sm font-bold text-stone-700 disabled:opacity-70" type="button" :disabled="bankAccountDeleting" @click="deleteBankAccount()">
                      {{ bankAccountDeleting ? "Menghapus..." : "Hapus rekening" }}
                    </button>
                    <button class="inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-amber-500 to-amber-600 px-3 py-3 text-sm font-bold text-white shadow-[0_14px_24px_rgba(217,119,6,0.22)] disabled:opacity-70" :disabled="bankAccountSaving">
                      {{ bankAccountSaving ? "Menyimpan..." : "Simpan rekening" }}
                    </button>
                  </div>
                </form>

                <div>
                  <p class="m-0 text-xs font-extrabold uppercase tracking-[0.18em] text-stone-500">Dokumen</p>
                  <div class="mt-2 grid gap-2">
                    <div class="grid gap-2 rounded-2xl border border-stone-200 bg-white p-3">
                      <div class="flex items-center justify-between gap-3">
                        <strong class="text-sm text-stone-900">STNK</strong>
                        <a
                          v-if="selectedPartner.stnkUrl"
                          class="text-sm font-bold text-blue-600"
                          :href="selectedPartner.stnkUrl"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Buka tab baru
                        </a>
                        <span v-else class="text-sm text-stone-400">belum ada</span>
                      </div>
                      <iframe
                        v-if="selectedPartner.stnkUrl && isPdfDocument(selectedPartner.stnkUrl)"
                        :src="selectedPartner.stnkUrl"
                        class="h-72 w-full rounded-2xl border border-stone-200"
                        title="Preview STNK"
                      />
                      <img
                        v-else-if="selectedPartner.stnkUrl"
                        :src="selectedPartner.stnkUrl"
                        alt="Preview STNK"
                        class="h-72 w-full rounded-2xl object-cover"
                      >
                    </div>

                    <div class="grid gap-2 rounded-2xl border border-stone-200 bg-white p-3">
                      <div class="flex items-center justify-between gap-3">
                        <strong class="text-sm text-stone-900">SIO</strong>
                        <a
                          v-if="selectedPartner.sioUrl"
                          class="text-sm font-bold text-blue-600"
                          :href="selectedPartner.sioUrl"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Buka tab baru
                        </a>
                        <span v-else class="text-sm text-stone-400">belum ada</span>
                      </div>
                      <iframe
                        v-if="selectedPartner.sioUrl && isPdfDocument(selectedPartner.sioUrl)"
                        :src="selectedPartner.sioUrl"
                        class="h-72 w-full rounded-2xl border border-stone-200"
                        title="Preview SIO"
                      />
                      <img
                        v-else-if="selectedPartner.sioUrl"
                        :src="selectedPartner.sioUrl"
                        alt="Preview SIO"
                        class="h-72 w-full rounded-2xl object-cover"
                      >
                    </div>

                    <div class="grid gap-2 rounded-2xl border border-stone-200 bg-white p-3">
                      <div class="flex items-center justify-between gap-3">
                        <strong class="text-sm text-stone-900">Foto Armada</strong>
                        <a
                          v-if="selectedPartner.fleetPhotoUrl"
                          class="text-sm font-bold text-blue-600"
                          :href="selectedPartner.fleetPhotoUrl"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Buka tab baru
                        </a>
                        <span v-else class="text-sm text-stone-400">belum ada</span>
                      </div>
                      <iframe
                        v-if="selectedPartner.fleetPhotoUrl && isPdfDocument(selectedPartner.fleetPhotoUrl)"
                        :src="selectedPartner.fleetPhotoUrl"
                        class="h-72 w-full rounded-2xl border border-stone-200"
                        title="Preview Foto Armada"
                      />
                      <img
                        v-else-if="selectedPartner.fleetPhotoUrl"
                        :src="selectedPartner.fleetPhotoUrl"
                        alt="Preview Foto Armada"
                        class="h-72 w-full rounded-2xl object-cover"
                      >
                    </div>
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <button class="inline-flex items-center justify-center rounded-2xl border border-stone-200 bg-white px-3 py-3 text-sm font-bold text-stone-700" type="button" @click="reviewPartner(selectedPartner.id, 'rejected')">
                  Tolak mitra
                </button>
                <button class="inline-flex items-center justify-center rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 px-3 py-3 text-sm font-bold text-white shadow-[0_14px_24px_rgba(234,77,71,0.22)]" type="button" @click="reviewPartner(selectedPartner.id, 'approved')">
                  Approve mitra
                </button>
              </div>
            </section>
          </section>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Monitoring operasional order</p>
              <button
                class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600"
                type="button"
                @click="showRecentOrders = !showRecentOrders"
              >
                {{ showRecentOrders ? "Sembunyikan" : "Tampilkan" }}
              </button>
            </div>

            <p v-if="!showRecentOrders" class="text-sm leading-6 text-stone-500">
              Monitoring order disembunyikan. Klik tombol <strong>Tampilkan</strong> untuk membuka {{ orders.length }} order.
            </p>

            <template v-else>
              <div class="mb-4 grid grid-cols-2 gap-3">
                <article
                  v-for="item in orderStatusSummary"
                  :key="item.label"
                  class="rounded-[20px] border px-4 py-3"
                  :class="summaryCardClass(item.tone)"
                >
                  <p class="m-0 text-xs font-extrabold uppercase tracking-[0.18em]">{{ item.label }}</p>
                  <strong class="mt-2 block font-['Space_Grotesk'] text-[1.8rem] font-extrabold leading-none">{{ item.value }}</strong>
                </article>
              </div>

              <div class="mb-4 flex flex-wrap gap-2">
                <button
                  v-for="filter in orderStatusFilters"
                  :key="filter.value"
                  class="inline-flex items-center rounded-full px-3 py-2 text-xs font-bold transition"
                  :class="
                    activeOrderStatusFilter === filter.value
                      ? 'bg-stone-900 text-white'
                      : 'border border-stone-200 bg-white text-stone-600'
                  "
                  type="button"
                  @click="activeOrderStatusFilter = filter.value"
                >
                  {{ filter.label }}
                </button>
              </div>

              <article v-for="order in filteredOrders" :key="order.id" class="mb-3 grid gap-3 rounded-[20px] border border-stone-200/80 bg-white/70 px-4 py-3 last:mb-0">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <strong class="text-sm font-extrabold text-stone-900">{{ order.orderNumber }}</strong>
                    <p class="m-0 text-sm text-stone-500">{{ order.customerName }} · {{ order.serviceType }} · {{ formatOrderStatus(order.status as OrderStatus) }}</p>
                    <p class="m-0 mt-1 text-sm text-stone-500">{{ order.pickupAddress }} → {{ order.destinationAddress }}</p>
                  </div>
                  <div class="flex flex-col items-end gap-2">
                    <span
                      class="inline-flex rounded-full px-3 py-1 text-xs font-bold"
                      :class="orderStatusBadgeClass(order.status as OrderStatus)"
                    >
                      {{ formatOrderStatus(order.status as OrderStatus) }}
                    </span>
                    <span class="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">{{ order.selectedUnitId ? "Assigned" : "Open" }}</span>
                  </div>
                </div>
                <div class="grid gap-2 rounded-2xl bg-stone-50/80 px-4 py-3 text-sm text-stone-600">
                  <div class="flex items-center justify-between gap-3">
                    <span>Workflow lapangan</span>
                    <strong class="text-stone-900">{{ formatOrderStatus(order.status as OrderStatus) }}</strong>
                  </div>
                  <div class="h-2 overflow-hidden rounded-full bg-stone-200">
                    <div
                      class="h-full rounded-full bg-gradient-to-r from-amber-400 via-blue-500 to-emerald-500"
                      :style="{
                        width:
                          order.status === 'assigned'
                            ? '28%'
                            : order.status === 'en_route'
                              ? '48%'
                              : order.status === 'picked_up'
                                ? '68%'
                                : order.status === 'arrived_destination'
                                  ? '86%'
                                  : order.status === 'completed'
                                    ? '100%'
                                    : order.status === 'cancelled'
                                      ? '100%'
                                      : '16%'
                      }"
                    />
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="inline-flex rounded-full px-3 py-1 text-xs font-bold"
                    :class="
                      order.paymentStatus === 'paid'
                        ? 'bg-blue-100 text-blue-700'
                        : order.paymentStatus === 'waiting_verification'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-stone-200 text-stone-700'
                    "
                  >
                    {{ formatPaymentStatus(order.paymentStatus) }}
                  </span>
                  <span v-if="order.paidAt" class="text-xs text-stone-400">Paid at {{ order.paidAt }}</span>
                </div>
                <div
                  v-if="order.paymentProofUrl"
                  class="grid gap-2 rounded-2xl border border-stone-200 bg-white p-3"
                >
                  <div class="flex items-center justify-between gap-3">
                    <strong class="text-sm text-stone-900">Bukti transfer</strong>
                    <a
                      class="text-sm font-bold text-blue-600"
                      :href="order.paymentProofUrl"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka tab baru
                    </a>
                  </div>
                  <p v-if="order.paymentSubmittedAt" class="m-0 text-xs text-stone-500">
                    Dikirim pada {{ order.paymentSubmittedAt }}
                  </p>
                  <iframe
                    v-if="isPdfDocument(order.paymentProofUrl)"
                    :src="order.paymentProofUrl"
                    class="h-72 w-full rounded-2xl border border-stone-200"
                    title="Preview bukti transfer"
                  />
                  <img
                    v-else
                    :src="order.paymentProofUrl"
                    alt="Preview bukti transfer"
                    class="h-72 w-full rounded-2xl object-cover"
                  >
                </div>
                <p v-else class="text-sm text-stone-500">
                  Bukti transfer belum diunggah pasien.
                </p>
                <div class="grid grid-cols-3 gap-2">
                  <button
                    class="inline-flex items-center justify-center rounded-2xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 disabled:opacity-70"
                    :disabled="paymentActionState[order.id]"
                    type="button"
                    @click="updatePaymentStatus(order.id, 'unpaid')"
                  >
                    Belum bayar
                  </button>
                  <button
                    class="inline-flex items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 disabled:opacity-70"
                    :disabled="paymentActionState[order.id]"
                    type="button"
                    @click="updatePaymentStatus(order.id, 'waiting_verification')"
                  >
                    Tunggu verifikasi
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

              <p v-if="!filteredOrders.length" class="text-sm leading-6 text-stone-500">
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
