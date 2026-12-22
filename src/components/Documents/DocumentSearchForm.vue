<template>
  <q-splitter v-model="splitterModel" :limits="[25, 75]">
    <template #before>
      <q-card>
        <q-card-section class="row q-pl-md q-pa-none bg-grey-1 no-wrap">
          <div class="text-subtitle2 q-py-md ellipsis">
            {{ t('concept', 2) }}
          </div>
          <q-space />
          <q-btn
            icon="refresh"
            flat
            no-caps
            no-wrap
            class="q-py-none"
            :label="t('reload')"
            :title="t('reload')"
            :aria-label="t('reload')"
            :loading="conceptsLoading"
            :disable="!conceptReloadAvailable"
            @click="reloadConcepts().catch((e: Error) => renderError(e))"
          />
          <q-separator v-if="isAdmin" vertical />
          <q-btn
            v-if="isAdmin"
            :disable="!pipelineManagementAvailable"
            flat
            no-caps
            no-wrap
            class="q-py-none"
            @click="showRegenerateDialog"
          >
            <q-icon name="update" />
            <div class="q-pl-sm gt-xs ellipsis">{{ t('conceptCluster.regenerate') }}</div>
          </q-btn>
        </q-card-section>

        <q-separator />

        <q-card-section v-if="conceptGraphApiAccessible && graphContextAvailable">
          <q-select
            :model-value="conceptMode"
            :options="conceptModeOptions"
            :label="t('selectionMode')"
            :readonly="loading"
            dense
            emit-value
            map-options
            @update:model-value="setConceptMode($event)"
          >
            <template #option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section avatar>
                  <q-icon :name="scope.opt.icon" />
                </q-item-section>
                <q-item-section>
                  <q-item-label>
                    {{ scope.opt.label }}
                  </q-item-label>
                  <q-item-label caption>
                    {{ scope.opt.description }}
                  </q-item-label>
                </q-item-section>
              </q-item>
            </template>
          </q-select>
          <q-select
            v-model="mostImportantNodes"
            :options="mostImportantNodesOptions"
            :label="t('importantNodesOnly')"
            :readonly="loading"
            dense
            emit-value
            map-options
          />
        </q-card-section>

        <q-separator v-if="conceptGraphApiAccessible" />

        <q-card-section class="q-pa-none">
          <q-scroll-area style="height: 62vh">
            <div class="column q-pa-md">
              <q-checkbox
                v-for="(concept, index) in concepts"
                :key="concept.id"
                v-model="selectedConcepts"
                :style="selectedColors[index]"
                :val="index"
                :label="concept.labels?.join(' | ')"
                :title="concept.labels?.join(' | ')"
                :disable="loading"
                class="ellipsis"
                dense
                @update:model-value="prepareSelectedConcepts()"
              />
              <div v-if="!graphContextAvailable" class="q-pa-md text-grey">
                Graph filtering and highlighting require a selected analysis with verified
                source/index binding. Ordinary browsing and import remain available.
              </div>
              <div v-else-if="!conceptGraphApiAccessible" class="q-pa-md text-grey">
                <div class="q-gutter-md text-center">
                  <div>{{ t('conceptCluster.noApiAccessible') }}</div>
                </div>
              </div>
              <div v-if="graphLoadError" class="q-pa-md text-negative">{{ graphLoadError }}</div>
              <div v-if="graphContextAvailable && conceptGraphApiAccessible && !concepts.length && !conceptsLoading" class="q-pa-md text-grey">
                <div class="q-gutter-md text-center">
                  <div>{{ t('conceptCluster.noConceptsAvailable') }}</div>
                </div>
              </div>
            </div>
          </q-scroll-area>
        </q-card-section>
        <q-inner-loading :showing="conceptsLoading" />
      </q-card>
    </template>

    <template #after>
      <q-card>
        <q-card-section class="row q-pl-md q-pa-none bg-grey-1 no-wrap">
          <div class="text-subtitle2 q-py-md ellipsis">
            {{ t('document', 2) }}
          </div>
          <q-space />
          <q-separator vertical />
          <q-btn
            v-if="withRag"
            :disable="!migrationActionsAvailable"
            flat
            no-caps
            no-wrap
            class="q-py-none"
            @click="poseQuestionToRag().catch((e: Error) => renderError(e))"
          >
            <q-icon v-if="dataSource" :style="{ color: ragColor }" name="smart_toy" />
            <q-icon v-else name="smart_toy" />
            <div class="q-pl-sm gt-xs ellipsis">{{ t('useRag') }}</div>
          </q-btn>
          <q-separator vertical />
          <q-btn
            :disable="!dataSource || !documents || provideUpload"
            flat
            no-caps
            no-wrap
            class="q-py-none"
            @click="routeToDocumentQuery"
          >
            <q-icon name="manage_search" />
            <div class="q-pl-sm gt-xs ellipsis">{{ t('buildQuery') }}</div>
          </q-btn>
        </q-card-section>

        <q-separator />

        <q-card-section class="q-pa-none">
          <div class="column q-pa-md">
            <div v-if="dataSource && documents">
              <table-with-actions
                flat
                wrap-cells
                :disable="!dataSource"
                :grid="$q.screen.xs"
                :name="t('document')"
                :page="documents"
                :row-key="documentRowKey"
                :loading="documentsLoading"
                :columns="cols"
                :create="false"
                :filterable="!query"
                :title="query ? t('documentsOf') + ': ' + query.name : undefined"
                title-class="text-body1 text-weight-medium"
                @request="
                  (name, page) => reloadDocuments(name, page).catch((e: Error) => renderError(e))
                "
                @row-clicked="chooseDocument($event).catch((e: Error) => renderError(e))"
              >
                <template v-if="query" #action-buttons>
                  <q-btn
                    icon="clear"
                    no-wrap
                    :label="t('clear')"
                    :title="t('clearDocumentQueryResult')"
                    @click="emit('clearQuery')"
                  />
                </template>
                <template #row-cells="rowCellProps">
                  <q-td :title="rowCellProps.row.id">
                    {{ rowCellProps.row.name }}
                  </q-td>
                  <q-td>
                    {{ rowCellProps.row.text }}
                  </q-td>
                </template>
              </table-with-actions>
            </div>
            <div v-else-if="provideUpload">
              <div class="q-gutter-md">
                <q-select
                  v-model="documentLanguage"
                  :options="languages"
                  :label="t('language')"
                  :error="!documentLanguage"
                  emit-value
                  map-options
                  style="max-width: 250px"
                />
                <q-file
                  v-model="filesToUpload"
                  :label="t('importThing', { thing: t('file', 2) })"
                  :readonly="isUploading"
                  clearable
                  outlined
                  multiple
                  append
                  use-chips
                  counter
                  :accept="acceptedDocumentUploadTypes"
                  :max-total-size="maxCombinedFileUploadSize"
                >
                  <template #hint>
                    {{
                      t('documentSearch.maxCombinedSize') +
                      ': ' +
                      env.MAX_COMBINED_DOCUMENTS_UPLOAD.toUpperCase()
                    }}
                  </template>
                  <template #after>
                    <q-btn
                      color="primary"
                      dense
                      icon="cloud_upload"
                      round
                      @click="uploadFiles"
                      :disable="
                        !documentLanguage || filesToUpload == undefined || filesToUpload.length <= 0
                      "
                      :loading="isUploading"
                    ></q-btn>
                  </template>
                </q-file>
              </div>
            </div>
            <div v-else-if="!documentsLoading" class="q-pa-md text-grey">
              <div class="q-gutter-md text-center">
                <div>{{ noDocumentReason }}</div>
              </div>
            </div>
          </div>
        </q-card-section>
        <q-inner-loading :showing="documentsLoading" />
      </q-card>
    </template>
  </q-splitter>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ConceptClusterApiKey,
  ConceptPipelineApiKey,
  DocumentApiKey,
  RagApiKey,
} from 'src/boot/axios'
import {
  ConceptCluster,
  DataSource,
  Document,
  DocumentGatheringMode,
  DocumentImport,
  DocumentPage,
  DocumentReference,
  PipelineResponseStatus,
  Query,
  RAGAnswer,
} from '@onto-med/top-api'
import useNotify from 'src/mixins/useNotify'
import TableWithActions from 'components/TableWithActions.vue'
import DocumentDetailsDialog from 'components/Documents/DocumentDetailsDialog.vue'
import { documentReferenceKey, requireDocumentReference } from 'src/utils/documentReference'
import { isCompatibleAnalysis, type VerifiedAnalysis } from 'src/utils/analysisSelection'
import { QTableProps, useQuasar } from 'quasar'
import { useEntityStore } from 'src/stores/entity-store'
import { storeToRefs } from 'pinia'
import ConceptClusterDialog from './ConceptClusterDialog.vue'
import { useRouter } from 'vue-router'
import RAGQuestionDialog from 'components/Documents/RAGQuestionDialog.vue'
import { languages, env } from 'src/config'
import { v4 as uuidv4 } from 'uuid'

