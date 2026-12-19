<template>
  <q-dialog ref="dialogRef" :persistent="busy" @before-hide="invalidateSelection" @hide="finishDialog">
    <q-card class="content" style="min-width: 600px; max-width: min-content">
      <q-card-section class="row items-center q-gutter-sm">
        <div class="col text-h6">
          {{
            t('pipelineManagementOfDataSource', { dataSource: dataSource.title || dataSource.id })
          }}
        </div>
        <q-btn v-close-popup :disable="busy" icon="close" flat round dense />
      </q-card-section>

      <q-separator />

      <q-card-section>
        <div>{{ dataSource.id }} / {{ selectedIndex }}</div>
        <q-toggle
          v-if="props.processId && !createdProcess"
          v-model="createNew"
          :disable="busy"
          :label="t('conceptCluster.createSeparateRun')"
        />
        <div v-if="props.processId && !createdProcess" class="text-caption">
          {{ t('conceptCluster.separateRunHelp') }}
        </div>
        <div v-if="!createdProcess" class="text-caption">
          {{ t('conceptCluster.manualStartHelp', { start: t('startThing', { thing: t('pipeline') }) }) }}
        </div>
        <q-input
          v-if="createNew && !createdProcess"
          v-model="newProcessName"
          :disable="busy"
          :label="t('conceptCluster.newRunName')"
          :hint="t('conceptCluster.uniqueRunNameHint')"
        />
        <div v-else>{{ t('conceptCluster.selectedRun', { name: processId }) }}</div>
        <div v-if="selectionError" class="text-negative">{{ selectionError }}</div>
      </q-card-section>
      <q-card-section class="q-pa-none" :class="{ 'disabled': busy }">
        <q-stepper ref="stepper" v-model="step" active-icon="none" animated>
          <q-step :name="1" :title="t('preProcessing')" :done="step > 1" icon="model_training">
            <p>
              <small>{{ t('conceptCluster.preProcessingDescription') }}</small>
            </p>
            <p class="text-subtitle1">
              <b>{{ t('status') }}:</b> {{ graphPipelineStatus }} {{ graphStatusDetailsTrack }}
              <q-spinner v-if="graphPipelineInterval" size="xs" class="q-ml-sm" />
              <q-icon
                v-else-if="isGraphPipelineFailed"
                :title="graphPipelineStatusDetails"
                size="xs"
                name="help"
                color="red"
              />
              <q-icon v-else-if="isGraphPipelineFinished" name="check" color="positive" />
            </p>
            <q-checkbox
              v-model="skipPresent"
              size="lg"
              :label="t('conceptCluster.skipPresent')"
              checked-icon="task_alt"
              unchecked-icon="highlight_off"
            />
            <q-select
              v-model="language"
              :options="languages"
              :label="t('language')"
              :error="!language"
              emit-value
              map-options
            />
            <q-btn-group>
              <q-btn
                :label="t('startThing', { thing: t('pipeline') })"
                :disable="busy || !language || !validProcessName || (!createNew && !verifiedExisting) || isGraphPipelineRunning || isGraphPipelineStopping"
                :title="startPipelineButtonTitle"
                icon="play_arrow"
                color="secondary"
                no-caps
                @click="confirmStartPipeline()"
              />
              <q-btn
                v-if="!isGraphPipelineRunning"
                :label="t('deleteThing', { thing: t('pipeline') })"
                :disable="busy || !verifiedExisting || !graphPipeline || isGraphPipelineStopping"
                icon="delete"
                color="red"
                no-caps
                @click="confirmDeletePipeline()"
              />
              <q-btn
                v-if="isGraphPipelineRunning"
                :label="t('stopThing', { thing: t('pipeline') })"
                icon="stop"
                color="red"
                no-caps
                @click="confirmStopPipeline()"
              />
              <q-btn
                :label="t('editThing', { thing: t('pipeline') })"
                :disable="busy || !isAdmin || isGraphPipelineRunning || !language || !validProcessName"
                :title="configPipelineButtonTitle"
                icon="settings"
                color="orange"
                no-caps
                @click="configurePipeline()"
              />
            </q-btn-group>
          </q-step>
          <q-step :name="2" :title="t('clusterReview')" icon="rule">
            <p>{{ t('conceptCluster.reviewDescription') }}</p>
            <p class="text-subtitle1">
              <b>{{ t('status') }}:</b> {{ clusterPipelineStatus }}
              <q-spinner v-if="clusterPipelineInterval" size="xs" class="q-ml-sm" />
              <q-icon v-else-if="isClusterPipelineFailed" name="bolt" color="red" />
              <q-icon v-else-if="isClusterPipelineFinished" name="check" color="positive" />
            </p>
            <q-btn
              no-caps
              :disable="!isAdmin || isClusterPipelineRunning"
              :label="t('publishThing', { thing: t('concept_cluster', 2) })"
              color="secondary"
              class="q-mb-sm"
              @click="confirmPublishClusters"
            />
            <q-table
              v-model:selected="selectedGraphs"
              flat
              :rows="conceptGraphs"
              :columns="graphColumns"
              :selected-rows-label="getSelectedRowsString"
              wrap-cells
              row-key="id"
              selection="multiple"
            >
              <template #body="innerProps">
                <q-tr :props="innerProps">
                  <q-td auto-width>
                    <q-checkbox v-model="innerProps.selected"></q-checkbox>
                  </q-td>
                  <q-td key="phrases" :props="innerProps">
                    <q-chip v-if="hasExcludedPhrasesForId(innerProps.row.id)" clickable color="secondary" @click="showPhrases(innerProps.row.id)">{{
                      innerProps.row.phrases
                    }}</q-chip>
                    <q-chip v-else clickable @click="showPhrases(innerProps.row.id)">{{
                      innerProps.row.phrases
                    }}</q-chip>
                  </q-td>
                  <q-td key="nodes" :props="innerProps">
                    {{ innerProps.row.nodes }}
                  </q-td>
                  <q-td key="edges" :props="innerProps">
                    {{ innerProps.row.edges }}
                  </q-td>
                  <q-td key="id" :props="innerProps">
                    {{ innerProps.row.id }}
                  </q-td>
                </q-tr>
              </template>
            </q-table>
          </q-step>
          <template #navigation>
            <q-separator />
            <q-stepper-navigation class="q-mt-md">
              <q-btn
                v-if="step == 1"
                :disable="!isGraphPipelineFinished"
                :label="t('continue')"
                color="primary"
                @click="conceptGraphStep"
              />
              <div v-else>
                <q-btn
                  :disable="!isClusterPipelineFinished"
                  :label="t('finish')"
                  color="primary"
                  @click="conceptGraphStep"
                />
                <q-btn
                  flat
                  :label="t('back')"
                  color="primary"
                  class="q-ml-sm"
                  @click="stepper?.previous()"
                />
              </div>
            </q-stepper-navigation>
          </template>
        </q-stepper>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import {
  ConceptCluster,
  ConceptGraphNodes,
  ConceptGraphPipeline,
  ConceptGraphPipelineStatus,
  ConceptGraphPipelineStatusEnum,
  ConceptGraphPipelineStepsEnum,
  ConceptClusterCreationDef,
  DataSource,
  PipelineResponse,
  PipelineResponseStatus,
} from '@onto-med/top-api'
import { QStepper, QTableProps, useDialogPluginComponent, useQuasar } from 'quasar'
import { ConceptClusterApiKey, ConceptPipelineApiKey } from 'src/boot/axios'
import useNotify from 'src/mixins/useNotify'
import {computed, inject, onBeforeUnmount, onMounted, onUnmounted, ref, watch} from 'vue'
import { languages } from 'src/config'
import { useI18n } from 'vue-i18n'
import Dialog from '../Dialog.vue'
import { storeToRefs } from 'pinia'
import { useEntityStore } from 'src/stores/entity-store'
import PipelineConfigForm from 'components/Documents/PipelineConfigForm.vue'
import { AxiosResponse } from 'axios'
import PhraseDialog from 'components/Documents/PhraseDialog.vue'
import { pipelineJsonBody, pipelineMultipartOptions, pipelineProcessName, verifyPipelineChoice } from 'src/utils/pipelineRequest'
import { comparePhrasesByDocumentCount } from 'src/utils/phraseOrdering'

