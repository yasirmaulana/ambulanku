<script setup lang="ts">
import type { AuthProfileForm } from "~/types/domain"
import type { AppIconName } from "~/utils/icons"
import { FetchError } from "ofetch"

const { session, profile, initAuth, requestOtp, verifyOtp, signOut } =
  useSupabaseAuth()

const form = reactive<AuthProfileForm>({
  fullName: "",
  phone: "",
  email: ""
})
const otpCode = ref("")
const otpStep = ref<"request" | "verify">("request")
const otpMeta = reactive({
  phone: "",
  expiresAt: ""
})

const state = reactive({
  sending: false,
  message: "",
  error: ""
})

const phoneFieldError = computed(() =>
  state.error.toLowerCase().includes("nomor") ? state.error : ""
)

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Riwayat", icon: "history", to: "/riwayat" },
  { label: "Akun", icon: "account", to: "/auth" },
  { label: "Mitra", icon: "partner", to: "/mitra" }
]

function getRequestErrorMessage(
  error: unknown,
  fallbackMessage: string,
  context: "request" | "verify"
) {
  const statusMessage =
    error instanceof FetchError
      ? (error.data?.statusMessage as string | undefined) ?? error.statusMessage
      : error instanceof Error
        ? error.message
        : ""

  if (!statusMessage) {
    return fallbackMessage
  }

  if (context === "verify") {
    if (statusMessage.includes("Kode OTP tidak valid")) {
      return "Kode OTP yang Anda masukkan belum cocok. Periksa lagi 6 digit kode WhatsApp Anda."
    }

    if (statusMessage.includes("OTP sudah kedaluwarsa")) {
      return "Kode OTP sudah kedaluwarsa. Minta kode baru lalu coba lagi."
    }

    if (statusMessage.includes("OTP ini sudah digunakan")) {
      return "Kode OTP ini sudah pernah dipakai. Minta kode baru untuk melanjutkan login."
    }

    if (statusMessage.includes("Percobaan OTP terlalu banyak")) {
      return "Terlalu banyak percobaan OTP. Tunggu sebentar lalu minta kode baru."
    }
  }

  if (context === "request") {
    if (statusMessage.includes("Nomor WhatsApp ini sudah dipakai akun lain")) {
      return "Nomor WhatsApp ini sudah terhubung ke akun lain. Gunakan nomor lain atau masuk dengan akun yang sesuai."
    }
  }

  return statusMessage
}

onMounted(async () => {
  await initAuth()
})

async function submitOtpRequest() {
  state.sending = true
  state.error = ""
  state.message = ""

  try {
    const response = await requestOtp({
      fullName: form.fullName,
      phone: form.phone
    })

    otpStep.value = "verify"
    otpMeta.phone = response.phone ?? form.phone
    otpMeta.expiresAt = response.expiresAt ?? ""
    otpCode.value = ""
    state.message =
      "Kode OTP sudah dikirim ke WhatsApp Anda. Masukkan 6 digit kode untuk menyelesaikan login."
  } catch (error) {
    state.error = getRequestErrorMessage(
      error,
      "Gagal mengirim OTP WhatsApp.",
      "request"
    )
  } finally {
    state.sending = false
  }
}

