<script setup lang="ts">
import type {
  AmbulanceCard,
  CreateOrderResult,
  ServiceType
} from "~/types/domain"
import type { AppIconName } from "~/utils/icons"

const serviceFilterOptions: Array<{ value: ServiceType | "all"; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "darurat", label: "Darurat" },
  { value: "terjadwal", label: "Terjadwal" },
  { value: "jenazah", label: "Jenazah" }
]

const route = useRoute()
const initialServiceFilter =
  route.query.serviceType === "darurat" ||
  route.query.serviceType === "terjadwal" ||
  route.query.serviceType === "jenazah"
    ? route.query.serviceType
    : "all"
const selectedServiceFilter = ref<ServiceType | "all">(initialServiceFilter)
const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Riwayat", icon: "history", to: "/riwayat" },
  { label: "Pesan", icon: "order", to: "/cari" },
  { label: "Profil", icon: "partner", to: "/mitra" }
]

type FetchResult = { source: "supabase" | "fallback"; items: AmbulanceCard[] }
const fallbackResult: FetchResult = { source: "fallback", items: [] }

const response = await useFetch<FetchResult>("/api/ambulances", {
  query: computed(() => ({
    serviceType:
      selectedServiceFilter.value === "all" ? undefined : selectedServiceFilter.value
  })),
  default: () => fallbackResult
})

const data = computed<FetchResult>(() => response.data.value ?? fallbackResult)
const pending = computed(() => response.pending.value)
const error = computed(() => response.error.value)
const refresh = () => response.refresh()

const selectedAmbulance = computed(
  () => data.value.items.find((item) => item.id === selectedAmbulanceId.value) ?? null
)

const pageSubtitle = computed(() => {
  if (selectedServiceFilter.value === "all") {
    return "Semua layanan · pilih unit tersedia"
  }

  if (selectedServiceFilter.value === "terjadwal") {
    return "Terjadwal · pilih unit tersedia"
  }

  if (selectedServiceFilter.value === "jenazah") {
    return "Jenazah · pilih unit tersedia"
  }

  return "Darurat · pilih unit tercepat"
})

const selectedAmbulanceId = ref<string | null>(null)
const form = reactive({
  customerName: "",
  customerPhone: "",
  pickupAddress: "",
  destinationAddress: "",
  notes: ""
})
const orderState = ref<{
  loading: boolean
  result: CreateOrderResult | null
  error: string | null
}>({
  loading: false,
  result: null,
  error: null
})

watch(
  () => data.value.items,
  (items) => {
    selectedAmbulanceId.value = items[0]?.id ?? null
  },
  { immediate: true }
)

onMounted(async () => {
  await initAuth()
})

watch(
  () => profile.value,
  (currentProfile) => {
    if (!currentProfile) {
      form.customerName = ""
      form.customerPhone = ""
      return
    }

    form.customerName = currentProfile.fullName
    form.customerPhone = currentProfile.phone ?? ""
  },
  { immediate: true }
)