const props = defineProps({
  dataSource: {
    type: Object as () => DataSource,
    required: true,
  },
  selectedIndex: { type: String, required: true },
  processId: { type: String, default: undefined },
  conceptCluster: {
    type: Array as () => ConceptCluster[],
    required: true,
  },
  configJsonMap: {
    type: Map<string, Map<string, string>>,
    required: true,
  },
})

// eslint-disable-next-line @typescript-eslint/unbound-method
const { t, te } = useI18n()
const emit = defineEmits([...useDialogPluginComponent.emits, 'pipelineChanged'])
const { dialogRef, onDialogOK, onDialogHide } = useDialogPluginComponent()
let finishedPipelineManager = false
function finishDialog() {
  onDialogOK({ finishedPipelineManager, changed: changed.value })
  onDialogHide()
}
const { renderError, notify } = useNotify()
const $q = useQuasar()
const entityStore = useEntityStore()
const { isAdmin } = storeToRefs(entityStore)
const conceptPipelineApi = inject(ConceptPipelineApiKey)
const conceptClusterApi = inject(ConceptClusterApiKey)
const language = ref<string | undefined>()
const stepper = ref<QStepper>()
const step = ref(1)
const graphPipeline = ref<ConceptGraphPipeline>()
const clusterPipeline = ref<PipelineResponse>()
const conceptGraphs = ref<ConceptGraphObject[]>([])
const selectedGraphs = ref<ConceptGraphObject[]>([])
const graphPipelineInterval = ref<number>()
const clusterPipelineInterval = ref<number>()
const skipPresent = ref<boolean>(true)
const createNew = ref(!props.processId)
const newProcessName = ref('')
const createdProcess = ref('')
const processId = computed(() => createdProcess.value || (createNew.value ? newProcessName.value.trim() : props.processId || ''))
const validProcessName = computed(() => !!processId.value.trim())
const verifiedExisting = ref(false)
const selectionError = ref('')
const busy = ref(false)
const changed = ref(false)
let generation = 0
let alive = true
function invalidateSelection() {
  alive = false
  ++generation
  window.clearTimeout(graphPipelineInterval.value)
  window.clearTimeout(clusterPipelineInterval.value)
}
const current = (version: number) => alive && version === generation

