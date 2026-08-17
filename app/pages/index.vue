<script setup lang="ts">
import { serviceOptions } from "~/data/mock"

const { session, profile, initAuth, signOut } = useSupabaseAuth()

import type { AppIconName } from "~/utils/icons"

const navItems: Array<{ label: string; icon: AppIconName; to: string }> = [
  { label: "Beranda", icon: "home", to: "/" },
  { label: "Riwayat", icon: "history", to: "/riwayat" },
  { label: "Pesan", icon: "order", to: "/cari" },
  { label: "Profil", icon: "partner", to: "/mitra" }
]

onMounted(async () => {
  await initAuth()
})
</script>

<template>
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(250,188,63,0.16),transparent_28%),radial-gradient(circle_at_top_right,rgba(24,29,39,0.08),transparent_24%),linear-gradient(180deg,#fffbf5_0%,#f5efe5_100%)] p-0">
    <PhoneShell
      title="AmbulansKu"
      subtitle="Lokasi aktif · Depok"
      action-to="/auth"
      action-icon="login"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="surface-card flex items-center justify-between gap-3 border-white/70 bg-white/90 px-4 py-4 backdrop-blur min-[460px]:px-5">
          <template v-if="session.isAuthenticated">
            <div>
              <p class="section-label">Akun aktif</p>
              <strong class="mt-1 block text-sm font-extrabold text-gray-900">{{ profile?.fullName ?? session.email }}</strong>
              <p class="m-0 mt-1 text-xs text-gray-500">
                Role: {{ profile?.role ?? "patient" }}
              </p>
            </div>
            <button class="btn-secondary inline-flex h-fit !rounded-2xl !border-gray-200 !bg-gray-50 !px-3 !py-2 text-sm !font-bold text-gray-900" @click="signOut()">Keluar</button>
          </template>
          <template v-else>
            <div>
              <p class="section-label">Belum login</p>
              <strong class="mt-1 block text-sm font-extrabold text-gray-900">Masuk dulu agar order tersimpan ke akun Anda</strong>
            </div>
            <NuxtLink class="btn-primary inline-flex h-fit !rounded-2xl !px-3 !py-2 text-sm" to="/auth">Login</NuxtLink>
          </template>
        </section>

        <section class="flex items-center justify-between gap-3 min-[460px]:gap-4">
          <div>
            <p class="text-sm text-gray-500">Lokasi kamu</p>
            <h2 class="mt-1 text-[2rem] font-extrabold tracking-[-0.03em] text-gray-900 min-[460px]:text-[2.25rem]">Depok, Jawa Barat</h2>
          </div>
          <div class="grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-700 shadow-inner min-[460px]:h-12 min-[460px]:w-12">RD</div>
        </section>

        <section class="map-card rounded-[26px] border border-white/70 shadow-[0_18px_36px_rgba(16,24,40,0.08)] min-[460px]:min-h-[170px]">
          <div class="map-card__grid" />
          <div class="map-card__pin map-card__pin--a" />
          <div class="map-card__pin map-card__pin--b" />
          <div class="map-card__pin map-card__pin--c" />
        </section>

        <section>
          <p class="section-label mb-3">Butuh bantuan?</p>
          <div class="grid grid-cols-3 gap-3 min-[460px]:gap-4">
            <article
              v-for="service in serviceOptions"
              :key="service.id"
              class="grid min-h-[132px] content-start gap-3 rounded-2xl border border-gray-200 bg-white/80 p-3.5 shadow-sm backdrop-blur transition hover:border-gray-300 min-[460px]:min-h-[152px] min-[460px]:gap-4 min-[460px]:p-4"
              :class="service.active ? 'border-brand-400 bg-brand-50 shadow-md' : ''"
            >
              <span class="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-600 min-[460px]:h-10 min-[460px]:w-10">
                <AppIcon :name="service.icon" size="sm" />
              </span>
              <strong class="text-lg font-extrabold tracking-[-0.02em] text-gray-900 min-[460px]:text-[1.15rem]">{{ service.title }}</strong>
              <small class="block text-[0.92rem] leading-5 text-gray-600 min-[460px]:text-[0.98rem]">{{ service.subtitle }}</small>
            </article>
          </div>
        </section>

        <NuxtLink class="btn-primary-lg inline-flex items-center justify-center !rounded-2xl !text-base !font-extrabold !text-black shadow-[0_16px_32px_rgba(178,133,45,0.28)]" to="/cari">
          Cari ambulans terdekat
        </NuxtLink>

        <section
          v-if="session.isAuthenticated && (profile?.role === 'partner_admin' || profile?.role === 'admin' || profile?.role === 'operator')"
          class="surface-card border-white/70 bg-white/90 p-4 backdrop-blur min-[460px]:p-5"
        >
          <p class="section-label mb-3">Area operasional</p>
          <div class="grid grid-cols-2 gap-3 min-[460px]:gap-4">
            <NuxtLink class="btn-secondary inline-flex !rounded-2xl !border-gray-200 !bg-gray-50 !px-3 !py-3 text-sm !font-bold !text-gray-900" to="/mitra">Buka mitra</NuxtLink>
            <NuxtLink
              v-if="profile?.role === 'admin' || profile?.role === 'operator'"
              class="btn-secondary inline-flex !rounded-2xl !border-gray-200 !bg-gray-50 !px-3 !py-3 text-sm !font-bold !text-gray-900"
              to="/admin"
            >
              Buka admin
            </NuxtLink>
          </div>
        </section>
      </div>

      <template #nav>
        <BottomNav :items="navItems" />
      </template>
    </PhoneShell>
  </main>
</template>
