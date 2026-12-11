<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card class="concept-function-help">
      <q-card-section class="text-h6">{{ title }}</q-card-section>
      <q-card-section class="concept-function-help__body">
        <!-- The formatter escapes all text and metadata before adding its own markup. -->
        <div v-html="body" />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat :label="t('close')" color="primary" @click="onDialogOK()" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import type { ExpressionFunction } from '@onto-med/top-api'
import { useDialogPluginComponent } from 'quasar'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { getConceptFunctionDoc } from './conceptFunctionHelp'

const props = defineProps<{ selectedFunction?: ExpressionFunction }>()
defineEmits([...useDialogPluginComponent.emits])

const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent()
const { t, locale } = useI18n()
const title = computed(
  () => props.selectedFunction?.title || props.selectedFunction?.id || t('documentation'),
)
const body = computed(() => getConceptFunctionDoc(locale.value, props.selectedFunction))
</script>

<style lang="scss" scoped>
.concept-function-help {
  display: flex;
  flex-direction: column;
  width: 640px;
  max-width: calc(100vw - 48px);
  max-height: 80vh;
  overflow-wrap: anywhere;

  > :not(.concept-function-help__body) {
    flex-shrink: 0;
  }
}

.concept-function-help__body {
  overflow-y: auto;
  min-height: 0;

  :deep(code) {
    background: rgba(127, 127, 127, 0.12);
    border-radius: 3px;
    padding: 0 0.2em;
  }
}
</style>
