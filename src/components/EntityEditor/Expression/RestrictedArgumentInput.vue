<template>
  <div @click.stop @keydown.enter.stop @keyup.enter.stop>
    <span v-if="expand">{{ '&nbsp;'.repeat(indentLevel * indent) }}</span><!--
    --><template v-if="argumentRule.kind === 'entity'">
      <entity-chip
        :entity-id="modelValue?.entityId"
        :entity-types="[EntityType.CompositeConcept, EntityType.SingleConcept]"
        :organisation-id="organisationId"
        :repository-id="repositoryId"
        :label="argumentRule.label"
        :disable="readonly"
        :changeable="!readonly"
        dense
        @entity-clicked="$emit('entityClicked', $event)"
        @entity-set="$emit('update:modelValue', $event ? { entityId: $event.id } : {})"
      />
      <div v-if="ruleError" class="text-negative text-caption">{{ ruleError }}</div>
      <pre v-if="ruleError && modelValue && Object.keys(modelValue).length" class="text-caption">{{
        JSON.stringify(modelValue, null, 2)
      }}</pre>
    </template>
    <span
      v-else
      :class="{ clickable: !readonly, 'text-negative': !!numericError }"
      :title="numericError || numericLabel"
      :role="readonly ? undefined : 'button'"
      :tabindex="readonly ? undefined : 0"
      @keydown.enter.stop.prevent="numericPopup?.show()"
    >
      {{ numericDisplay }}
      <q-popup-edit
        v-if="!readonly"
        ref="numericPopup"
        v-slot="scope"
        :model-value="numericLiteralNumber(modelValue)"
        :cover="false"
        :validate="validateNumericLiteral"
        @update:model-value="setNumericLiteral($event)"
      >
        <div @click.stop @keydown.enter.stop @keyup.enter.stop>
          <q-input
            v-model="scope.value"
            :label="numericLabel"
            type="number"
            :step="argumentRule.integer ? '1' : 'any'"
            dense
            autofocus
            :error="!!numericDraftError(scope.value)"
            :error-message="numericDraftError(scope.value)"
            @keyup.enter.stop="scope.set()"
          >
            <template #after>
              <q-btn
                flat
                dense
                icon="check"
                :disable="!scope.validate(scope.value)"
                @click="scope.set()"
              />
            </template>
          </q-input>
          <q-list v-if="argumentRemovable" dense>
            <q-item v-close-popup clickable @click="clear()">
              <q-item-section>{{ t('remove') }}</q-item-section>
            </q-item>
          </q-list>
        </div>
      </q-popup-edit>
    </span>
    <slot name="append" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DataType, EntityType, type Expression, type NumberValue } from '@onto-med/top-api'
import { QPopupEdit } from 'quasar'
import EntityChip from 'src/components/EntityEditor/EntityChip.vue'
import { type ArgumentRule, argumentError, numericLiteralNumber } from './conceptArgumentRules'
import { getConceptFunctionHelp } from './conceptFunctionHelp'

const props = defineProps({
  modelValue: {
    type: Object as () => Expression,
    default: () => ({}),
  },
  argumentRule: {
    type: Object as () => ArgumentRule,
    required: true,
  },
  argumentContext: Array as () => Expression[],
  argumentRemovable: Boolean,
  readonly: Boolean,
  expand: Boolean,
  indent: {
    type: Number,
    default: 2,
  },
  indentLevel: {
    type: Number,
    default: 0,
  },
  organisationId: String,
  repositoryId: String,
})

const emit = defineEmits(['update:modelValue', 'entityClicked'])
const { t, locale } = useI18n()
const conceptHelp = computed(() => getConceptFunctionHelp(locale.value))
const ruleError = computed(() => numericArgumentError(props.modelValue))
const numericPopup = ref<QPopupEdit>()
const numericLabel = computed(() => props.argumentRule.label)
const numericError = computed(() => numericArgumentError(props.modelValue))
const numericDisplay = computed(() => {
  if (!numericError.value) return numericLiteralNumber(props.modelValue)
  return `[${Object.keys(props.modelValue).length ? t('invalid') : numericLabel.value}]`
})

function clear(): void {
  emit('update:modelValue', undefined)
}

function numericArgument(value: string | number | null | undefined): Expression {
  return value === null || value === undefined || String(value).trim() === ''
    ? {}
    : { values: [{ dataType: DataType.Number, value: Number(value) } as NumberValue] }
}

function numericArgumentError(argument: Expression): string | undefined {
  const error = argumentError(props.argumentRule, argument, props.argumentContext)
  if (error === 'number') return `${t('invalid')}: ${t('number')}`
  return error ? conceptHelp.value.errors[error] : undefined
}

function numericDraftError(value: string | number | null | undefined): string | undefined {
  return numericArgumentError(numericArgument(value))
}

function validateNumericLiteral(value: string | number | null | undefined): boolean {
  return !numericDraftError(value)
}

function setNumericLiteral(value: string | number | null | undefined) {
  if (!props.readonly && validateNumericLiteral(value))
    emit('update:modelValue', numericArgument(value))
}
</script>

<style lang="scss" scoped>
.clickable {
  display: inline;
  &:hover {
    cursor: pointer;
    color: var(--q-primary);
    font-weight: 900;
  }
}
</style>
