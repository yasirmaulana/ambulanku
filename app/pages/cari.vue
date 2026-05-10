<script setup lang="ts">
import type {
  AmbulanceCard,
  CreateOrderResult,
  ServiceType
} from "~/types/domain"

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

const navItems = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Riwayat", icon: "history", to: "/riwayat" },
  { label: "Pesan", icon: "order", to: "/cari" },
  { label: "Profil", icon: "partner", to: "/mitra" }
]

const { data, pending, error, refresh } = await useFetch<{
  source: "supabase" | "fallback"
  items: AmbulanceCard[]
}>("/api/ambulances", {
  query: computed(() => ({
    serviceType:
      selectedServiceFilter.value === "all" ? undefined : selectedServiceFilter.value
  })),
  default: () => ({
    source: "fallback",
    items: []
  })
})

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
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_20%_10%,rgba(241,180,83,0.2),transparent_24%),linear-gradient(180deg,#fff8ef_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Cari Ambulans"
      :subtitle="pageSubtitle"
      back-to="/"
      action-to="/auth"
      action-label="Akun"
      action-icon="account"
    >
      <div class="grid gap-4 px-4 py-5">
        <section class="route-map rounded-[26px] border border-white/70 shadow-[0_18px_36px_rgba(59,42,32,0.08)]">
          <span class="route-tag route-tag--left">AMB</span>
          <span class="route-tag route-tag--right">AMB</span>
          <div class="route-line" />
          <div class="route-line route-line--short" />
          <div class="route-marker" />
        </section>

        <section class="grid gap-3 rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
          <label class="rounded-[20px] border border-stone-200/80 bg-white/70 p-3">
            <span>Nama pemesan</span>
            <input v-model="form.customerName" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-stone-900 outline-none placeholder:text-stone-400" type="text" placeholder="Nama lengkap" />
          </label>
          <label class="rounded-[20px] border border-stone-200/80 bg-white/70 p-3">
            <span>No. HP</span>
            <input v-model="form.customerPhone" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-stone-900 outline-none placeholder:text-stone-400" type="tel" placeholder="081234567890" />
          </label>
          <label class="rounded-[20px] border border-stone-200/80 bg-white/70 p-3">
            <span>Lokasi jemput</span>
            <input v-model="form.pickupAddress" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-stone-900 outline-none placeholder:text-stone-400" type="text" placeholder="Alamat penjemputan" />
          </label>
          <label class="rounded-[20px] border border-stone-200/80 bg-white/70 p-3">
            <span>Lokasi tujuan</span>
            <input v-model="form.destinationAddress" class="mt-2 w-full border-0 bg-transparent p-0 text-sm text-stone-900 outline-none placeholder:text-stone-400" type="text" placeholder="Alamat rumah sakit / tujuan" />
          </label>
          <label class="rounded-[20px] border border-stone-200/80 bg-white/70 p-3">
            <span>Catatan</span>
            <textarea v-model="form.notes" class="mt-2 w-full resize-none border-0 bg-transparent p-0 text-sm text-stone-900 outline-none placeholder:text-stone-400" rows="3" placeholder="Kondisi pasien atau instruksi tambahan" />
          </label>
        </section>

        <p v-if="!session.isAuthenticated" class="rounded-[20px] bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-700">
          Anda belum login. <NuxtLink class="inline-link" to="/auth">Masuk di sini</NuxtLink>
          agar order tersimpan ke akun Anda.
        </p>

        <section>
          <div class="mb-3 flex items-center justify-between gap-3">
            <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">
              Ambulans tersedia ({{ data.items.length }})
            </p>
            <span class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600">{{ data.source === "supabase" ? "Live DB" : "Demo mode" }}</span>
          </div>

          <div class="mb-3 flex flex-wrap gap-2">
            <button
              v-for="option in serviceFilterOptions"
              :key="option.value"
              class="inline-flex items-center rounded-full px-3 py-2 text-xs font-bold transition"
              :class="
                selectedServiceFilter === option.value
                  ? 'bg-rose-500 text-white shadow-[0_10px_20px_rgba(234,77,71,0.2)]'
                  : 'bg-white text-stone-600 border border-stone-200'
              "
              type="button"
              @click="selectedServiceFilter = option.value"
            >
              {{ option.label }}
            </button>
          </div>

          <p v-if="pending" class="text-sm text-stone-500">Memuat katalog ambulans...</p>
          <p v-else-if="error" class="rounded-[20px] bg-rose-50 px-4 py-3 text-sm text-rose-700">
            Gagal memuat data. <button class="inline-button" @click="refresh()">Coba lagi</button>
          </p>
          <p v-else-if="!data.items.length" class="rounded-[20px] bg-amber-50 px-4 py-3 text-sm text-amber-700">
            Belum ada ambulans untuk filter
            <strong>{{ serviceFilterOptions.find((option) => option.value === selectedServiceFilter)?.label }}</strong>.
            Coba ganti layanan lain.
          </p>

          <article
            v-for="item in data.items"
            :key="item.id"
            class="mt-3 flex items-start gap-3 rounded-[24px] border p-4 shadow-[0_12px_24px_rgba(59,42,32,0.06)] transition"
            :class="[
              item.color === 'mint'
                ? 'border-emerald-100 bg-gradient-to-b from-emerald-50/90 to-white/90'
                : 'border-amber-100 bg-gradient-to-b from-amber-50/90 to-white/90',
              selectedAmbulanceId === item.id ? 'ring-2 ring-rose-300' : ''
            ]"
            @click="selectedAmbulanceId = item.id"
          >
            <div class="grid h-11 w-11 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm">
              <AppIcon name="ambulance" size="lg" />
            </div>
            <div class="grid w-full gap-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <h3 class="text-lg font-extrabold tracking-[-0.02em] text-stone-900">{{ item.provider }}</h3>
                  <p class="m-0 text-sm text-stone-500">{{ item.distance }} · {{ item.eta }}</p>
                  <small class="text-sm text-stone-600">{{ item.support }}</small>
                </div>
                <strong class="whitespace-nowrap text-sm font-extrabold text-emerald-700">{{ item.price }}</strong>
              </div>
              <div class="flex items-center justify-between gap-3">
                <span class="inline-flex rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-stone-600">{{ item.badge }}</span>
                <span
                  class="inline-flex rounded-full px-3 py-1 text-xs font-bold"
                  :class="
                    selectedAmbulanceId === item.id
                      ? 'bg-blue-100 text-blue-600'
                      : 'bg-emerald-100 text-emerald-700'
                  "
                >
                  {{ selectedAmbulanceId === item.id ? "Dipilih" : item.area }}
                </span>
              </div>
            </div>
          </article>
        </section>

        <p v-if="orderState.result" class="rounded-[20px] bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {{ orderState.result.message }}
        </p>
        <p v-else-if="orderState.error" class="rounded-[20px] bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {{ orderState.error }}
        </p>

        <button class="inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-rose-500 to-rose-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(234,77,71,0.28)] disabled:opacity-70" :disabled="orderState.loading" @click="submitOrder">
          {{ orderState.loading ? "Memproses order..." : "Pesan sekarang" }}
        </button>

      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