interface ConceptColor {
  'background-color'?: string
  color?: string
}

const props = defineProps<{
  dataSource?: DataSource
  selectedIndex?: string
  selectedAnalysis?: VerifiedAnalysis
  query?: Query
  documentFilter?: Array<string>
  documentQueryOffsets?: { [key: string]: string[] }
  withRag: boolean
}>()

const emit = defineEmits(['clearQuery', 'analysesChanged'])

const { t } = useI18n()
const $q = useQuasar()
const { renderError } = useNotify()
const router = useRouter()
const documentApi = inject(DocumentApiKey)
const ragApi = inject(RagApiKey)
const conceptApi = inject(ConceptClusterApiKey)
const conceptPipelineApi = inject(ConceptPipelineApiKey)
const entityStore = useEntityStore()
const { isAdmin } = storeToRefs(entityStore)
const documents = ref<DocumentPage>()
const document_ = ref<Document>()
const concepts = ref<ConceptCluster[]>([])
const conceptsLoading = ref(false)
const documentsLoading = ref(false)
const graphContextAvailable = computed(() => !props.query && isCompatibleAnalysis(
  props.selectedAnalysis, props.dataSource?.id, props.selectedIndex,
))
const selectedProcessId = computed(() => graphContextAvailable.value
  ? props.selectedAnalysis?.processId : undefined)