async function verifySelection(existingIntent: boolean, version: number) {
  if (!conceptPipelineApi) throw new Error('Pipeline API unavailable.')
  const name = pipelineProcessName(processId.value)
  const list = await conceptPipelineApi.getConceptGraphPipelines()
  if (!current(version)) return false
  const exists = list.data.some((pipeline) => pipeline.pipelineId === name)
  const binding = exists ? (await conceptPipelineApi.getConceptGraphPipelineInput(name)).data : undefined
  if (!current(version)) return false
  verifyPipelineChoice(existingIntent, exists, binding, props.dataSource.id, props.selectedIndex)
  return true
}

async function initializeSelection() {
  const version = ++generation
  window.clearTimeout(graphPipelineInterval.value)
  window.clearTimeout(clusterPipelineInterval.value)
  graphPipelineInterval.value = undefined
  clusterPipelineInterval.value = undefined
  graphPipeline.value = undefined
  clusterPipeline.value = undefined
  verifiedExisting.value = false
  selectionError.value = ''
  conceptGraphs.value = []
  selectedGraphs.value = []
  selectedPhrases.value.clear()
  excludedPhrases.value.clear()
  modifiedPhraseGroups.value.clear()
  step.value = 1
  pipelineJsonConfig.value = ''
  pipelineJsonConfig.value = language.value && !createNew.value ? getConfig(language.value) : ''
  if (createNew.value && !createdProcess.value) return
  busy.value = true
  try {
    if (!await verifySelection(true, version)) return
    verifiedExisting.value = true
    loadGraphPipeline()
  } catch (error) {
    if (current(version)) selectionError.value = error instanceof Error ? error.message : String(error)
  } finally {
    if (current(version)) busy.value = false
  }
}

const isGraphPipelineFinished = computed(
  () => graphPipeline.value?.status === PipelineResponseStatus.Successful,
)
const isGraphPipelineFailed = computed(
  () => graphPipeline.value?.status === PipelineResponseStatus.Failed,
)
const isGraphPipelineRunning = computed(
  () => graphPipeline.value?.status === PipelineResponseStatus.Running,
)
const isGraphPipelineStopping = computed(
  () => graphPipeline.value?.status === PipelineResponseStatus.Stopped,
)
const isClusterPipelineFinished = computed(
  () => clusterPipeline.value?.status === PipelineResponseStatus.Successful,
)
const isClusterPipelineFailed = computed(
  () => clusterPipeline.value?.status === PipelineResponseStatus.Failed,
)
const isClusterPipelineRunning = computed(
  () => clusterPipeline.value?.status === PipelineResponseStatus.Running,
)

