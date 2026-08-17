<script setup lang="ts">
import type {
  AmbulanceUnitInput,
  PartnerMeResponse,
  PartnerOnboardingPayload,
  ServiceType
} from "~/types/domain"
import type { AppIconName } from "~/utils/icons"

const { session, accessToken, profile, initAuth } = useSupabaseAuth()

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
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
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="surface-card border-white/70 bg-white/90 p-5 backdrop-blur min-[460px]:p-6">
          <div class="mb-3 flex items-start gap-3">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-blue-50 text-blue-600">
              <AppIcon :name="canEditOnboarding ? 'verified' : 'account'" size="lg" />
            </span>
            <div>
              <p class="section-label">
                {{ canEditOnboarding ? "Status onboarding" : "Login mitra" }}
              </p>
              <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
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
          <p class="text-sm leading-6 text-gray-600">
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
            class="mt-4 inline-flex items-center justify-center rounded-2xl bg-blue-500 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(43,104,201,0.28)]"
            to="/auth"
          >
            Masuk ke akun
          </NuxtLink>
        </section>

        <form class="grid gap-4" @submit.prevent="submit">
          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-4 flex items-start gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-2xl bg-rose-50 text-rose-500">
                <AppIcon name="organization" size="sm" />
              </span>
              <div>
                <p class="section-label">PIC & organisasi</p>
                <p class="mt-1 text-sm text-gray-600">Data penanggung jawab dan identitas lembaga operasional.</p>
              </div>
            </div>

            <div class="grid gap-3">
              <label class="grid gap-2 label-text">
                <span>Nama PIC</span>
                <input v-model="form.ownerFullName" class="input-field" type="text" placeholder="Nama penanggung jawab" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>No. HP PIC</span>
                <input v-model="form.ownerPhone" class="input-field" type="tel" placeholder="081234567890" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Nama organisasi</span>
                <input v-model="form.organizationName" class="input-field" type="text" placeholder="PT Ambulans Sejahtera" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Nama legal</span>
                <input v-model="form.legalName" class="input-field" type="text" placeholder="Nama legal organisasi">
              </label>
              <label class="grid gap-2 label-text">
                <span>Kota operasional</span>
                <input v-model="form.city" class="input-field" type="text" placeholder="Depok" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Radius jangkauan (km)</span>
                <input v-model.number="form.operationalRadiusKm" class="input-field" type="number" min="1" placeholder="15" required>
              </label>
            </div>
          </section>

          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-4 flex items-start gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-2xl bg-warning-50 text-warning-600">
                <AppIcon name="document" size="sm" />
              </span>
              <div>
                <p class="section-label">Dokumen legal</p>
                <p class="mt-1 text-sm text-gray-600">Upload dokumen utama agar tim admin bisa memverifikasi akun.</p>
              </div>
            </div>

            <div class="grid gap-3">
              <label class="grid gap-2 rounded-2xl border border-gray-200 bg-white p-3">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <span class="block text-sm font-bold text-gray-900">Upload STNK</span>
                    <span class="block text-xs text-gray-500">PDF atau gambar kendaraan</span>
                  </div>
                  <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                    <AppIcon name="documentUpload" size="sm" />
                  </span>
                </div>
                <input
                  :disabled="!canEditOnboarding"
                  class="mt-1 text-sm text-gray-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed"
                  type="file"
                  accept=".pdf,image/*"
                  @change="uploadDocument($event, 'stnk')"
                >
              </label>
              <p v-if="form.stnkUrl" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">STNK terunggah.</p>

              <label class="grid gap-2 rounded-2xl border border-gray-200 bg-white p-3">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <span class="block text-sm font-bold text-gray-900">Upload SIO</span>
                    <span class="block text-xs text-gray-500">Surat izin operasional</span>
                  </div>
                  <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                    <AppIcon name="shield" size="sm" />
                  </span>
                </div>
                <input
                  :disabled="!canEditOnboarding"
                  class="mt-1 text-sm text-gray-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed"
                  type="file"
                  accept=".pdf,image/*"
                  @change="uploadDocument($event, 'sio')"
                >
              </label>
              <p v-if="form.sioUrl" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">SIO terunggah.</p>

              <label class="grid gap-2 rounded-2xl border border-gray-200 bg-white p-3">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <span class="block text-sm font-bold text-gray-900">Upload foto armada</span>
                    <span class="block text-xs text-gray-500">Foto utama unit ambulans</span>
                  </div>
                  <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
                    <AppIcon name="ambulance" size="sm" />
                  </span>
                </div>
                <input
                  :disabled="!canEditOnboarding"
                  class="mt-1 text-sm text-gray-500 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-blue-600 disabled:cursor-not-allowed"
                  type="file"
                  accept=".pdf,image/*"
                  @change="uploadDocument($event, 'fleet-photo')"
                >
              </label>
              <p v-if="form.fleetPhotoUrl" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">Foto armada terunggah.</p>

              <p v-if="state.uploading" class="rounded-2xl bg-warning-50 px-4 py-3 text-sm text-warning-700">
                Mengunggah {{ state.uploading }}...
              </p>
            </div>
          </section>

          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-4 flex items-start justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="grid h-10 w-10 place-items-center rounded-2xl bg-success-50 text-success-600">
                  <AppIcon name="banknotes" size="sm" />
                </span>
                <div>
                  <p class="section-label">Range harga layanan</p>
                  <p class="mt-1 text-sm text-gray-600">Atur kisaran harga per kategori layanan.</p>
                </div>
              </div>
              <span class="pill badge-info">3 layanan</span>
            </div>

            <div class="grid gap-3">
              <article
                v-for="rule in form.priceRules"
                :key="rule.serviceType"
                class="rounded-2xl border border-gray-200 bg-gray-50/70 p-4"
              >
                <div class="mb-3 flex items-center justify-between gap-3">
                  <strong class="text-sm font-extrabold text-gray-900">{{ serviceLabels[rule.serviceType] }}</strong>
                  <span class="pill bg-white text-gray-700">{{ rule.serviceType }}</span>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <label class="grid gap-2 label-text">
                    <span>Harga minimum</span>
                    <input v-model.number="rule.minAmount" class="input-field" type="number" min="0" required>
                  </label>
                  <label class="grid gap-2 label-text">
                    <span>Harga maksimum</span>
                    <input v-model.number="rule.maxAmount" class="input-field" type="number" min="0" required>
                  </label>
                </div>
              </article>
            </div>
          </section>

          <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
            <div class="mb-4 flex items-start gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                <AppIcon name="fleet" size="sm" />
              </span>
              <div>
                <p class="section-label">Armada awal</p>
                <p class="mt-1 text-sm text-gray-600">Siapkan unit pertama yang akan tampil di katalog AmbulansKu.</p>
              </div>
            </div>

            <div class="grid gap-3">
              <label class="grid gap-2 label-text">
                <span>Kode unit</span>
                <input v-model="form.initialUnit.unitCode" class="input-field" type="text" placeholder="AMB-01" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Jenis layanan utama</span>
                <select v-model="form.initialUnit.serviceType" class="input-field">
                  <option value="darurat">Darurat</option>
                  <option value="terjadwal">Terjadwal</option>
                  <option value="jenazah">Jenazah</option>
                </select>
              </label>
              <label class="grid gap-2 label-text">
                <span>Tingkat support</span>
                <input v-model="form.initialUnit.supportLevel" class="input-field" type="text" placeholder="Basic life support" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Tag layanan</span>
                <input v-model="form.initialUnit.badgeLabel" class="input-field" type="text" placeholder="Siap jalan">
              </label>
              <label class="grid gap-2 label-text">
                <span>No. polisi</span>
                <input v-model="form.initialUnit.plateNumber" class="input-field" type="text" placeholder="B 1234 XYZ">
              </label>
              <label class="grid gap-2 label-text">
                <span>Base area</span>
                <input v-model="form.initialUnit.baseArea" class="input-field" type="text" placeholder="Depok" required>
              </label>
              <label class="grid gap-2 label-text">
                <span>Warna kartu</span>
                <select v-model="form.initialUnit.cardColor" class="input-field">
                  <option value="mint">Mint</option>
                  <option value="sand">Sand</option>
                </select>
              </label>
            </div>
          </section>

          <p v-if="state.error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm text-error-700">{{ state.error }}</p>
          <p v-if="state.success" class="rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-700">{{ state.success }}</p>

          <button class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)] disabled:opacity-70" :disabled="!canEditOnboarding || state.saving">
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