const pipelineManagementAvailable = computed(() => !props.query && !!props.dataSource?.id &&
  !!props.selectedIndex && conceptGraphApiAccessible.value && !loading.value && !isUploading.value)
const migrationActionsAvailable = computed(() => graphContextAvailable.value && pipelineManagementAvailable.value)
// Binding, not graph readiness: a previously incomplete pipeline must remain retryable.
const conceptReloadAvailable = computed(() => migrationActionsAvailable.value && !!conceptApi && !!conceptPipelineApi)
const graphLoadError = ref('')
let conceptRequest = 0
const documentLoadError = ref('')
const noDocumentReason = computed(() => {
  if (documentLoadError.value) return documentLoadError.value
  if (props.query) return 'Historical query browsing is unavailable: the backend does not persist or restore the original index scope. Current indices cannot safely substitute for it.'
  if (props.dataSource && !props.selectedIndex) return 'Select an authorized index / collection.'
  if (documents.value == undefined && props.dataSource == undefined)
    return t('documentSearch.noDatasourceChosen')
  return t('documentSearch.noDocumentIndexServer')
})
const conceptGraphApiAccessible = ref(false)
const selectedConcepts = ref<number[]>([])
const distinctColors = [
  '#556b2f',
  '#228b22',
  '#7f0000',
  '#483d8b',
  '#008b8b',
  '#cd853f',
  '#4682b4',
  '#000080',
  '#8fbc8f',
  '#800080',
  '#b03060',
  '#ff0000',
  '#ffa500',
  '#00ff00',
  '#dc143c',
  '#00ffff',
  '#0000ff',
  '#f08080',
  '#adff2f',
  '#ff00ff',
  '#1e90ff',
  '#f0e68c',
  '#ffff54',
  '#dda0dd',
  '#90ee90',
  '#7b68ee',
  '#00ff7f',
  '#ff1493',
  '#696969',
  '#d3d3d3',
]
const distinctColorsFont = [
  '#ffffff',
  '#ffffff',
  '#ffffff',
  '#ffffff',
  '#000000',
  '#000000',
  '#000000',
  '#ffffff',
  '#000000',
  '#ffffff',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#ffffff',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#000000',
  '#ffffff',
  '#000000',
]
const conceptColors: ConceptColor[] = []
const selectedColors = ref<(ConceptColor | undefined)[]>([])
const conceptMode = ref(DocumentGatheringMode.Exclusive)
const mostImportantNodes = ref(false)
const splitterModel = ref(40)

const provideUpload = ref<boolean>(false)
const filesToUpload = ref<File[]>([])
const isUploading = ref(false)
const documentLanguage = ref<string | undefined>()
const uploadInterval = ref<number>()

