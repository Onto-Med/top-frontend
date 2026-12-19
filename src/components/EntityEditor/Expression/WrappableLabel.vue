<template>
  <span
    ><template v-for="(part, index) in parts" :key="index"
      >{{ part }}<wbr v-if="index < parts.length - 1" /></template
  ></span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text?: string }>()
// Keep the original text intact; only the presentation gains word-break opportunities.
const parts = computed(() => props.text?.split(/(?<=[a-zäöüß])(?=[A-ZÄÖÜ])/u) || [])
</script>
