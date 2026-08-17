<script setup lang="ts">
import type { AppIconName } from "~/utils/icons"

defineProps<{
  items: Array<{
    label: string
    icon: AppIconName
    to: string
  }>
}>()

const route = useRoute()

function isActive(path: string) {
  if (path === "/") {
    return route.path === "/"
  }

  return route.path === path || route.path.startsWith(`${path}/`)
}
</script>

<template>
  <nav
    class="grid grid-cols-4 gap-1.5 border-t border-gray-200 bg-white px-3 pb-3 pt-3 shadow-[0_-10px_24px_rgba(16,24,40,0.08)] min-[460px]:gap-2 min-[460px]:px-4 min-[460px]:pb-4 min-[460px]:pt-3.5"
  >
    <NuxtLink
      v-for="(item, index) in items"
      :key="`${item.to}-${item.label}-${index}`"
      :to="item.to"
      class="grid justify-items-center gap-1.5 rounded-2xl px-1 py-2 text-[0.72rem] font-semibold text-gray-500 transition min-[460px]:gap-2 min-[460px]:py-2.5 min-[460px]:text-xs"
      :class="{
        'text-gray-900': isActive(item.to)
      }"
    >
      <span
        class="grid h-10 w-10 place-items-center rounded-2xl transition min-[460px]:h-11 min-[460px]:w-11"
        :class="{
          'bg-brand-400 text-black -translate-y-0.5': isActive(item.to),
          'bg-gray-100 text-gray-500': !isActive(item.to)
        }"
      >
        <AppIcon :name="item.icon" size="sm" />
      </span>
      <span :class="isActive(item.to) ? 'text-gray-900' : 'text-gray-500'">
        {{ item.label }}
      </span>
    </NuxtLink>
  </nav>
</template>