const maxCombinedFileUploadSize = computed(() => {
  const envVar = env.MAX_COMBINED_DOCUMENTS_UPLOAD
  const suffix = envVar
    .trimEnd()
    .substring(envVar.length - 2)
    .toLowerCase()
  let sizeValue
  if (['kb', 'mb', 'gb'].includes(suffix)) {
    sizeValue = Number(envVar.trimEnd().substring(0, envVar.length - 2))
  } else {
    sizeValue = Number(envVar)
  }
  switch (suffix) {
    case 'kb':
      return sizeValue * 1000
    case 'mb':
      return sizeValue * 1000 * 1000
    case 'gb':
      return sizeValue * 1000 * 1000 * 1000
    default:
      return sizeValue
  }
})

const acceptedDocumentUploadTypes = computed(() => {
  // For when some processing is needed
  return env.ACCEPT_DOCUMENT_UPLOAD_TYPE
})

const cols = computed(
  () =>
    [
      { name: 'actions' },
      { name: 'name', field: 'name', label: t('name'), align: 'left' },
      { name: 'text', field: 'text', label: t('content'), align: 'left' },
    ] as QTableProps['columns'],
)

const conceptModeOptions = computed(() => [
  {
    label: t('exclusive'),
    value: 'exclusive',
    icon: 'adjust',
  },
  {
    label: t('union'),
    value: 'union',
    icon: 'join_full',
  },
  {
    label: t('intersection'),
    value: 'intersection',
    icon: 'join_inner',
  },
])

const mostImportantNodesOptions = computed(() => [
  { label: t('yes'), value: true },
  { label: t('no'), value: false },
])

const loading = computed(() => conceptsLoading.value || documentsLoading.value)

const pipelineConfigMap = ref<Map<string, Map<string, string>>>(
  new Map<string, Map<string, string>>(),
)

const ragColorInactive = '#C91400'
const ragColor = ref<string>(ragColorInactive)
// A lightweight status GET should not hold the icon or a click open indefinitely.
const ragStatusTimeoutMs = 10000
let ragStatusLive = false
let ragStatusVersion = 0
let ragStatusTimer: number | undefined
let ragStatusRequest: { version: number; promise: Promise<boolean | undefined>; cancel: () => void } | undefined

function clearRagStatusTimer() {
  window.clearTimeout(ragStatusTimer)
  ragStatusTimer = undefined
}

function resetRagStatus() {
  ++ragStatusVersion
  ragStatusRequest?.cancel()
  clearRagStatusTimer()
  ragColor.value = ragColorInactive
  void refreshRagStatus().catch(() => undefined)
}

function stopRagStatusRefresh() {
  ragStatusLive = false
  ++ragStatusVersion
  ragStatusRequest?.cancel()
  clearRagStatusTimer()
}

async function refreshRagStatus(): Promise<boolean | undefined> {
  const process = selectedProcessId.value
  const version = ragStatusVersion
  const current = () => ragStatusLive && version === ragStatusVersion
  if (!ragStatusLive || !props.withRag || !process || !ragApi) return undefined
  if (ragStatusRequest) {
    if (ragStatusRequest.version === version) return ragStatusRequest.promise
    // Cancellation settles locally even if the transport ignores abort.
    ragStatusRequest.cancel()
    await ragStatusRequest.promise.catch(() => undefined)
    if (!current()) return undefined
    return refreshRagStatus()
  }
  clearRagStatusTimer()
  const controller = new AbortController()
  let deadline: number | undefined
  let cancel!: () => void
  const stopped = new Promise<undefined>((resolve, reject) => {
    cancel = () => {
      window.clearTimeout(deadline)
      controller.abort()
      resolve(undefined)
    }
    deadline = window.setTimeout(() => {
      reject(new Error('RAG status check timed out.'))
      controller.abort()
    }, ragStatusTimeoutMs)
  })
  const transport = Promise.resolve().then(() => {
    if (!current() || controller.signal.aborted) return undefined
    return ragApi.getStatusOfRAG(process, { signal: controller.signal, timeout: ragStatusTimeoutMs })
  })
  const promise = Promise.race([transport, stopped])
    .then((response) => {
      if (!current() || !response) return undefined
      const supported = response.data.active === true && response.data.supportsExactDocumentScope === true
      ragColor.value = supported ? 'green' : ragColorInactive
      return supported
    })
    .catch((error: unknown) => {
      if (!current()) return undefined
      ragColor.value = ragColorInactive
      throw error
    })
    .finally(() => {
      window.clearTimeout(deadline)
      if (ragStatusRequest?.promise === promise) ragStatusRequest = undefined
      if (!current()) return
      // Completion-driven polling, including after errors, avoids overlapping requests.
      ragStatusTimer = window.setTimeout(() => {
        ragStatusTimer = undefined
        void refreshRagStatus().catch(() => undefined)
      }, 10000)
    })
  ragStatusRequest = { version, promise, cancel }
  return promise
}

