<template>
  <q-page class="q-pa-md q-gutter-md">
    <q-card>
      <q-card-section class="document-search-title">
        <div class="text-h6">
          {{ t('documentSearch.title') }}
        </div>
        <q-chip v-if="query" square removable @remove="resetPage">
          {{ t('dataOfQuery', { thing: query.name || query.id }) }}
          ({{ t('dataSource') }}:&nbsp;
          <span v-if="dataSource">{{ t('quoteThing', { thing: dataSource.id }) }}</span>
          <i v-else class="text-negative">{{ t('unavailable') }}</i
          >)
        </q-chip>

        <div v-else class="row no-wrap q-gutter-x-md">
        <q-select
          v-model="dataSource"
          :options="dataSources"
          :label="t('dataSource')"
          :error="!dataSource"
          dense
          hide-bottom-space
          class="col data-source-select"
        >
          <template #option="scope">
            <q-item v-bind="scope.itemProps">
              <q-item-section>
                {{ scope.opt.title || scope.opt.id }}
              </q-item-section>
            </q-item>
          </template>
          <template #selected-item="scope">
            {{ scope.opt.title || scope.opt.id }}
          </template>
        </q-select>
        <q-select
          v-if="!query"
          v-model="selectedIndex"
          :options="indexOptions"
          label="Index / collection"
          :disable="!dataSource"
          :error="!!dataSource && !selectedIndex"
          dense
          hide-bottom-space
          class="col data-source-select"
        />
        <q-select
          v-if="!query"
          v-model="selectedProcessId"
          :options="analysisOptions"
          label="NLP analysis (optional)"
          :disable="!dataSource || !selectedIndex || analysesLoading"
          :loading="analysesLoading"
          emit-value
          map-options
          dense
          hide-bottom-space
          class="col data-source-select"
        />
        </div>
        <div v-if="!query" class="text-grey q-mt-sm">{{ analysisMessage }}</div>
        <div v-if="dataSource && !query && !indexOptions.length" class="text-negative q-mt-sm">
          No authorized indices are available for this source.
        </div>
      </q-card-section>
      <q-separator />

      <q-card-section class="q-pa-none">
        <document-search-form
          :query="query"
          :data-source="dataSource"
          :selected-index="selectedIndex"
          :selected-analysis="selectedAnalysis"
          :document-filter="documentIds"
          :document-query-offsets="documentOffsets"
          :with-rag="env.RAG_ENABLED"
          class="cluster-form"
          @clear-query="resetPage()"
          @analyses-changed="reloadAnalyses()"
        />
      </q-card-section>
    </q-card>
  </q-page>
</template>

<script setup lang="ts">
import DocumentSearchForm from 'components/Documents/DocumentSearchForm.vue'
import { useI18n } from 'vue-i18n'
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DataSource, Query, QueryType } from '@onto-med/top-api'
import { ConceptPipelineApiKey, QueryApiKey } from 'src/boot/axios'
import { isCompatibleAnalysis, isServerBinding, soleAnalysis, type VerifiedAnalysis } from 'src/utils/analysisSelection'
import useNotify from 'src/mixins/useNotify'
import { useRouter } from 'vue-router'
import { useMeta } from 'quasar'
import { env } from 'src/config'

const props = defineProps({
  organisationId: String,
  repositoryId: String,
  queryId: String,
})

const { t } = useI18n()
const { renderError } = useNotify()
const dataSource = ref<DataSource>()
const dataSources = ref<DataSource[]>([])
const selectedIndex = ref<string>()
// JSON responses contain arrays even though the generated model declares a Set.
const indexOptions = computed(() => {
  const indices: unknown = dataSource.value?.indices
  const values = indices instanceof Set ? [...indices] : Array.isArray(indices) ? indices : []
  return [...new Set(values.filter(
    (value): value is string => typeof value === 'string' && value.trim().length > 0,
  ))]
})
watch(
  dataSource,
  () => {
    selectedIndex.value = indexOptions.value.length === 1 ? indexOptions.value[0] : undefined
  },
  { flush: 'sync' },
)
const conceptPipelineApi = inject(ConceptPipelineApiKey)
const analyses = ref<VerifiedAnalysis[]>([])
// Blank is an explicit None option, never a valid process ID.
const selectedProcessId = ref('')
const analysesLoading = ref(false)
const analysisLoadError = ref('')
const unavailableBindings = ref(0)
let analysisRequest = 0
const compatibleAnalyses = computed(() => analyses.value.filter((analysis) =>
  isCompatibleAnalysis(analysis, dataSource.value?.id, selectedIndex.value)))
const selectedAnalysis = computed(() => compatibleAnalyses.value.find(
  (analysis) => analysis.processId === selectedProcessId.value))
