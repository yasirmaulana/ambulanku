<script setup lang="ts">
import { serviceOptions } from "~/data/mock"

const { session, profile, initAuth, signOut } = useSupabaseAuth()

const navItems = [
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
  <main class="grid h-dvh min-h-dvh justify-items-center overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(234,77,71,0.14),transparent_28%),radial-gradient(circle_at_top_right,rgba(43,104,201,0.12),transparent_24%),linear-gradient(180deg,#fff8f0_0%,#f4efe6_100%)] p-0">
    <PhoneShell
      title="AmbulansKu"
      subtitle="Lokasi aktif · Depok"
      action-to="/auth"
      action-label="Buka login"
      action-icon="login"
    >
      <div class="grid gap-4 px-4 py-5 min-[460px]:gap-5 min-[460px]:px-5 min-[460px]:py-6">
        <section class="flex items-center justify-between gap-3 rounded-[22px] border border-white/70 bg-white/80 px-4 py-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur min-[460px]:rounded-[26px] min-[460px]:px-5">
          <template v-if="session.isAuthenticated">
            <div>
              <p class="m-0 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Akun aktif</p>
              <strong class="mt-1 block text-sm font-extrabold text-stone-900">{{ profile?.fullName ?? session.email }}</strong>
              <p class="m-0 mt-1 text-xs text-stone-500">
                Role: {{ profile?.role ?? "patient" }}
              </p>
            </div>
            <button class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-600" @click="signOut()">Keluar</button>
          </template>
          <template v-else>
            <div>
              <p class="m-0 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Belum login</p>
              <strong class="mt-1 block text-sm font-extrabold text-stone-900">Masuk dulu agar order tersimpan ke akun Anda</strong>
            </div>
            <NuxtLink class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-600" to="/auth">Login</NuxtLink>
          </template>
        </section>

        <section class="flex items-center justify-between gap-3 min-[460px]:gap-4">
          <div>
            <p class="m-0 text-sm text-stone-500">Lokasi kamu</p>
            <h2 class="mt-1 text-[2rem] font-black tracking-[-0.03em] text-stone-900 min-[460px]:text-[2.25rem]">Depok, Jawa Barat</h2>
          </div>
          <div class="grid h-11 w-11 place-items-center rounded-full bg-blue-100 text-sm font-extrabold text-blue-600 shadow-inner min-[460px]:h-12 min-[460px]:w-12">RD</div>
        </section>

        <section class="map-card rounded-[26px] border border-white/70 shadow-[0_18px_36px_rgba(59,42,32,0.08)] min-[460px]:min-h-[170px]">
          <div class="map-card__grid" />
          <div class="map-card__pin map-card__pin--a" />
          <div class="map-card__pin map-card__pin--b" />
          <div class="map-card__pin map-card__pin--c" />
        </section>

        <section>
          <p class="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Butuh bantuan?</p>
          <div class="grid grid-cols-3 gap-3 min-[460px]:gap-4">
            <article
              v-for="service in serviceOptions"
              :key="service.id"
              class="grid min-h-[132px] content-start gap-3 rounded-[24px] border border-stone-200/80 bg-white/75 p-3.5 shadow-[0_10px_22px_rgba(59,42,32,0.05)] backdrop-blur transition min-[460px]:min-h-[152px] min-[460px]:gap-4 min-[460px]:p-4"
              :class="service.active ? 'border-rose-300 bg-rose-50/90 shadow-[0_14px_26px_rgba(234,77,71,0.12)]' : ''"
            >
              <span class="grid h-9 w-9 place-items-center rounded-xl bg-rose-100 text-rose-500 min-[460px]:h-10 min-[460px]:w-10">
                <AppIcon :name="service.icon" size="sm" />
              </span>
              <strong class="text-lg font-extrabold tracking-[-0.02em] text-stone-900 min-[460px]:text-[1.15rem]">{{ service.title }}</strong>
              <small class="block text-[0.92rem] leading-5 text-stone-600 min-[460px]:text-[0.98rem]">{{ service.subtitle }}</small>
            </article>
          </div>
        </section>

        <NuxtLink class="inline-flex items-center justify-center rounded-[20px] bg-gradient-to-b from-rose-500 to-rose-600 px-5 py-4 text-base font-extrabold text-white shadow-[0_18px_32px_rgba(234,77,71,0.28)] min-[460px]:rounded-[24px] min-[460px]:px-6 min-[460px]:py-5" to="/cari">
          Cari ambulans terdekat
        </NuxtLink>

        <section
          v-if="session.isAuthenticated && (profile?.role === 'partner_admin' || profile?.role === 'admin' || profile?.role === 'operator')"
          class="rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-[0_14px_30px_rgba(59,42,32,0.08)] backdrop-blur min-[460px]:p-5"
        >
          <p class="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500">Area operasional</p>
          <div class="grid grid-cols-2 gap-3 min-[460px]:gap-4">
            <NuxtLink class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-3 py-3 text-sm font-bold text-blue-600 min-[460px]:py-3.5" to="/mitra">Buka mitra</NuxtLink>
            <NuxtLink
              v-if="profile?.role === 'admin' || profile?.role === 'operator'"
              class="inline-flex items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 px-3 py-3 text-sm font-bold text-blue-600 min-[460px]:py-3.5"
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