const graphPipelineStatus = computed(() => statusToString(graphPipeline.value?.status))
const clusterPipelineStatus = computed(() => statusToString(clusterPipeline.value?.status))
const graphPipelineStatusDetails = computed(() => statusDetailsToString(graphPipeline.value?.steps))
const graphStatusDetailsTrack = computed(() => statusDetailsAsCount(graphPipeline.value?.steps))

const graphColumns = computed(
  () =>
    [
      { name: 'phrases', field: 'phrases', label: t('phrase', 2), align: 'left', sortable: false },
      { name: 'nodes', field: 'nodes', label: t('node', 2), align: 'left', sortable: true },
      { name: 'edges', field: 'edges', label: t('edge', 2), align: 'left', sortable: true },
      { name: 'id', field: 'id', required: true, label: t('id'), align: 'left', sortable: true },
    ] as QTableProps['columns'],
)

const configPipelineButtonTitle = computed(() => {
  if (!language.value)
    return t('conceptCluster.tooltips.noLanguage') + ' ' + t('conceptCluster.tooltips.editing')
  else if (!isAdmin.value)
    return t('conceptCluster.tooltips.onlyAdmins') + ' ' + t('conceptCluster.tooltips.editing')
  else if (isGraphPipelineRunning.value)
    return (
      t('conceptCluster.tooltips.running', { optional: t('pipeline') + ' ' }) +
      '. ' +
      t('conceptCluster.tooltips.cantEdit')
    )
  else return ''
})

const startPipelineButtonTitle = computed(() => {
  if (!language.value)
    return t('conceptCluster.tooltips.noLanguage') + ' ' + t('conceptCluster.tooltips.starting')
  else if (!isAdmin.value)
    return t('conceptCluster.tooltips.onlyAdmins') + ' ' + t('conceptCluster.tooltips.starting')
  else if (isGraphPipelineRunning.value || isGraphPipelineStopping.value)
    return (
      t('conceptCluster.tooltips.running', { optional: t('pipeline') + ' ' }) +
      '/' +
      t('conceptCluster.tooltips.stopped', { optional: '' }) +
      '. ' +
      t('conceptCluster.tooltips.cantStart')
    )
  else return ''
})

const pipelineJsonConfig = ref<string>('')
const selectedPhrases = ref<Map<string, ConceptGraphNodes[]>>(
  new Map<string, ConceptGraphNodes[]>(),
)
const excludedPhrases = ref<Set<string>>(new Set<string>())
const modifiedPhraseGroups = ref<Map<string, boolean>>(new Map<string, boolean>())

onMounted(() => { void initializeSelection() })
watch([createNew, newProcessName], () => { void initializeSelection() }, { flush: 'sync' })

onBeforeUnmount(invalidateSelection)

onUnmounted(() => {
  window.clearInterval(graphPipelineInterval.value)
  window.clearInterval(clusterPipelineInterval.value)
})

watch(language, () => {
  pipelineJsonConfig.value = language.value != undefined ? getConfig(language.value) : ''
})

function getConfig(lang: string): string {
  const process = processId.value
  const configs = props.configJsonMap
  if (configs === undefined || process === undefined) return ''
  if (configs.has(process)) {
    if (configs.get(process) === undefined) return ''
    return configs.get(process)!.has(lang) ? configs.get(process)!.get(lang)! : ''
  }
  return ''
}

function clearConfig(process: string) {
  const configs = props.configJsonMap
  if (configs?.has(process)) configs.delete(process)
}

function populateConfigMap() {
  const process = processId.value
  if (!process) return
  const configs = props.configJsonMap
  if (!configs?.has(process)) {
    const langConfigs = new Map<string, string>()
    for (const lang of languages) {
      langConfigs.set(lang.value, '')
    }
    configs?.set(process, langConfigs)
  } else {
    const langConfigs = configs?.get(process)
    const missingLangs = Array<string>()
    languages
      .filter((lang) => {
        return !langConfigs?.has(lang.value)
      })
      .forEach((lang) => missingLangs.push(lang.value))
    missingLangs.forEach((l) => langConfigs?.set(l, ''))
  }
}

function statusToString(status?: PipelineResponseStatus) {
  return !status ? t('unavailable') : te(status) ? t(status) : status
}