const ragResult = ref<RAGAnswer>()
const ragQuestion = ref<string>()
const effectiveDocumentName = ref<string>()
let ragScopeVersion = 0
let ragOpening = false
let ragCacheKey: string | undefined

function invalidateRagScope() {
  ++ragScopeVersion
  ragCacheKey = undefined
  ragResult.value = undefined
  ragQuestion.value = undefined
}

// Synchronous, monotonic invalidation also catches a changed-and-restored (ABA) scope.
watch([() => props.dataSource, () => props.selectedIndex, () => props.selectedAnalysis,
  () => props.query, () => props.documentFilter, selectedConcepts,
  () => selectedConcepts.value.map((index) => concepts.value[index]?.id),
  conceptMode, mostImportantNodes, effectiveDocumentName], invalidateRagScope,
{ deep: true, flush: 'sync' })

watch([() => props.dataSource, () => props.selectedIndex, () => props.selectedAnalysis,
  () => props.query, () => props.withRag], resetRagStatus, { deep: true, flush: 'sync' })

onMounted(() => {
  ragStatusLive = true
  resetRagStatus()
  void entityStore.loadUser().then(loadContent)
})

watch([mostImportantNodes, conceptMode, selectedConcepts, () => props.documentFilter], () => {
  reloadDocuments().catch((e: Error) => onDocumentLoadError(e))
})
watch([() => props.dataSource, () => props.selectedIndex, () => props.query,
  () => props.selectedAnalysis], loadContent, { flush: 'sync' })
let selectionVersion = 0
let navigationRequest = 0
let detailsDialog: ReturnType<typeof $q.dialog> | undefined
let ragDialog: ReturnType<typeof $q.dialog> | undefined
let pipelineDialog: ReturnType<typeof $q.dialog> | undefined
onBeforeUnmount(() => {
  stopRagStatusRefresh()
  invalidateRagScope()
  ++selectionVersion
  ++conceptRequest
  ++navigationRequest
  detailsDialog?.hide()
  ragDialog?.hide()
  pipelineDialog?.hide()
  ++documentRequest
  window.clearTimeout(uploadInterval.value)
})

async function loadContent() {
  invalidateRagScope()
  const selection = ++selectionVersion
  conceptGraphApiAccessible.value = false
  pipelineDialog?.hide()
  pipelineDialog = undefined
  ragDialog?.hide()
  ragDialog = undefined
  ragResult.value = undefined
  ragQuestion.value = undefined
  ++conceptRequest
  conceptsLoading.value = false
  graphLoadError.value = ''
  window.clearTimeout(uploadInterval.value)
  isUploading.value = false
  provideUpload.value = false
  documents.value = undefined
  concepts.value = []
  selectedConcepts.value = []
  filesToUpload.value = []
  await reloadDocuments().catch((e: Error) => onDocumentLoadError(e))
  if (selection === selectionVersion && props.dataSource?.id && props.selectedIndex && !props.query)
    await checkActiveCGApi().then((active) => {
      if (active && selection === selectionVersion && graphContextAvailable.value) return reloadConcepts()
    })
}

function onDocumentLoadError(e: Error) {
  documents.value = undefined
  renderError(e)
}

async function checkActiveCGApi() {
  const selection = selectionVersion
  if (!props.dataSource?.id || !props.selectedIndex || props.query) return false
  if (!conceptPipelineApi) {
    conceptGraphApiAccessible.value = false
    return Promise.resolve(false)
  }
  return conceptPipelineApi
    .getConceptPipelineManagerStatus()
    .then((r) => {
      if (selection !== selectionVersion) return false
      conceptGraphApiAccessible.value = (r.data.enabled && r.data.status) || false
      return conceptGraphApiAccessible.value
    })
    .catch((e: Error) => {
      if (selection !== selectionVersion) return false
      conceptGraphApiAccessible.value = false
      renderError(e)
      return false
    })
}

function documentRowKey(document: Document): string {
  try {
    return documentReferenceKey(requireDocumentReference(document))
  } catch {
    // Missing references may be displayed, but must never become navigable IDs.
    return JSON.stringify(['missing-reference', documents.value?.content.indexOf(document)])
  }
}

