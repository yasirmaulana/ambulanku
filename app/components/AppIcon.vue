<script setup lang="ts">
import type { AppIconName } from "~/utils/icons"

const props = withDefaults(defineProps<{
  name: AppIconName
  size?: "xs" | "sm" | "md" | "lg" | "xl"
  class?: string
}>(), {
  size: "md",
  class: ""
})

const sizeClasses = {
  xs: "h-4 w-4 stroke-[1.9]",
  sm: "h-5 w-5 stroke-[1.85]",
  md: "h-[1.375rem] w-[1.375rem] stroke-[1.8]",
  lg: "h-6 w-6 stroke-[1.75]",
  xl: "h-7 w-7 stroke-[1.7]"
} as const
</script>

<template>
  <component
    :is="resolveIcon(props.name)"
    :class="[sizeClasses[props.size], 'shrink-0', props.class]"
    aria-hidden="true"
  />
</template>
