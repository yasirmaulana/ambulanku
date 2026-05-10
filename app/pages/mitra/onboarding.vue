<script setup lang="ts">
import type {
  AmbulanceUnitInput,
  PartnerMeResponse,
  PartnerOnboardingPayload,
  PartnerPriceInput,
  ServiceType
} from "~/types/domain"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems = [
  { label: "Dashboard", icon: "dashboard", to: "/mitra" },
  { label: "Armada", icon: "fleet", to: "/mitra/onboarding" },
  { label: "Pesanan", icon: "order", to: "/cari" },
  { label: "Akun", icon: "account", to: "/auth" }
]

const serviceTypes: ServiceType[] = ["darurat", "terjadwal", "jenazah"]
const serviceLabels: Record<ServiceType, string> = {
  darurat: "Darurat",
  terjadwal: "Terjadwal",
  jenazah: "Jenazah"
}

const form = reactive<PartnerOnboardingPayload>({
  ownerFullName: "",
  ownerPhone: "",
  organizationName: "",
  legalName: "",
  city: "Depok",
  operationalRadiusKm: 15,
  stnkUrl: "",
  sioUrl: "",
  fleetPhotoUrl: "",
  priceRules: serviceTypes.map((serviceType) => ({
    serviceType,
    minAmount: serviceType === "darurat" ? 250000 : 300000,
    maxAmount: serviceType === "darurat" ? 400000 : 500000
  })),
  initialUnit: {
    unitCode: "AMB-01",
    serviceType: "darurat",
    supportLevel: "Basic life support",
    badgeLabel: "Siap jalan",
    plateNumber: "",
    baseArea: "Depok",
    cardColor: "mint"
  }
})

const existingPartner = ref<PartnerMeResponse["profile"]>(null)
const canEditOnboarding = computed(
  () => session.value.isAuthenticated && Boolean(accessToken.value)
)
const state = reactive({
  loading: true,
  saving: false,
  uploading: "",
  error: "",
  success: ""
})

function mapExistingPartner(payload: PartnerMeResponse["profile"]) {
  if (!payload) {
    return
  }

  existingPartner.value = payload
  form.organizationName = payload.name
  form.legalName = payload.legalName ?? payload.name
  form.city = payload.city
  form.operationalRadiusKm = payload.operationalRadiusKm
  form.stnkUrl = payload.stnkUrl ?? ""
  form.sioUrl = payload.sioUrl ?? ""
  form.fleetPhotoUrl = payload.fleetPhotoUrl ?? ""

  if (payload.priceRules.length) {
    form.priceRules = payload.priceRules
  }

  if (payload.units.length) {
    form.initialUnit = payload.units[0] as AmbulanceUnitInput
  }
}

async function loadExistingPartner() {
  if (!accessToken.value) {
    state.loading = false
    return
  }

  state.loading = true

  try {
    const response = await $fetch<PartnerMeResponse>("/api/partners/me", {
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
    })
    mapExistingPartner(response.profile)
  } finally {
    state.loading = false
  }
}

async function uploadDocument(
  event: Event,
  kind: "stnk" | "sio" | "fleet-photo"
) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file || !accessToken.value || !session.value.userId) {
    return
  }

  state.uploading = kind
  state.error = ""

  try {
    const body = new FormData()
    body.append("file", file)
    body.append("ownerUserId", session.value.userId)
    body.append("kind", kind)

    const response = await $fetch<{ publicUrl: string }>("/api/partners/upload", {
      method: "POST",
      body,
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      }
    })

    if (kind === "stnk") {
      form.stnkUrl = response.publicUrl
    } else if (kind === "sio") {
      form.sioUrl = response.publicUrl
    } else {
      form.fleetPhotoUrl = response.publicUrl
    }
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Upload dokumen gagal."
  } finally {
    state.uploading = ""
    input.value = ""
  }
}