function documentRequestArguments(
  source: string,
  index: string,
  name: string | undefined,
  page: number,
): Parameters<NonNullable<typeof documentApi>['getDocuments']> {
  return [
    source,
    index,
    selectedConcepts.value.length ? selectedProcessId.value : undefined,
    name,
    props.documentFilter,
    undefined,
    selectedConcepts.value.length ? selectedConcepts.value.map((idx) => concepts.value[idx]!.id) : undefined,
    undefined,
    conceptMode.value,
    mostImportantNodes.value,
    page,
  ]
}

async function filterDocuments(): Promise<Map<string, Document>> {
  if (!props.dataSource || !props.selectedIndex || props.query || documentApi === undefined)
    throw new Error('Select a source and index for ordinary document browsing.')
  const source = props.dataSource.id
  const index = props.selectedIndex
  const selection = selectionVersion
  const filteredDocuments = new Map<string, Document>()
  let page = 1
  let breakWhile = false
  while (!breakWhile) {
    if (selection !== selectionVersion) throw new Error('The document selection changed. Please retry.')
    await documentApi
      .getDocuments(...documentRequestArguments(source, index, undefined, page))
      .then((r) => {
        r.data.content.forEach((doc) => {
          const reference = requireDocumentReference(doc)
          filteredDocuments.set(documentReferenceKey(reference), doc)
        })
        if (page++ >= r.data.totalPages) breakWhile = true
      })
  }
  if (selection !== selectionVersion) throw new Error('The document selection changed. Please retry.')
  return filteredDocuments
}

async function reloadConcepts() {
  const process = selectedProcessId.value
  if (!process || !conceptApi || !conceptPipelineApi || !conceptGraphApiAccessible.value ||
      conceptsLoading.value) return
  const request = ++conceptRequest
  const selection = selectionVersion
  conceptsLoading.value = true
  graphLoadError.value = ''
  try {
    await checkPipeline(process)
    if (selection !== selectionVersion || request !== conceptRequest) return
    const response = await conceptApi.getConceptClusters(undefined, undefined, false, process)
    if (selection !== selectionVersion || request !== conceptRequest) return
    const selectedIds = new Set(selectedConcepts.value.map((index) => concepts.value[index]?.id))
    const nextSelection = response.data.content.flatMap((concept, index) =>
      concept.id && selectedIds.has(concept.id) ? [index] : [])
    concepts.value = response.data.content
    conceptColors.length = 0
    concepts.value.forEach((_, index) => {
      conceptColors.push({
        'background-color': distinctColors[index],
        color: distinctColorsFont[index],
      })
    })
    selectedColors.value = new Array(concepts.value.length).fill({
      'background-color': '', color: '',
    }) as ConceptColor[]
    nextSelection.forEach((index) => (selectedColors.value[index] = conceptColors[index]))
    // Avoid reloading ordinary documents (and their table filter/page) when nothing changed.
    if (nextSelection.length !== selectedConcepts.value.length ||
        nextSelection.some((index, position) => index !== selectedConcepts.value[position]))
      selectedConcepts.value = nextSelection
  } catch (error) {
    if (selection !== selectionVersion || request !== conceptRequest) return
    concepts.value = []
    if (selectedConcepts.value.length) selectedConcepts.value = []
    graphLoadError.value = 'The selected analysis graph is unavailable or not ready. Its input binding alone does not establish an imported corpus. Ordinary browsing remains available.'
    renderError(error instanceof Error ? error : new Error(graphLoadError.value))
  } finally {
    if (request === conceptRequest) conceptsLoading.value = false
  }
}

let documentRequest = 0
async function reloadDocuments(name?: string, page = 1) {
  ++navigationRequest
  detailsDialog?.hide()
  detailsDialog = undefined
  const request = ++documentRequest
  documents.value = undefined
  document_.value = undefined
  documentLoadError.value = ''
  provideUpload.value = false
  if (!props.dataSource || !props.selectedIndex || props.query || !documentApi) {
    documentsLoading.value = false
    return
  }
  documentsLoading.value = true
  effectiveDocumentName.value = name
  return documentApi
    .getDocuments(...documentRequestArguments(props.dataSource.id, props.selectedIndex, name, page))
    .then((r) => {
      if (request !== documentRequest) return
      documents.value = r.data.content != undefined ? r.data : undefined
      provideUpload.value = false
    })
    .catch((e) => {
      if (request !== documentRequest) return
      const graphFiltered = selectedConcepts.value.length > 0
      provideUpload.value = !graphFiltered && (e.response?.status === 404 || e.status === 404)
      documentLoadError.value = graphFiltered
        ? 'Documents for this analysis could not be loaded. The graph corpus may be unavailable; clear the concept selection or choose None for ordinary browsing.'
        : 'Documents could not be loaded for the selected source/index.'
      renderError(e)
    })
    .finally(() => {
      if (request === documentRequest) documentsLoading.value = false
    })
}