const analysisOptions = computed(() => [
  { label: 'None — ordinary documents only', value: '' },
  ...compatibleAnalyses.value.map((analysis) => ({
    label: `${analysis.processId} — ${analysis.binding.dataSourceId} / ${analysis.binding.index}`,
    value: analysis.processId,
  })),
])
const analysisMessage = computed(() => {
  if (analysesLoading.value) return 'Verifying stored analysis bindings…'
  if (analysisLoadError.value) return analysisLoadError.value
  const unavailable = unavailableBindings.value
    ? ` ${unavailableBindings.value} analysis binding(s) unavailable; not inferred.` : ''
  if (selectedAnalysis.value)
    return 'Stored input matches this source/selection; graph availability is checked separately.' + unavailable
  return 'Select a compatible analysis for graph filtering/highlighting. None keeps ordinary browsing.' +
    (!compatibleAnalyses.value.length ? ' No verified compatible analysis is available.' : '') + unavailable
})
watch([() => dataSource.value?.id, selectedIndex], () => { void reloadAnalyses() }, { flush: 'sync' })
onBeforeUnmount(() => { ++analysisRequest })

async function reloadAnalyses() {
  const request = ++analysisRequest
  const source = dataSource.value?.id
  const index = selectedIndex.value
  selectedProcessId.value = ''
  analyses.value = []
  analysisLoadError.value = ''
  unavailableBindings.value = 0
  analysesLoading.value = false
  if (!source || !index) return
  if (!conceptPipelineApi) {
    analysisLoadError.value = 'Analysis metadata is unavailable; ordinary browsing remains available.'
    return
  }
  analysesLoading.value = true
  try {
    const response = await conceptPipelineApi.getConceptGraphPipelines()
    if (request !== analysisRequest) return
    const processIds = [...new Set(response.data.map((pipeline) => pipeline.pipelineId)
      .filter((id) => typeof id === 'string' && id.trim().length > 0))]
    const verified = await Promise.all(processIds.map(async (processId) => {
      try {
        const binding = await conceptPipelineApi.getConceptGraphPipelineInput(processId)
        return isServerBinding(binding.data) ? { processId, binding: binding.data } : undefined
      } catch {
        return undefined // Missing/unsupported metadata must never be guessed from the ID.
      }
    }))
    if (request !== analysisRequest) return
    analyses.value = verified.filter((analysis): analysis is VerifiedAnalysis => !!analysis)
    unavailableBindings.value = processIds.length - analyses.value.length
    selectedProcessId.value = soleAnalysis(compatibleAnalyses.value) ?? ''
  } catch {
    if (request === analysisRequest)
      analysisLoadError.value = 'Analysis list unavailable; graph controls are disabled. Ordinary browsing remains available.'
  } finally {
    if (request === analysisRequest) analysesLoading.value = false
  }
}

const queryApi = inject(QueryApiKey)
const query = ref<Query>()
const documentIds = ref<Array<string>>()
const documentOffsets = ref<{ [key: string]: string[] }>()
const router = useRouter()

useMeta({ title: t('documentSearch.title') })

watch(
  () => props.queryId,
  () => loadQuery(),
)

onMounted(() => {
  reloadDataSources()
  loadQuery()
})

function setUpSQResults() {
  if (!props.organisationId || !props.repositoryId || !props.queryId) return
  queryApi
    ?.getQueryResultIds(props.organisationId, props.repositoryId, props.queryId)
    .then((r) => {
      for (const id of Object.keys(r.data)) {
        documentIds.value?.push(id)
      }
      documentOffsets.value = r.data
    })
    .catch((e: Error) => renderError(e))

  if (!query.value) return
  queryApi
    ?.getDataSources(QueryType.Concept)
    .then((r) => {
      dataSource.value = r.data.find((d) => d.id === query.value?.dataSource)
    })
    .catch((e: Error) => renderError(e))
}

function reloadDataSources() {
  queryApi
    ?.getDataSources(QueryType.Concept)
    .then((r) => (dataSources.value = r.data))
    .catch((e: Error) => renderError(e))
}

function loadQuery() {
  query.value = undefined
  documentIds.value = []
  if (props.organisationId && props.repositoryId && props.queryId)
    queryApi
      ?.getQueryById(props.organisationId, props.repositoryId, props.queryId)
      .then((r) => {
        query.value = r.data
        dataSource.value = dataSources.value.find((d) => d.id == r.data.dataSource)
      })
      .then(setUpSQResults)
      .catch((e: Error) => renderError(e))
}

function resetPage() {
  query.value = undefined
  documentIds.value = []
  documentOffsets.value = undefined
  void router.push({ name: 'documentSearch' })
}
</script>

<style lang="scss" scoped>
.document-search-title {
  min-height: 104px;
}
.data-source-select {
  min-width: 0;
}
</style>