function statusDetailsToString(steps?: ConceptGraphPipelineStatus[]) {
  let returnString = t('conceptCluster.unfinishedSteps') + ': '
  steps
    ?.filter((step: ConceptGraphPipelineStatus) => {
      return !Array.of(
        ConceptGraphPipelineStatusEnum.Finished,
        ConceptGraphPipelineStatusEnum.Stopped,
      ).some((stat) => stat === step.status)
    })
    .forEach((step: ConceptGraphPipelineStatus) => {
      returnString += '"' + step.name + '", '
    })
  return returnString.slice(0, returnString.length - 2)
}

function statusDetailsAsCount(steps?: ConceptGraphPipelineStatus[]) {
  let rank
  const rankTotal = steps === undefined ? '-' : steps.length.toString()
  if (isGraphPipelineFinished.value) {
    rank = 5
    if (
      steps?.findLast(
        (step: ConceptGraphPipelineStatus) =>
          step.status === ConceptGraphPipelineStatusEnum.Finished,
      )?.name === ConceptGraphPipelineStepsEnum.Graph
    )
      rank = 4
    return '(' + rank.toString() + '/' + rankTotal + ')'
  } else if (isGraphPipelineFailed.value) {
    rank = steps?.findLast(
      (step: ConceptGraphPipelineStatus) => step.status === ConceptGraphPipelineStatusEnum.Finished,
    )?.rank
  } else {
    rank = steps?.find((step: ConceptGraphPipelineStatus) =>
      Array.of(ConceptGraphPipelineStatusEnum.Running, ConceptGraphPipelineStatusEnum.Stopped).some(
        (stat) => stat === step.status,
      ),
    )?.rank
  }
  return '(' + (rank === undefined ? '-' : rank.toString()) + '/' + rankTotal + ')'
}

function loadGraphPipeline() {
  if (!alive || !verifiedExisting.value) return
  const version = generation
  conceptPipelineApi
    ?.getConceptGraphPipelineById(processId.value)
    .then((r) => {
      if (!current(version)) return
      if (
        !r.data.pipelineId ||
        r.data.status == PipelineResponseStatus.Successful ||
        r.data.status == PipelineResponseStatus.Failed
      ) {
        window.clearInterval(graphPipelineInterval.value)
        graphPipelineInterval.value = undefined
        if (!r.data.pipelineId) return
      }
      graphPipeline.value = r.data
    })
    .then(() => {
      if (!current(version)) return
      if (
        graphPipeline.value?.status === PipelineResponseStatus.Running ||
        graphPipeline.value?.status === PipelineResponseStatus.Stopped
      )
        graphPipelineInterval.value = window.setTimeout(loadGraphPipeline, 5000)
    })
    .catch((e: Error) => {
      if (!current(version)) return
      graphPipelineInterval.value = undefined
      graphPipeline.value = {
        pipelineId: processId.value,
        status: PipelineResponseStatus.Failed,
      }
      renderError(e)
    })
}

function loadClusterPipeline() {
  if (!alive || !verifiedExisting.value) return
  const version = generation
  conceptClusterApi
    ?.getConceptClusterProcess(processId.value)
    .then((r) => {
      if (!current(version)) return
      if (
        !r.data.pipelineId ||
        r.data.status == PipelineResponseStatus.Successful ||
        r.data.status == PipelineResponseStatus.Failed
      ) {
        window.clearInterval(clusterPipelineInterval.value)
        clusterPipelineInterval.value = undefined
        if (!r.data.pipelineId) return
      }
      clusterPipeline.value = r.data
    })
    .then(() => {
      if (!current(version)) return
      if (clusterPipeline.value?.status === PipelineResponseStatus.Running)
        clusterPipelineInterval.value = window.setTimeout(loadClusterPipeline, 5000)
    })
    .catch((e: Error) => {
      if (!current(version)) return
      clusterPipelineInterval.value = undefined
      clusterPipeline.value = {
        pipelineId: processId.value,
        status: PipelineResponseStatus.Failed,
      }
      renderError(e)
    })
}

function confirmStartPipeline() {
  const version = generation
  $q.dialog({
    component: Dialog,
    componentProps: {
      message: skipPresent.value
        ? t('conceptCluster.confirmStartSkip', { skip: t('conceptCluster.skipPresent') })
        : t('conceptCluster.confirmStart', { skip: t('conceptCluster.skipPresent') }),
    },
  }).onOk(() => {
    if (!current(version)) return
    // Resume only by explicit existing-process intent; never delete implicitly.
    startPipeline().catch((e: Error) => { if (current(version)) renderError(e) })
  })
}