function setConceptMode(newMode = DocumentGatheringMode.Exclusive) {
  if (newMode === conceptMode.value) return
  conceptMode.value = newMode
  if (selectedConcepts.value.length > 1 && newMode === DocumentGatheringMode.Exclusive)
    prepareSelectedConcepts()
}

function prepareSelectedConcepts() {
  if (conceptMode.value === DocumentGatheringMode.Exclusive && selectedConcepts.value.length > 1) {
    selectedConcepts.value = selectedConcepts.value.slice(-1)
  }
  selectedColors.value.fill({
    'background-color': '',
    color: '',
  })
  selectedConcepts.value.forEach((idx) => (selectedColors.value[idx] = conceptColors[idx]))
}

async function checkPipeline(process: string) {
  if (!graphContextAvailable.value || !conceptPipelineApi || !conceptGraphApiAccessible.value)
    throw new Error('Analysis pipeline status is unavailable.')
  const response = await conceptPipelineApi.getConceptGraphPipelineById(process)
  if (response.data.status !== PipelineResponseStatus.Successful)
    throw new Error('The selected analysis pipeline is not complete.')
}

async function chooseDocument(document: Document) {
  const key = documentReferenceKey(requireDocumentReference(document))
  const selection = selectionVersion
  const navigation = ++navigationRequest
  const filteredDocuments = await filterDocuments()
  if (selection !== selectionVersion || navigation !== navigationRequest) return
  // Keep the clicked original even if an alias rolled over during pagination.
  filteredDocuments.set(key, document)
  detailsDialog?.hide()
  const dialog = $q.dialog({
    component: DocumentDetailsDialog,
    componentProps: {
      document: document,
      availableDocuments: [...filteredDocuments.values()]
        .sort((a, b) => {
          const name_this = a.name
          const name_that = b.name
          if (name_this === undefined && name_that === undefined) return 0
          if (name_this === undefined) return -1
          if (name_that === undefined) return 1
          if (name_this > name_that) return 1
          if (name_this < name_that) return -1
          return 0
        }),
      selectedIndex: props.selectedIndex,
      selectedAnalysis: props.selectedAnalysis,
      documentQueryOffsets: props.documentQueryOffsets,
      dataSource: props.dataSource,
      selectedConcepts: selectedConcepts.value,
      conceptColors: conceptColors,
      concepts: concepts.value,
    },
  })
  detailsDialog = dialog
  // Quasar disposes its VM on dismissal; a later hide() on that handle is unsafe.
  dialog.onDismiss(() => {
    if (detailsDialog === dialog) detailsDialog = undefined
  })
}

function showRegenerateDialog() {
  if (!pipelineManagementAvailable.value || !isAdmin.value || !props.dataSource ||
      !props.selectedIndex) return
  const dialog = $q.dialog({
    component: ConceptClusterDialog,
    componentProps: {
      dataSource: { ...props.dataSource },
      selectedIndex: props.selectedIndex,
      processId: selectedProcessId.value,
      conceptCluster: concepts.value,
      configJsonMap: pipelineConfigMap.value,
      onPipelineChanged: () => emit('analysesChanged'),
    },
  }).onOk((payload) => {
    if (payload?.changed) emit('analysesChanged')
    else if (payload?.finishedPipelineManager)
      reloadConcepts().catch((e: Error) => renderError(e))
  })
  pipelineDialog = dialog
  dialog.onDismiss(() => {
    if (pipelineDialog === dialog) pipelineDialog = undefined
  })
}

function routeToDocumentQuery() {
  void router.push({
    name: 'queryBuilder',
    params: { organisationId: undefined, repositoryId: undefined, queryId: undefined },
    query: { dataSourceId: props.dataSource?.id },
  })
}

