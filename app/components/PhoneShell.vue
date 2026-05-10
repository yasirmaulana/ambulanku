<script setup lang="ts">
import type { AppIconName } from "~/utils/icons"

const props = defineProps<{
  title: string
  subtitle?: string
  variant?: "patient" | "partner"
  backTo?: string
  actionTo?: string
  actionLabel?: string
  actionIcon?: AppIconName
}>()

const router = useRouter()

function handleBack() {
  if (props.backTo) {
    return navigateTo(props.backTo)
  }

  router.back()
}

function handleAction() {
  if (!props.actionTo) {
    return
  }

  return navigateTo(props.actionTo)
}
</script>

<template>
  <section
    class="mx-auto grid h-dvh min-h-dvh w-full max-w-[500px] grid-rows-[auto,minmax(0,1fr),auto] overflow-hidden border border-white/70 bg-[rgba(255,252,248,0.82)] shadow-[0_16px_36px_rgba(59,42,32,0.1)] backdrop-blur-2xl min-[460px]:rounded-[30px]"
  >
    <header
      class="border-b border-white/10 bg-gradient-to-b from-[#ef5952] to-[#df4c47] px-4 pb-4 pt-4 text-white min-[460px]:px-5 min-[460px]:pb-5 min-[460px]:pt-5"
      :class="variant === 'partner' ? 'from-[#2d67c9] to-[#2457ae]' : ''"
    >
      <div class="flex items-center gap-3">
        <div class="relative grid min-w-0 flex-1 gap-1" :class="{ 'pl-11': backTo }">
          <button
            v-if="backTo"
            class="absolute left-0 top-0 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-base font-extrabold text-white transition hover:bg-white/25"
            type="button"
            aria-label="Kembali"
            @click="handleBack"
          >
            <AppIcon name="back" size="sm" />
          </button>
          <p v-if="subtitle" class="m-0 text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-white/80">
            {{ subtitle }}
          </p>
          <strong class="font-['Space_Grotesk'] text-[1.32rem] font-extrabold leading-none tracking-[-0.02em]">
            {{ title }}
          </strong>
        </div>
        <span class="inline-flex items-center rounded-full bg-white/15 px-3 py-1.5 text-sm font-extrabold text-white shadow-sm">
          {{ variant === "partner" ? "Mitra" : "Siaga" }}
        </span>
        <button
          class="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-base font-extrabold text-white transition hover:bg-white/25"
          type="button"
          :aria-label="actionLabel ?? 'Aksi cepat'"
          @click="handleAction"
        >
          <AppIcon :name="actionIcon ?? 'external'" size="sm" />
        </button>
      </div>
    </header>
    <div class="min-h-0 overflow-auto overscroll-contain scrollbar-none">
      <slot />
    </div>
    <div class="min-h-0">
      <slot name="nav" />
    </div>
  </section>
</template>