function confirmStopPipeline() {
  const version = generation
  $q.dialog({
    component: Dialog,
    componentProps: {
      message: t('conceptCluster.confirmStop'),
    },
  }).onOk(() => {
    if (current(version)) stopPipeline().catch((e: Error) => { if (current(version)) renderError(e) })
  })
}

function confirmDeletePipeline() {
  const version = generation
  $q.dialog({
    component: Dialog,
    componentProps: {
      message: t('conceptCluster.confirmDelete'),
    },
  }).onOk(() => {
    if (current(version)) deletePipeline().catch((e: Error) => { if (current(version)) renderError(e) })
  })
}

function confirmPublishClusters() {
  const version = generation
  $q.dialog({
    component: Dialog,
    componentProps: {
      message: t('conceptCluster.confirmPublish'),
    },
  }).onOk(() => {
    if (!current(version) || !verifiedExisting.value || !isAdmin.value) return
    conceptClusterApi
      ?.deleteConceptClustersForPipelineId(processId.value)
      .then(() => {
        if (!current(version)) return
        const creationDef = {
          graphIds: selectedGraphs.value.map((c) => c.id),
          phraseExclusions: [...excludedPhrases.value]
        } as ConceptClusterCreationDef
        conceptClusterApi
          ?.createConceptClustersForPipelineId(processId.value, creationDef)
          .then(() => { if (current(version)) loadClusterPipeline() })
          .catch((e: Error) => { if (current(version)) renderError(e) })
      })
      .catch((e: Error) => { if (current(version)) renderError(e) })
  })
}

async function startPipeline() {
  if (!alive || busy.value || !isAdmin.value) return
  if (!language.value) throw new Error('Select a pipeline language.')
  const version = generation
  const name = pipelineProcessName(processId.value)
  const existingIntent = !createNew.value || !!createdProcess.value
  busy.value = true
  selectionError.value = ''
  try {
    if (!await verifySelection(existingIntent, version) || !conceptPipelineApi || !current(version)) return
    const response = pipelineJsonConfig.value !== ''
      ? await conceptPipelineApi.startConceptGraphPipelineWithJson(
        props.selectedIndex,
        pipelineJsonBody(name, language.value, skipPresent.value, pipelineJsonConfig.value),
        props.dataSource.id,
      )
      : await conceptPipelineApi.startConceptGraphPipeline(
        name, props.dataSource.id, props.selectedIndex, skipPresent.value, false, language.value,
        undefined, undefined, undefined, undefined, undefined, undefined,
        pipelineMultipartOptions(props.selectedIndex),
      )
    if (!current(version)) {
      if (response.data.status !== PipelineResponseStatus.Failed) emit('pipelineChanged')
      return
    }
    pipelineResponseCheck(response)
    if (response.data.status === PipelineResponseStatus.Failed) return
    changed.value = true
    createdProcess.value = name
    verifiedExisting.value = true
    populateConfigMap()
    loadGraphPipeline()
  } finally {
    if (current(version)) busy.value = false
  }
}

function pipelineResponseCheck(r: AxiosResponse<PipelineResponse>) {
  if (r.data.status == PipelineResponseStatus.Failed) {
    notify(
      r.data.response != undefined
        ? r.data.response
        : 'No specific response given, but it seems to have failed. Please consult the backend logs.',
      'negative',
    )
  }
  return r
}

async function deletePipeline() {
  if (!alive || busy.value || !verifiedExisting.value) return
  const version = generation
  busy.value = true
  try {
    if (!await verifySelection(true, version) || !current(version)) return
    await conceptPipelineApi?.deleteConceptPipelineById(processId.value)
    if (!current(version)) {
      emit('pipelineChanged')
      return
    }
    window.clearTimeout(graphPipelineInterval.value)
    graphPipelineInterval.value = undefined
    clearConfig(processId.value)
    graphPipeline.value = undefined
    changed.value = true
    // Recreating a deleted process requires an explicit new-process name.
    verifiedExisting.value = false
  } finally {
    if (current(version)) busy.value = false
  }
}

