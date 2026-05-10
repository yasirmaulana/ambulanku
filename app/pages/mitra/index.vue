<script setup lang="ts">
import type {
  PartnerDashboard,
  PartnerMeResponse,
  PartnerOrderItem,
  OrderStatus,
  ServiceType
} from "~/types/domain"
import { formatOrderStatus } from "~/utils/order-status"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems = [
  { label: "Dashboard", icon: "dashboard", to: "/mitra" },
  { label: "Pesan", icon: "order", to: "/cari" },
  { label: "Onboard", icon: "onboarding", to: "/mitra/onboarding" },
  { label: "Akun", icon: "account", to: "/auth" }
]

const statusOptions = [
  { value: "confirmed", label: "Konfirmasi" },
  { value: "assigned", label: "Assign unit" },
  { value: "en_route", label: "Berangkat" },
  { value: "picked_up", label: "Pasien dijemput" },
  { value: "arrived_destination", label: "Sampai tujuan" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Batalkan" }
] as const satisfies Array<{ value: OrderStatus; label: string }>

const serviceOptions: { value: ServiceType; label: string }[] = [
  { value: "darurat", label: "Darurat" },
  { value: "terjadwal", label: "Terjadwal" },
  { value: "jenazah", label: "Jenazah" }
]

const partnerProfile = ref<PartnerMeResponse["profile"]>(null)
const dashboard = ref<PartnerDashboard>({
  partnerId: "",
  partnerName: "Belum terdaftar",
  isActive: false,
  verificationStatus: "pending",
  stats: [],
  newOrderAlert: "Lengkapi onboarding untuk menerima order.",
  recentOrders: []
})
const partnerOrders = ref<PartnerOrderItem[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const submittingUnit = ref(false)
const actionMessage = ref("")
const orderActionState = reactive<Record<string, boolean>>({})
const orderForms = reactive<Record<string, { status: string; selectedUnitId: string | null }>>({})
const showUnitForm = ref(false)
const activeOrderWorkflowId = ref<string | null>(null)

const unitForm = reactive({
  unitCode: "",
  serviceType: "darurat" as ServiceType,
  supportLevel: "",
  badgeLabel: "",
  plateNumber: "",
  baseArea: "Depok",
  cardColor: "mint" as "mint" | "sand"
})

function seedOrderForms() {
  for (const order of partnerOrders.value) {
    orderForms[order.id] = {
      status:
        order.status === "pending_confirmation"
          ? "confirmed"
          : order.status,
      selectedUnitId: order.selectedUnitId ?? partnerProfile.value?.units[0]?.id ?? null
    }
  }
}

async function loadPartnerArea() {
  if (!accessToken.value) {
    loading.value = false
    return
  }

  loading.value = true
  error.value = null

  try {
    const partnerResponse = await $fetch<PartnerMeResponse>("/api/partners/me", {
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
    })
    partnerProfile.value = partnerResponse.profile

    if (partnerResponse.profile) {
      const [dashboardResponse, ordersResponse] = await Promise.all([
        $fetch<{
          source: "supabase" | "fallback"
          dashboard: PartnerDashboard
        }>("/api/partners/dashboard", {
          headers: {
            Authorization: `Bearer ${accessToken.value}`
          }
        }),
        $fetch<{ items: PartnerOrderItem[] }>("/api/partners/me/orders", {
          headers: {
            Authorization: `Bearer ${accessToken.value}`
          }
        })
      ])

      dashboard.value = dashboardResponse.dashboard
      partnerOrders.value = ordersResponse.items
      seedOrderForms()
    }
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal memuat area mitra."
  } finally {
    loading.value = false
  }
}

async function submitUnit() {
  if (!accessToken.value) {
    return
  }

  submittingUnit.value = true
  actionMessage.value = ""

  try {
    const response = await $fetch<PartnerMeResponse>("/api/partners/me/units", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: unitForm
    })

    partnerProfile.value = response.profile
    unitForm.unitCode = ""
    unitForm.supportLevel = ""
    unitForm.badgeLabel = ""
    unitForm.plateNumber = ""
    unitForm.baseArea = partnerProfile.value?.city ?? "Depok"
    actionMessage.value = "Armada baru berhasil ditambahkan."
    showUnitForm.value = false
    await loadPartnerArea()
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal menambah armada."
  } finally {
    submittingUnit.value = false
  }
}

async function toggleUnitAvailability(unitId: string, nextState: boolean) {
  if (!accessToken.value) {
    return
  }

  actionMessage.value = ""

  try {
    const response = await $fetch<PartnerMeResponse>(`/api/partners/me/units/${unitId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: {
        isAvailable: nextState,
        isActive: nextState
      }
    })

    partnerProfile.value = response.profile
    actionMessage.value = "Status armada berhasil diperbarui."
  } catch (requestError) {
    error.value =
      requestError instanceof Error ? requestError.message : "Gagal memperbarui armada."
  }
}

async function submitOrderStatus(orderId: string) {
  if (!accessToken.value) {
    return
  }

  const form = orderForms[orderId]
  if (!form) {
    return
  }

  orderActionState[orderId] = true
  actionMessage.value = ""

  try {
    await $fetch(`/api/partners/me/orders/${orderId}/status`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: {
        status: form.status,
        selectedUnitId: form.selectedUnitId
      }
    })

    actionMessage.value = "Workflow order berhasil diperbarui."
    activeOrderWorkflowId.value = null
    await loadPartnerArea()
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : "Gagal memperbarui status order."
  } finally {
    orderActionState[orderId] = false
  }
}

function toggleOrderWorkflow(orderId: string) {
  activeOrderWorkflowId.value =
    activeOrderWorkflowId.value === orderId ? null : orderId
}

onMounted(async () => {
  await initAuth()
  await loadPartnerArea()
})
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_10%_10%,rgba(43,104,201,0.14),transparent_26%),linear-gradient(180deg,#f7fbff_0%,#edf5ff_100%)] p-0">
    <PhoneShell
      title="Dashboard mitra"
      subtitle="Operasional · armada · order"
      variant="partner"
      back-to="/"
      :action-to="profile?.role === 'admin' || profile?.role === 'operator' ? '/admin' : '/mitra/onboarding'"
      :action-label="profile?.role === 'admin' || profile?.role === 'operator' ? 'Admin' : 'Onboard'"
      :action-icon="profile?.role === 'admin' || profile?.role === 'operator' ? 'admin' : 'onboarding'"
    >
      <div class="grid gap-4 px-4 py-5">
        <template v-if="!session.isAuthenticated">
          <section class="rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Login mitra diperlukan</p>
            <h2 class="mt-2 font-['Space_Grotesk'] text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-stone-900">Masuk dulu untuk mengelola armada Anda.</h2>
            <p class="mt-3 text-sm leading-6 text-stone-600">
              Gunakan akun Supabase Anda untuk membuka area mitra, melengkapi onboarding,
              dan menerima order dari AmbulansKu.
            </p>
            <NuxtLink class="mt-4 inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)]" to="/auth">Masuk ke akun</NuxtLink>
          </section>
        </template>

        <template v-else-if="loading">
          <p class="info-text">Memuat data dashboard mitra...</p>
        </template>

        <template v-else-if="!partnerProfile">
          <section class="rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Onboarding mitra</p>
            <h2 class="mt-2 font-['Space_Grotesk'] text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-stone-900">Profil mitra Anda belum terdaftar.</h2>
            <p class="mt-3 text-sm leading-6 text-stone-600">
              Lengkapi nama organisasi, dokumen STNK/SIO, area jangkauan, harga layanan,
              dan armada awal sebelum akun diverifikasi admin.
            </p>
            <NuxtLink class="mt-4 inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)]" to="/mitra/onboarding">
              Mulai onboarding mitra
            </NuxtLink>
          </section>
        </template>

        <template v-else>
          <section class="flex items-center justify-between gap-3">
            <div>
              <p class="m-0 text-sm text-stone-500">Selamat datang</p>
              <h2 class="mt-1 text-[1.9rem] font-black tracking-[-0.03em] text-stone-900">{{ dashboard.partnerName }}</h2>
            </div>
            <span class="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-2 text-sm font-bold text-emerald-700">
              <span class="h-2 w-2 rounded-full bg-current" />
              {{ dashboard.isActive ? "Aktif" : "Belum aktif" }}
            </span>
          </section>

          <section class="flex items-center justify-between gap-3">
            <span class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600">Verifikasi: {{ dashboard.verificationStatus }}</span>
            <NuxtLink class="text-sm font-bold text-blue-600" to="/mitra/onboarding">Edit profil</NuxtLink>
          </section>

          <section class="grid grid-cols-2 gap-3">
            <article v-for="stat in dashboard.stats" :key="stat.label" class="grid gap-2 rounded-[22px] border border-white/70 bg-white/80 p-4 shadow-[0_12px_24px_rgba(59,42,32,0.06)]">
              <strong class="font-['Space_Grotesk'] text-[1.8rem] font-extrabold leading-none text-stone-900">{{ stat.value }}</strong>
              <span class="text-sm text-stone-500">{{ stat.label }}</span>
            </article>
          </section>

          <section class="rounded-[24px] border border-amber-100 bg-gradient-to-b from-amber-50 to-white p-4 shadow-[0_12px_24px_rgba(59,42,32,0.06)]">
            <p class="mb-2 text-sm font-extrabold text-amber-700">Status operasional</p>
            <strong class="text-stone-900">{{ dashboard.newOrderAlert }}</strong>
          </section>

          <p v-if="actionMessage" class="rounded-[20px] bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{{ actionMessage }}</p>
          <p v-if="error" class="rounded-[20px] bg-rose-50 px-4 py-3 text-sm text-rose-700">{{ error }}</p>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <p class="mb-2 text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Profil operasional</p>
            <p class="text-sm leading-6 text-stone-600">
              Kota: {{ partnerProfile.city }} · Radius:
              {{ partnerProfile.operationalRadiusKm }} km
            </p>
            <p class="text-sm leading-6 text-stone-600">
              Armada terdaftar: {{ partnerProfile.units.length }} unit · Aturan harga:
              {{ partnerProfile.priceRules.length }} layanan
            </p>
          </section>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Tambah armada baru</p>
              <button
                class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600"
                type="button"
                @click="showUnitForm = !showUnitForm"
              >
                {{ showUnitForm ? "Tutup form" : "Tambah armada" }}
              </button>
            </div>

            <p v-if="!showUnitForm" class="text-sm leading-6 text-stone-500">
              Form armada baru disembunyikan. Klik tombol <strong>Tambah armada</strong> untuk menampilkan form.
            </p>

            <form v-else class="grid gap-3" @submit.prevent="submitUnit">
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Kode unit</span>
                <input v-model="unitForm.unitCode" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300" type="text" placeholder="AMB-02" required>
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Jenis layanan</span>
                <select v-model="unitForm.serviceType" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300">
                  <option v-for="item in serviceOptions" :key="item.value" :value="item.value">
                    {{ item.label }}
                  </option>
                </select>
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Level dukungan</span>
                <input v-model="unitForm.supportLevel" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300" type="text" placeholder="ICU Mobile" required>
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Label badge</span>
                <input v-model="unitForm.badgeLabel" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300" type="text" placeholder="Siaga 24 Jam">
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Nomor polisi</span>
                <input v-model="unitForm.plateNumber" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300" type="text" placeholder="B 1234 XYZ">
              </label>
              <label class="grid gap-2 text-sm font-bold text-stone-700">
                <span>Area dasar</span>
                <input v-model="unitForm.baseArea" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300" type="text" placeholder="Depok" required>
              </label>
              <button class="inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)] disabled:opacity-70" :disabled="submittingUnit">
                {{ submittingUnit ? "Menyimpan..." : "Tambah armada" }}
              </button>
            </form>
          </section>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Armada terdaftar</p>
              <span class="text-sm text-stone-500">{{ `${partnerProfile.units.length} unit` }}</span>
            </div>

            <article
              v-for="unit in partnerProfile.units"
              :key="unit.id"
              class="mb-3 flex items-center justify-between gap-3 rounded-[20px] border border-stone-200/80 bg-white/70 px-4 py-3 last:mb-0"
            >
              <div>
                <strong class="text-sm font-extrabold text-stone-900">{{ unit.unitCode }} · {{ unit.supportLevel }}</strong>
                <p class="m-0 text-sm text-stone-500">{{ unit.baseArea }} · {{ unit.serviceType }} · {{ unit.plateNumber || "Plate belum diisi" }}</p>
              </div>
              <button
                class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-600"
                :disabled="!unit.id"
                @click="toggleUnitAvailability(unit.id, !unit.isAvailable)"
              >
                {{ unit.isAvailable ? "Nonaktifkan" : "Aktifkan" }}
              </button>
            </article>
          </section>

          <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
            <div class="mb-3 flex items-center justify-between gap-3">
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Workflow order</p>
              <span class="text-sm text-stone-500">{{ `${partnerOrders.length} order` }}</span>
            </div>

            <article
              v-for="order in partnerOrders"
              :key="order.id"
              class="mb-3 grid gap-3 rounded-[22px] border border-stone-200/80 bg-white/70 p-4 last:mb-0"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <strong class="text-sm font-extrabold text-stone-900">{{ order.orderNumber }}</strong>
                  <p class="m-0 text-sm text-stone-500">{{ order.customerName }} · {{ order.customerPhone }}</p>
                </div>
                  <span class="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">{{ formatOrderStatus(order.status) }}</span>
              </div>
              <p class="text-sm leading-6 text-stone-600">
                {{ order.pickupAddress }} → {{ order.destinationAddress }}
              </p>
              <button
                class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-600"
                type="button"
                @click="toggleOrderWorkflow(order.id)"
              >
                {{ activeOrderWorkflowId === order.id ? "Sembunyikan workflow" : "Kelola workflow" }}
              </button>
              <div v-if="activeOrderWorkflowId === order.id" class="grid gap-3">
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Assign unit</span>
                  <select v-model="orderForms[order.id].selectedUnitId" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300">
                    <option
                      v-for="unit in partnerProfile.units"
                      :key="unit.id"
                      :value="unit.id"
                    >
                      {{ unit.unitCode }} · {{ unit.supportLevel }}
                    </option>
                  </select>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Status berikutnya</span>
                  <select v-model="orderForms[order.id].status" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300">
                    <option
                      v-for="option in statusOptions"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                  </select>
                </label>
                <button
                  class="inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)] disabled:opacity-70"
                  :disabled="orderActionState[order.id]"
                  @click="submitOrderStatus(order.id)"
                >
                  {{ orderActionState[order.id] ? "Memproses..." : "Update workflow" }}
                </button>
              </div>
            </article>

            <p v-if="!partnerOrders.length" class="text-sm leading-6 text-stone-500">
              Belum ada order yang ditugaskan ke mitra ini.
            </p>
          </section>
        </template>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