async function submitOtpVerification() {
  state.sending = true
  state.error = ""
  state.message = ""

  try {
    await verifyOtp({
      fullName: form.fullName,
      phone: otpMeta.phone || form.phone,
      otp: otpCode.value
    })
    state.message = "Login berhasil. Session WhatsApp OTP sudah aktif."
  } catch (error) {
    state.error = getRequestErrorMessage(error, "Verifikasi OTP gagal.", "verify")
  } finally {
    state.sending = false
  }
}
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(250,188,63,0.16),transparent_28%),radial-gradient(circle_at_top_right,rgba(24,29,39,0.08),transparent_24%),linear-gradient(180deg,#fffbf5_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="Akun AmbulansKu"
      subtitle="Masuk pasien · OTP WhatsApp"
      back-to="/"
      action-to="/cari"
      action-label="Pemesanan"
      action-icon="external"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="surface-card border-white/70 bg-white/90 p-5 backdrop-blur min-[460px]:p-6">
          <template v-if="session.isAuthenticated">
            <p class="section-label">Akun aktif</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              Anda sudah masuk ke AmbulansKu.
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              Session pasien sudah aktif. Anda bisa lanjut membuat order, membuka area mitra,
              atau keluar dari akun ini.
            </p>
          </template>
          <template v-else>
            <p class="section-label">Login pasien</p>
            <h2 class="mt-2 text-[1.55rem] font-extrabold leading-tight tracking-[-0.03em] text-gray-900 min-[460px]:text-[1.75rem]">
              Akses AmbulansKu dengan OTP WhatsApp.
            </h2>
            <p class="mt-3 text-sm leading-6 text-gray-600">
              Masukkan nama lengkap dan nomor WhatsApp. Sistem akan mengirim kode OTP
              untuk login atau registrasi otomatis.
            </p>
            <p class="mt-3 rounded-2xl bg-warning-50 px-4 py-3 text-sm leading-6 text-warning-700">
              Nomor WhatsApp harus unik per akun dan tidak bisa dipakai oleh dua pengguna berbeda.
            </p>
          </template>
        </section>

        <section class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5">
          <template v-if="session.isAuthenticated">
            <p class="section-label">Session aktif</p>
            <h2 class="mt-2 text-2xl font-black tracking-[-0.03em] text-gray-900">
              {{ profile?.fullName ?? profile?.phone ?? "Pengguna AmbulansKu" }}
            </h2>
            <p class="text-sm text-gray-500">{{ profile?.phone }}</p>
            <p class="text-sm text-gray-500">Role: {{ profile?.role ?? "patient" }}</p>
            <p class="mt-3 rounded-2xl bg-success-50 px-4 py-3 text-sm leading-6 text-success-700">
              Anda sudah login. Sekarang Anda bisa kembali ke halaman pemesanan dan
              membuat order yang tersimpan ke database.
            </p>
            <div class="grid gap-3">
              <NuxtLink class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)]" to="/cari">
                Lanjut pesan ambulans
              </NuxtLink>
              <NuxtLink
                v-if="profile?.role === 'partner_admin' || profile?.role === 'admin' || profile?.role === 'operator'"
                class="btn-secondary inline-flex items-center justify-center !rounded-2xl !border-blue-100 !bg-blue-50 !px-4 !py-3 text-sm !font-bold !text-blue-600"
                to="/mitra"
              >
                Buka area mitra
              </NuxtLink>
              <NuxtLink
                v-if="profile?.role === 'admin' || profile?.role === 'operator'"
                class="btn-secondary inline-flex items-center justify-center !rounded-2xl !border-blue-100 !bg-blue-50 !px-4 !py-3 text-sm !font-bold !text-blue-600"
                to="/admin"
              >
                Buka panel admin
              </NuxtLink>
              <button class="btn-secondary inline-flex items-center justify-center !rounded-2xl !border-blue-100 !bg-blue-50 !px-4 !py-3 text-sm !font-bold !text-blue-600" @click="signOut()">
                Keluar
              </button>
            </div>
          </template>

          <form v-else-if="otpStep === 'request'" class="grid gap-4" @submit.prevent="submitOtpRequest">
            <label class="grid gap-2 label-text">
              <span>Nama lengkap</span>
              <input v-model="form.fullName" class="input-field" type="text" placeholder="Rizky Darmawan" required>
            </label>
            <label class="grid gap-2 label-text">
              <span>Nomor WhatsApp</span>
              <input
                v-model="form.phone"
                class="input-field"
                :class="phoneFieldError ? 'input-field--error' : ''"
                type="tel"
                placeholder="081234567890"
                required
              >
            </label>

            <p v-if="state.message" class="rounded-2xl bg-success-50 px-4 py-3 text-sm leading-6 text-success-700">{{ state.message }}</p>
            <p v-if="state.error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm leading-6 text-error-700">{{ state.error }}</p>

            <button class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)] disabled:opacity-70" :disabled="state.sending">
              {{ state.sending ? "Mengirim..." : "Kirim OTP WhatsApp" }}
            </button>
          </form>

          <form v-else class="grid gap-4" @submit.prevent="submitOtpVerification">
            <div class="rounded-2xl bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-700">
              OTP dikirim ke <strong>{{ otpMeta.phone || form.phone }}</strong>. Masukkan
              kode 6 digit yang Anda terima di WhatsApp.
            </div>

            <label class="grid gap-2 label-text">
              <span>Kode OTP</span>
              <input
                v-model="otpCode"
                class="input-field"
                type="text"
                inputmode="numeric"
                maxlength="6"
                placeholder="123456"
                required
              >
            </label>

            <p v-if="state.message" class="rounded-2xl bg-success-50 px-4 py-3 text-sm leading-6 text-success-700">{{ state.message }}</p>
            <p v-if="state.error" class="rounded-2xl bg-error-50 px-4 py-3 text-sm leading-6 text-error-700">{{ state.error }}</p>

            <button class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)] disabled:opacity-70" :disabled="state.sending">
              {{ state.sending ? "Memverifikasi..." : "Verifikasi OTP" }}
            </button>

            <button
              class="btn-secondary inline-flex items-center justify-center !rounded-2xl !border-blue-100 !bg-blue-50 !px-4 !py-3 text-sm !font-bold !text-blue-600"
              type="button"
              @click="otpStep = 'request'; otpCode = ''; state.error = ''; state.message = ''"
            >
              Ganti nomor WhatsApp
            </button>
          </form>
        </section>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