async function submit() {
  if (!accessToken.value) {
    state.error = "Login mitra diperlukan."
    return
  }

  state.saving = true
  state.error = ""
  state.success = ""

  try {
    await $fetch("/api/partners/me", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken.value}`
      },
      body: form
    })

    state.success =
      "Onboarding mitra tersimpan. Tim admin akan memverifikasi dokumen sebelum akun aktif."
    await navigateTo("/mitra")
  } catch (error) {
    state.error =
      error instanceof Error ? error.message : "Gagal menyimpan onboarding mitra."
  } finally {
    state.saving = false
  }
}

onMounted(async () => {
  await initAuth()

  if (profile.value) {
    form.ownerFullName = profile.value.fullName
    form.ownerPhone = profile.value.phone ?? ""
  }

  await loadExistingPartner()
})
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_10%_10%,rgba(43,104,201,0.14),transparent_26%),linear-gradient(180deg,#f7fbff_0%,#edf5ff_100%)] p-0">
    <PhoneShell
      title="Onboarding mitra"
      subtitle="Dokumen, harga, dan armada awal"
      variant="partner"
      back-to="/mitra"
      action-to="/auth"
      action-label="Buka akun"
      action-icon="account"
    >
      <div class="grid gap-4 px-4 py-5">
        <section class="rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
          <div class="mb-3 flex items-start gap-3">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-blue-100 text-blue-600">
              <AppIcon :name="canEditOnboarding ? 'verified' : 'account'" size="lg" />
            </span>
            <div>
              <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">
                {{ canEditOnboarding ? "Status onboarding" : "Login mitra" }}
              </p>
              <h2 class="mt-2 font-['Space_Grotesk'] text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-stone-900">
                {{
                  canEditOnboarding
                    ? existingPartner
                      ? "Perbarui profil mitra"
                      : "Daftarkan mitra baru"
                    : "Form onboarding sudah tersedia."
                }}
              </h2>
            </div>
          </div>
          <p class="text-sm leading-6 text-stone-600">
            {{
              session.loading
                ? "Memuat session mitra..."
                : !canEditOnboarding
                  ? "Anda bisa melihat dan menyiapkan isian form dari halaman ini, tetapi upload dokumen dan submit baru aktif setelah login."
                  : state.loading
                    ? "Memuat data onboarding mitra..."
                    : existingPartner
                      ? `Status verifikasi saat ini: ${existingPartner.verificationStatus}.`
                      : "Isi seluruh data dasar agar tim admin dapat memverifikasi akun mitra Anda."
            }}
          </p>
          <NuxtLink
            v-if="!canEditOnboarding && !session.loading"
            class="mt-4 inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)]"
            to="/auth"
          >
            Masuk ke akun
          </NuxtLink>
        </section>

        <form class="grid gap-4" @submit.prevent="submit">
            <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
              <div class="mb-4 flex items-start gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-rose-100 text-rose-500">
                  <AppIcon name="organization" size="sm" />
                </span>
                <div>
                  <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">PIC & organisasi</p>
                  <p class="mt-1 text-sm text-stone-600">Data penanggung jawab dan identitas lembaga operasional.</p>
                </div>
              </div>

              <div class="grid gap-3">
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Nama PIC</span>
                  <input v-model="form.ownerFullName" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>No. HP PIC</span>
                  <input v-model="form.ownerPhone" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="tel" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Nama organisasi</span>
                  <input v-model="form.organizationName" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Nama legal</span>
                  <input v-model="form.legalName" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Kota operasional</span>
                  <input v-model="form.city" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Radius jangkauan (km)</span>
                  <input v-model.number="form.operationalRadiusKm" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none placeholder:text-stone-400 focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="number" min="1" required>
                </label>
              </div>
            </section>

            <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
              <div class="mb-4 flex items-start gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-amber-100 text-amber-600">
                  <AppIcon name="document" size="sm" />
                </span>
                <div>
                  <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Dokumen legal</p>
                  <p class="mt-1 text-sm text-stone-600">Upload dokumen utama agar tim admin bisa memverifikasi akun.</p>
                </div>
              </div>

              <div class="grid gap-3">
                <label class="grid gap-2 rounded-[22px] border border-stone-200/80 bg-white/70 p-3">
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <span class="block text-sm font-bold text-stone-800">Upload STNK</span>
                      <span class="block text-xs text-stone-500">PDF atau gambar kendaraan</span>
                    </div>
                    <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                      <AppIcon name="documentUpload" size="sm" />
                    </span>
                  </div>
                  <input :disabled="!canEditOnboarding" class="mt-1 text-sm text-stone-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed" type="file" accept=".pdf,image/*" @change="uploadDocument($event, 'stnk')">
                </label>
                <p v-if="form.stnkUrl" class="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">STNK terunggah.</p>

                <label class="grid gap-2 rounded-[22px] border border-stone-200/80 bg-white/70 p-3">
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <span class="block text-sm font-bold text-stone-800">Upload SIO</span>
                      <span class="block text-xs text-stone-500">Surat izin operasional</span>
                    </div>
                    <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                      <AppIcon name="shield" size="sm" />
                    </span>
                  </div>
                  <input :disabled="!canEditOnboarding" class="mt-1 text-sm text-stone-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed" type="file" accept=".pdf,image/*" @change="uploadDocument($event, 'sio')">
                </label>
                <p v-if="form.sioUrl" class="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">SIO terunggah.</p>

                <label class="grid gap-2 rounded-[22px] border border-stone-200/80 bg-white/70 p-3">
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <span class="block text-sm font-bold text-stone-800">Upload foto armada</span>
                      <span class="block text-xs text-stone-500">Foto utama unit ambulans</span>
                    </div>
                    <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                      <AppIcon name="ambulance" size="sm" />
                    </span>
                  </div>
                  <input
                    :disabled="!canEditOnboarding"
                    class="mt-1 text-sm text-stone-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed"
                    type="file"
                    accept=".pdf,image/*"
                    @change="uploadDocument($event, 'fleet-photo')"
                  >
                </label>
                <p v-if="form.fleetPhotoUrl" class="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  Foto armada terunggah.
                </p>

                <p v-if="state.uploading" class="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  Mengunggah {{ state.uploading }}...
                </p>
              </div>
            </section>

            <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
              <div class="mb-4 flex items-start justify-between gap-3">
                <div class="flex items-start gap-3">
                  <span class="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-100 text-emerald-600">
                    <AppIcon name="banknotes" size="sm" />
                  </span>
                  <div>
                    <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Range harga layanan</p>
                    <p class="mt-1 text-sm text-stone-600">Atur kisaran harga per kategori layanan.</p>
                  </div>
                </div>
                <span class="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600">3 layanan</span>
              </div>

              <div class="grid gap-3">
                <article
                  v-for="rule in form.priceRules"
                  :key="rule.serviceType"
                  class="rounded-[22px] border border-stone-200/80 bg-white/70 p-4"
                >
                  <div class="mb-3 flex items-center justify-between gap-3">
                    <strong class="text-sm font-extrabold text-stone-900">{{ serviceLabels[rule.serviceType] }}</strong>
                    <span class="inline-flex rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-600">{{ rule.serviceType }}</span>
                  </div>
                  <div class="grid grid-cols-2 gap-3">
                    <label class="grid gap-2 text-sm font-bold text-stone-700">
                      <span>Harga minimum</span>
                      <input v-model.number="rule.minAmount" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="number" min="0" required>
                    </label>
                    <label class="grid gap-2 text-sm font-bold text-stone-700">
                      <span>Harga maksimum</span>
                      <input v-model.number="rule.maxAmount" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="number" min="0" required>
                    </label>
                  </div>
                </article>
              </div>
            </section>

            <section class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur">
              <div class="mb-4 flex items-start gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-blue-100 text-blue-600">
                  <AppIcon name="fleet" size="sm" />
                </span>
                <div>
                  <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Armada awal</p>
                  <p class="mt-1 text-sm text-stone-600">Siapkan unit pertama yang akan tampil di katalog AmbulansKu.</p>
                </div>
              </div>

              <div class="grid gap-3">
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Kode unit</span>
                  <input v-model="form.initialUnit.unitCode" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Jenis layanan utama</span>
                  <select v-model="form.initialUnit.serviceType" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400">
                    <option value="darurat">Darurat</option>
                    <option value="terjadwal">Terjadwal</option>
                    <option value="jenazah">Jenazah</option>
                  </select>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Tingkat support</span>
                  <input v-model="form.initialUnit.supportLevel" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Tag layanan</span>
                  <input v-model="form.initialUnit.badgeLabel" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text">
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>No. polisi</span>
                  <input v-model="form.initialUnit.plateNumber" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text">
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Base area</span>
                  <input v-model="form.initialUnit.baseArea" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400" type="text" required>
                </label>
                <label class="grid gap-2 text-sm font-bold text-stone-700">
                  <span>Warna kartu</span>
                  <select v-model="form.initialUnit.cardColor" :disabled="!canEditOnboarding" class="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400">
                    <option value="mint">Mint</option>
                    <option value="sand">Sand</option>
                  </select>
                </label>
              </div>
            </section>

            <p v-if="state.error" class="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{{ state.error }}</p>
            <p v-if="state.success" class="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{{ state.success }}</p>

            <button class="inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)] disabled:cursor-not-allowed disabled:opacity-70" :disabled="state.saving || !canEditOnboarding">
              {{ !canEditOnboarding ? "Login untuk submit onboarding" : state.saving ? "Menyimpan..." : "Simpan onboarding mitra" }}
            </button>
          </form>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
