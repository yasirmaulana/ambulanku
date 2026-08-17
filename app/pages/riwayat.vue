<script setup lang="ts">
import type {
  AdminPaymentAccount,
  OrderStatus,
  OrderSummary,
  PaymentStatus
} from "~/types/domain"
import type { AppIconName } from "~/utils/icons"
import { formatOrderStatus } from "~/utils/order-status"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Riwayat", icon: "history", to: "/riwayat" },
  { label: "Pesan", icon: "order", to: "/cari" },
  { label: "Profil", icon: "partner", to: "/mitra" }
]

const orders = ref<OrderSummary[]>([])
const paymentAccount = ref<AdminPaymentAccount | null>(null)
const ordersLoading = ref(false)
const errorMessage = ref("")
const uploadingOrderId = ref<string | null>(null)

function formatPaymentStatus(status: PaymentStatus) {
  if (status === "paid") {
    return "Pembayaran terverifikasi"
  }

  if (status === "waiting_verification") {
    return "Menunggu verifikasi pembayaran"
  }

  return "Belum dibayar"
}

function paymentStatusBadge(status: PaymentStatus) {
  switch (status) {
    case "paid":
      return "badge-info"
    case "waiting_verification":
      return "badge-warning"
    default:
      return "bg-gray-100 text-gray-700"
  }
}

async function uploadPaymentProof(event: Event, orderId: string) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file || !accessToken.value) {
    return
  }

  uploadingOrderId.value = orderId
  errorMessage.value = ""

  try {
    const body = new FormData()
    body.append("file", file)

    await $fetch(`/api/orders/${orderId}/payment-proof`, {
      method: "POST",
      body,
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
    })

    await refreshOrders()
  } catch (requestError) {
    errorMessage.value =
      requestError instanceof Error
        ? requestError.message
        : "Gagal upload bukti transfer."
  } finally {
    uploadingOrderId.value = null
    input.value = ""
  }
}

onMounted(async () => {
  await initAuth()
})

watch(
  () => session.value.isAuthenticated,
  async (isAuthenticated) => {
    if (isAuthenticated) {
      await refreshOrders()
    } else {
      orders.value = []
    }
  },
  { immediate: true }
)

async function refreshOrders() {
  if (!accessToken.value) {
    return
  }

  ordersLoading.value = true
  errorMessage.value = ""

  try {
    const response = await $fetch<{
      source: "supabase" | "fallback"
      items: OrderSummary[]
      paymentAccount: AdminPaymentAccount | null
    }>("/api/orders", {
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
    })
    orders.value = response.items
    paymentAccount.value = response.paymentAccount
  } catch (requestError) {
    errorMessage.value =
      requestError instanceof Error
        ? requestError.message
        : "Gagal memuat riwayat order."
  } finally {
    ordersLoading.value = false
  }
}
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(250,188,63,0.16),transparent_28%),radial-gradient(circle_at_top_right,rgba(24,29,39,0.08),transparent_24%),linear-gradient(180deg,#fffbf5_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Riwayat Order"
      subtitle="Order pasien · status layanan"
      back-to="/"
      action-to="/cari"
      action-label="Pesan ambulans"
      action-icon="order"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="surface-card border-white/70 bg-white/90 p-5 backdrop-blur min-[460px]:p-6">
          <template v-if="session.isAuthenticated">
            <p class="section-label">Akun aktif</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              {{ profile?.fullName ?? "Riwayat pemesanan AmbulansKu" }}
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              Pantau order yang sudah pernah Anda buat dan lihat status layanan terakhir.
            </p>
          </template>
          <template v-else>
            <p class="section-label">Login diperlukan</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              Masuk dulu untuk melihat riwayat order.
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              Riwayat hanya tersedia untuk akun yang sudah login dengan nomor WhatsApp yang sama.
            </p>
            <NuxtLink class="btn-primary inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)] mt-4" to="/auth">
              Masuk ke akun
            </NuxtLink>
          </template>
        </section>

        <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
          <div class="mb-3 flex items-center justify-between gap-3">
            <p class="section-label">Riwayat order saya</p>
            <span class="text-sm text-gray-500">{{ ordersLoading ? "Memuat..." : `${orders.length} order` }}</span>
          </div>

          <p v-if="ordersLoading" class="text-sm text-gray-500">Memuat riwayat order...</p>
          <p v-else-if="errorMessage" class="rounded-2xl bg-error-50 px-4 py-3 text-sm text-error-700">
            {{ errorMessage }}
          </p>

          <div v-else-if="orders.length" class="grid gap-3">
            <article v-for="order in orders" :key="order.id" class="grid gap-3 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div>
                <strong class="text-sm font-extrabold text-gray-900">{{ order.orderNumber }}</strong>
                <p class="m-0 text-sm text-gray-500">{{ order.pickupAddress }} → {{ order.destinationAddress }}</p>
                <small class="text-xs text-gray-400">{{ order.createdAt }}</small>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="pill badge-success">{{ formatOrderStatus(order.status as OrderStatus) }}</span>
                <span class="pill" :class="paymentStatusBadge(order.paymentStatus)">
                  {{ formatPaymentStatus(order.paymentStatus) }}
                </span>
              </div>
              <div
                v-if="
                  order.paymentStatus !== 'paid' &&
                  paymentAccount?.bankName &&
                  paymentAccount?.bankAccountNumber &&
                  paymentAccount?.bankAccountHolder
                "
                class="rounded-2xl bg-warning-50 px-4 py-3 text-sm leading-6 text-warning-700"
              >
                Transfer ke rekening admin AmbulansKu:
                <strong>{{ paymentAccount.bankName }}</strong>
                {{ paymentAccount.bankAccountNumber }}
                a.n. {{ paymentAccount.bankAccountHolder }}.
              </div>
              <div
                v-if="order.paymentProofUrl"
                class="rounded-2xl bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-700"
              >
                Bukti transfer sudah dikirim
                <span v-if="order.paymentSubmittedAt">pada {{ order.paymentSubmittedAt }}</span>.
                <a class="inline-link ml-1" :href="order.paymentProofUrl" target="_blank" rel="noreferrer">Lihat file</a>
              </div>
              <label
                v-if="order.paymentStatus !== 'paid'"
                class="inline-flex cursor-pointer items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-600"
              >
                <input class="hidden" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" @change="uploadPaymentProof($event, order.id)">
                {{ uploadingOrderId === order.id ? "Mengupload..." : "Upload bukti transfer" }}
              </label>
            </article>
          </div>

          <p v-else class="text-sm leading-6 text-gray-500">
            {{ session.isAuthenticated ? "Belum ada order tersimpan di akun ini." : "Login untuk melihat riwayat order Anda." }}
          </p>
        </section>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