async function poseQuestionToRag() {
  const process = selectedProcessId.value
  if (ragOpening || !migrationActionsAvailable.value || !process || !ragApi || !documentApi ||
      !props.dataSource || !props.selectedIndex || !props.selectedAnalysis) return
  ragOpening = true
  const selection = selectionVersion
  const scopeVersion = ragScopeVersion
  const current = () => selection === selectionVersion && scopeVersion === ragScopeVersion
  try {
    const dataSource = { ...props.dataSource }
    const selectedIndex = props.selectedIndex
    const selectedAnalysis = { ...props.selectedAnalysis, binding: { ...props.selectedAnalysis.binding } }
    const frozenConcepts = concepts.value.map((concept) => ({ ...concept }))
    const frozenSelection = [...selectedConcepts.value]
    const frozenColors = conceptColors.map((color) => ({ ...color }))
    const args = documentRequestArguments(dataSource.id, selectedIndex, effectiveDocumentName.value, 1)
    args[4] = args[4] ? [...args[4]] : undefined
    args[6] = args[6] ? [...args[6]] : undefined
    const queryKey = JSON.stringify([args.slice(0, 10), selectedAnalysis])
    await checkPipeline(process)
    if (!current()) return
    const supported = await refreshRagStatus()
    if (!current() || supported === undefined) return
    if (!supported) {
      $q.dialog({ title: t('ragInitNotSupportedTitle'), message: t('rag.exactScopeUnsupported') })
      return
    }
    const references = new Map<string, DocumentReference>()
    let page = 1
    let totalPages = 1
    do {
      args[10] = page
      const response = await documentApi.getDocuments(...args)
      if (!current()) return
      response.data.content.forEach((document) => {
        const reference = requireDocumentReference(document)
        references.set(documentReferenceKey(reference), { ...reference })
      })
      totalPages = response.data.totalPages
      ++page
    } while (page <= totalPages)
    if (!current()) return
    const documentReferences = [...references.values()]
    const cacheKey = JSON.stringify([queryKey, [...references.keys()].sort()])
    if (ragCacheKey !== cacheKey) {
      ragResult.value = undefined
      ragQuestion.value = undefined
    }
    ragCacheKey = cacheKey
    ragDialog?.hide()
    const dialog = $q.dialog({
      component: RAGQuestionDialog,
      componentProps: {
        process, documentReferences, dataSource, selectedIndex, selectedAnalysis,
        previousResult: ragResult.value, previousQuestion: ragQuestion.value,
        selectedConcepts: frozenSelection, conceptColors: frozenColors, concepts: frozenConcepts,
      },
    }).onOk((payload) => {
      if (ragDialog !== dialog || !current() || ragCacheKey !== cacheKey) return
      ragResult.value = payload?.answer
      ragQuestion.value = payload?.question
    })
    ragDialog = dialog
    dialog.onDismiss(() => {
      if (ragDialog === dialog) ragDialog = undefined
    })
  } catch (error) {
    if (current()) renderError(error instanceof Error ? error : new Error(t('rag.sourceUnavailable')))
  } finally {
    ragOpening = false
  }
}

async function uploadFiles() {
  const source = props.dataSource?.id
  const index = props.selectedIndex
  const language = documentLanguage.value
  if (!source || !index || !documentApi || props.query || isUploading.value) return
  const selection = selectionVersion
  isUploading.value = true
  try {
    const documents = await Promise.all(filesToUpload.value.map(async (file) => ({
      id: uuidv4(),
      name: file.name,
      text: await file.text(),
    })))
    if (selection !== selectionVersion) return
    const response = await documentApi.importDocuments(source, index, language, documents)
    if (selection === selectionVersion)
      checkForUpload(response.data, source, index, selection)
  } catch (e) {
    if (selection === selectionVersion) isUploading.value = false
    renderError(e instanceof Error ? e : new Error('Document import failed.'))
  }
}

function checkForUpload(importStatus: DocumentImport, source: string, index: string, selection: number) {
  if (!documentApi || selection !== selectionVersion) return
  documentApi.getDocuments(source, index)
    .then((p) => {
      if (selection !== selectionVersion) return
      if (p.data.totalElements >= (importStatus.count ?? 0)) {
        isUploading.value = false
        void reloadDocuments().catch((e: Error) => onDocumentLoadError(e))
      } else {
        uploadInterval.value = window.setTimeout(() => {
          checkForUpload(importStatus, source, index, selection)
        }, 5000)
      }
    })
    .catch((e) => {
      if (selection !== selectionVersion) return
      isUploading.value = false
      renderError(e)
    })
}
</script>

<style lang="scss">
.document-item {
  font-size: 18px;
  color: #696969;
  font-weight: bold;
}
</style>