async function submitOrder() {
  if (!session.value.isAuthenticated || !accessToken.value) {
    orderState.value.error = "Login dulu untuk membuat order tersimpan ke akun Anda."
    return
  }

  if (!selectedAmbulanceId.value) {
    orderState.value.error = "Pilih ambulans terlebih dahulu."
    return
  }

  if (!selectedAmbulance.value) {
    orderState.value.error = "Ambulans terpilih tidak ditemukan."
    return
  }

  orderState.value = {
    loading: true,
    result: null,
    error: null
  }

  try {
    const response = await $fetch<CreateOrderResult>("/api/orders", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: {
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        serviceType: selectedAmbulance.value.serviceType,
        pickupAddress: form.pickupAddress,
        destinationAddress: form.destinationAddress,
        notes: form.notes,
        selectedAmbulanceId: selectedAmbulanceId.value
      }
    })

    orderState.value = {
      loading: false,
      result: response,
      error: null
    }
  } catch (requestError) {
    orderState.value = {
      loading: false,
      result: null,
      error:
        requestError instanceof Error
          ? requestError.message
          : "Terjadi kesalahan saat membuat order."
    }
  }
}
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(250,188,63,0.16),transparent_28%),radial-gradient(circle_at_top_right,rgba(24,29,39,0.08),transparent_24%),linear-gradient(180deg,#fffbf5_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Cari Ambulans"
      :subtitle="pageSubtitle"
      back-to="/"
      action-to="/auth"
      action-label="Akun"
      action-icon="account"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="route-map rounded-[26px] border border-white/70 shadow-[0_18px_36px_rgba(16,24,40,0.08)]">
          <span class="route-tag route-tag--left">AMB</span>
          <span class="route-tag route-tag--right">AMB</span>
          <div class="route-line" />
          <div class="route-line route-line--short" />
          <div class="route-marker" />
        </section>

        <section class="grid gap-3 rounded-2xl border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(16,24,40,0.08)] backdrop-blur min-[460px]:gap-4 min-[460px]:p-5">
          <label class="rounded-2xl border border-gray-200 bg-white/70 p-3">
            <span class="text-xs font-semibold text-gray-500">Nama pemesan</span>
            <input v-model="form.customerName" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400" type="text" placeholder="Nama lengkap" />
          </label>
          <label class="rounded-2xl border border-gray-200 bg-white/70 p-3">
            <span class="text-xs font-semibold text-gray-500">No. HP</span>
            <input v-model="form.customerPhone" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400" type="tel" placeholder="081234567890" />
          </label>
          <label class="rounded-2xl border border-gray-200 bg-white/70 p-3">
            <span class="text-xs font-semibold text-gray-500">Lokasi jemput</span>
            <input v-model="form.pickupAddress" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400" type="text" placeholder="Alamat penjemputan" />
          </label>
          <label class="rounded-2xl border border-gray-200 bg-white/70 p-3">
            <span class="text-xs font-semibold text-gray-500">Lokasi tujuan</span>
            <input v-model="form.destinationAddress" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400" type="text" placeholder="Alamat rumah sakit / tujuan" />
          </label>
          <label class="rounded-2xl border border-gray-200 bg-white/70 p-3">
            <span class="text-xs font-semibold text-gray-500">Catatan</span>
            <textarea v-model="form.notes" class="mt-2 w-full resize-none border-0 bg-transparent p-0 text-sm text-gray-900 outline-none placeholder:text-gray-400" rows="3" placeholder="Kondisi pasien atau instruksi tambahan" />
          </label>
        </section>

        <p v-if="!session.isAuthenticated" class="rounded-2xl bg-warning-50 px-4 py-3 text-sm leading-6 text-warning-700">
          Anda belum login. <NuxtLink class="inline-link" to="/auth">Masuk di sini</NuxtLink>
          agar order tersimpan ke akun Anda.
        </p>

        <section>
          <div class="mb-3 flex items-center justify-between gap-3">
            <p class="section-label">
              Ambulans tersedia ({{ data.items.length }})
            </p>
            <span class="pill badge-info">{{ data.source === "supabase" ? "Live DB" : "Demo mode" }}</span>
          </div>

          <div class="mb-3 flex flex-wrap gap-2">
            <button
              v-for="option in serviceFilterOptions"
              :key="option.value"
              class="inline-flex items-center rounded-full px-3 py-2 text-xs font-bold transition"
              :class="
                selectedServiceFilter === option.value
                  ? 'bg-brand-400 text-black shadow-[0_10px_20px_rgba(178,133,45,0.2)]'
                  : 'bg-white text-gray-700 border border-gray-200'
              "
              type="button"
              @click="selectedServiceFilter = option.value"
            >
              {{ option.label }}
            </button>
          </div>

          <p v-if="pending" class="text-sm text-gray-500">Memuat katalog ambulans...</p>
          <p v-else-if="error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm text-error-700">
            Gagal memuat data. <button class="inline-button" @click="refresh()">Coba lagi</button>
          </p>
          <p v-else-if="!data.items.length" class="rounded-2xl bg-warning-50 px-4 py-3 text-sm text-warning-700">
            Belum ada ambulans untuk filter
            <strong>{{ serviceFilterOptions.find((option) => option.value === selectedServiceFilter)?.label }}</strong>.
            Coba ganti layanan lain.
          </p>

          <article
            v-for="item in data.items"
            :key="item.id"
            class="mt-3 flex items-start gap-3 rounded-2xl border p-4 shadow-sm transition"
            :class="[
              item.color === 'mint'
                ? 'border-success-200 bg-gradient-to-b from-success-50/90 to-white/90'
                : 'border-warning-200 bg-gradient-to-b from-warning-50/90 to-white/90',
              selectedAmbulanceId === item.id ? 'ring-2 ring-brand-400' : ''
            ]"
            @click="selectedAmbulanceId = item.id"
          >
            <div class="grid h-11 w-11 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm">
              <AppIcon name="ambulance" size="lg" />
            </div>
            <div class="grid w-full gap-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <h3 class="text-lg font-extrabold tracking-[-0.02em] text-gray-900">{{ item.provider }}</h3>
                  <p class="m-0 text-sm text-gray-500">{{ item.distance }} · {{ item.eta }}</p>
                  <small class="text-sm text-gray-600">{{ item.support }}</small>
                </div>
                <strong class="whitespace-nowrap text-sm font-extrabold text-success-700">{{ item.price }}</strong>
              </div>
              <div class="flex items-center justify-between gap-3">
                <span class="pill bg-white/90 text-gray-700">{{ item.badge }}</span>
                <span
                  class="pill"
                  :class="
                    selectedAmbulanceId === item.id
                      ? 'badge-info'
                      : 'badge-success'
                  "
                >
                  {{ selectedAmbulanceId === item.id ? "Dipilih" : item.area }}
                </span>
              </div>
            </div>
          </article>
        </section>

        <p v-if="orderState.result" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">
          {{ orderState.result.message }}
        </p>
        <p v-else-if="orderState.error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm text-error-700">
          {{ orderState.error }}
        </p>

        <button class="inline-flex items-center justify-center rounded-2xl bg-brand-400 px-5 py-4 text-base font-extrabold text-black shadow-[0_18px_32px_rgba(178,133,45,0.28)] transition hover:bg-brand-500 disabled:opacity-70" :disabled="orderState.loading" @click="submitOrder">
          {{ orderState.loading ? "Memproses order..." : "Pesan sekarang" }}
        </button>

      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