async function stopPipeline() {
  if (!alive || busy.value || !verifiedExisting.value) return
  const version = generation
  if (await verifySelection(true, version) && current(version))
    return conceptPipelineApi?.stopConceptGraphPipeline(processId.value)
}

function getSelectedRowsString() {
  return t('recordSelected', selectedGraphs.value.length)
}

function conceptGraphStep() {
  if (step.value === 1) {
    loadConceptGraphs()
    stepper?.value?.next()
  } else {
    finishedPipelineManager = true
    dialogRef.value?.hide()
  }
}

function loadConceptGraphs() {
  if (!alive || !verifiedExisting.value) return
  const version = generation
  const name = processId.value
  conceptGraphs.value.length = 0
  conceptPipelineApi
    ?.getConceptGraphStatistics(name)
    .then(async (r) => {
      if (!current(version)) return
      for (const id in r.data) {
        if (!current(version)) return
        const labels = await conceptPipelineApi
          .getConceptGraph(name, id)
          .then((r) => {
            if (!r.data.nodes) return []
            return r.data.nodes
              .toSorted(comparePhrasesByDocumentCount)
              .slice(0, 3)
              .map((n) => n.label)
              .filter((l): l is string => !!l)
          })
          .catch((e: Error) => {
            if (current(version)) renderError(e)
            return []
          })
        if (!current(version)) return
        const graph = {
          id: id,
          nodes: r.data[id]?.nodes,
          edges: r.data[id]?.edges,
          phrases: labels.join(' | '),
        } as ConceptGraphObject
        conceptGraphs.value.push(graph)
        if (
          props.conceptCluster?.some((c) => c.id === id) &&
          !selectedGraphs.value.some((e) => e.id === id)
        ) {
          selectedGraphs.value.push(graph)
        }
      }
    })
    .then(() => { if (current(version)) loadClusterPipeline() })
    .catch((e: Error) => { if (current(version)) renderError(e) })
}

function configurePipeline() {
  if (!alive || busy.value || !isAdmin.value || !validProcessName.value) return
  const version = generation
  const lang = language.value
  // pipelineId only gets submitted to 'configure dialog' (and therefore a configuration for it is loaded)
  // when the relevant 'graphPipeline' is finished, else a language default configuration is loaded
  //ToDo: can't reset config to some default when pipeline didn't finish
  let pipelineIdSubmit = undefined
  if (isGraphPipelineFinished.value) pipelineIdSubmit = graphPipeline.value?.pipelineId
  $q.dialog({
    component: PipelineConfigForm,
    componentProps: {
      pipelineId: pipelineIdSubmit,
      savedConfig: pipelineJsonConfig.value,
      language: language.value,
    },
  })
    .onOk((jsonConfig: string) => {
      if (!current(version) || language.value !== lang) return
      pipelineJsonConfig.value = jsonConfig
      populateConfigMap()
      props.configJsonMap.get(processId.value)?.set(language.value!, jsonConfig)
    })
    .onCancel(() => {
      //ToDo: need something here to be done on Cancel?
    })
}

function hasPhraseForId(id: string) {
  if (selectedGraphs.value === undefined) return false
  return selectedPhrases.value.has(id) && selectedPhrases.value.get(id)!.length > 0
}

function hasExcludedPhrasesForId(id: string) {
  if (modifiedPhraseGroups.value != undefined && !modifiedPhraseGroups.value.has(id)) return false
  return modifiedPhraseGroups.value.get(id)
}

async function showPhrases(id: string) {
  if (!alive || !verifiedExisting.value) return
  const version = generation
  await conceptPipelineApi?.getConceptGraph(processId.value, id).then((r) => {
    if (!current(version)) return
    $q.dialog({
      component: PhraseDialog,
      componentProps: {
        phrases: r.data.nodes,
        storedPhrases: hasPhraseForId(id) ? selectedPhrases.value.get(id) : undefined,
      },
    }).onOk((phrasesPayload) => {
      if (current(version) && phrasesPayload != undefined) {
        selectedPhrases.value.set(id, phrasesPayload.committed)
        phrasesPayload.excluded.forEach((s: string) => excludedPhrases.value.add(s))
        if (r.data.nodes != undefined) modifiedPhraseGroups.value.set(id, r.data.nodes.length != phrasesPayload.committed.length)
      }
    })
  })
}

interface ConceptGraphObject {
  id: string
  nodes: number
  edges: number
  phrases: string
}
</script>
