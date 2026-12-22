<template>
  <q-dialog ref="dialogRef" @before-hide="finishDialog" @hide="onDialogHide">
    <q-card class="content" style="min-width: 600px; max-width: min-content">
      <q-card-section class="row items-center q-gutter-sm">
        <div class="text-h6">
          <q-icon name="smart_toy" />
          RAG — {{ process }}
        </div>
        <q-space />
        <q-btn v-close-popup icon="close" flat round dense />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <p>{{ t('rag.capturedScope', { count: frozenReferences.length }) }}</p>
        <q-input
          v-model="ragQuestion"
          outlined
          autofocus
          :disable="startedQuestioning"
          :label="t('question')"
          @keyup.enter="poseQuestion()"
        >
          <template #after>
            <q-btn
              v-if="!startedQuestioning"
              round dense flat icon="send" color="primary"
              :disable="!ragApi || startedQuestioning"
              :title="t('startThing', { thing: t('questioning') })"
              @click="poseQuestion()"
            />
            <q-spinner v-if="startedQuestioning" size="xs" class="q-ml-sm" />
          </template>
        </q-input>
      </q-card-section>
      <q-card-section v-if="result">
        <p v-if="result.retrievalOutcome === RetrievalOutcomeEnum.NoSources" class="text-grey">
          {{ t('rag.noSources') }}
        </p>
        {{ result.answer }}
      </q-card-section>
      <q-card-section v-if="result?.citations.length">
        <q-table
          :key="answerGeneration"
          row-key="id"
          wrap-cells
          :columns="[
            { name: 'marker', label: '#', field: (row: RAGCitation) => row.marker ?? '', align: 'left' },
            { name: 'name', label: t('document') + ' ' + t('name'), field: (row: RAGCitation) => citationDocumentLabel(row, t('rag.source')), align: 'left' },
            { name: 'snippet', label: '', field: 'snippet', align: 'left' },
          ]"
          :rows="result.citations"
          @row-click="showDocument"
        >
          <template #body-cell-name="cell">
            <q-td :props="cell" class="citation-text">{{ cell.value }}</q-td>
          </template>
          <template #body-cell-snippet="cell">
            <q-td :props="cell" class="citation-passage" @click.stop>
              <q-expansion-item v-if="cell.row.snippet" dense :label="t('rag.passage')">
                <div class="citation-text q-pa-sm">{{ cell.row.snippet }}</div>
              </q-expansion-item>
            </q-td>
          </template>
        </q-table>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { inject, onBeforeUnmount, ref } from 'vue'
import { RagApiKey } from 'boot/axios'
import useNotify from 'src/mixins/useNotify'
import {
  RAGScope, RetrievalOutcomeEnum,
  type ConceptCluster, type DataSource, type Document, type DocumentReference,
  type RAGAnswer, type RAGCitation,
} from '@onto-med/top-api'
import DocumentDetailsDialog from 'components/Documents/DocumentDetailsDialog.vue'
import { canHighlightDocument, type VerifiedAnalysis } from 'src/utils/analysisSelection'
import { citationDocumentLabel, isDocumentRagAnswer } from 'src/utils/ragProvenance'

interface ConceptColor {
  'background-color'?: string
  color?: string
}

const props = defineProps<{
  process: string
  documentReferences: DocumentReference[]
  previousResult?: RAGAnswer
  previousQuestion?: string
  dataSource: DataSource
  selectedIndex: string
  selectedAnalysis: VerifiedAnalysis
  selectedConcepts: number[]
  conceptColors: ConceptColor[]
  concepts: ConceptCluster[]
}>()
const emit = defineEmits([...useDialogPluginComponent.emits])
const ragApi = inject(RagApiKey)
const { t } = useI18n()
const $q = useQuasar()
const { dialogRef, onDialogHide } = useDialogPluginComponent()
const { renderError, notify } = useNotify()

// Own copies: later changes to a caller's arrays/props must never rescope this dialog.
const process = props.process
const frozenReferences = props.documentReferences.map((reference) => ({ ...reference }))
const dataSource = { ...props.dataSource }
const selectedIndex = props.selectedIndex
const selectedAnalysis = { ...props.selectedAnalysis, binding: { ...props.selectedAnalysis.binding } }
const selectedConcepts = [...props.selectedConcepts]
const conceptColors = props.conceptColors.map((color) => ({ ...color }))
const concepts = props.concepts.map((concept) => ({ ...concept }))
const ragQuestion = ref(props.previousQuestion)
const result = ref<RAGAnswer>()
// Citation IDs are response-local: remount expansions for each accepted answer.
const answerGeneration = ref(0)
const answeredQuestion = ref<string>()
const startedQuestioning = ref(false)
let live = true
let requestVersion = 0
let citationDialog: ReturnType<typeof $q.dialog> | undefined

if (props.previousResult && isDocumentRagAnswer(props.previousResult, frozenReferences)) {
  result.value = props.previousResult
  answeredQuestion.value = props.previousQuestion
}

function invalidateRequest() {
  live = false
  ++requestVersion
  citationDialog?.hide()
  citationDialog = undefined
}

function finishDialog() {
  if (!live) return
  invalidateRequest()
  // Emit the completed question/answer pair, never a pending or subsequently edited question.
  emit('ok', result.value ? { answer: result.value, question: answeredQuestion.value } : undefined)
}

onBeforeUnmount(invalidateRequest)

async function poseQuestion() {
  if (!live || startedQuestioning.value || !ragApi || !ragQuestion.value?.trim()) return
  const question = ragQuestion.value
  const request = ++requestVersion
  const current = () => live && request === requestVersion
  startedQuestioning.value = true
  try {
    const response = await ragApi.poseQuestionToRAGWithFilter(process, question, {
      scope: RAGScope.Documents,
      documentReferences: frozenReferences.map((reference) => ({ ...reference })),
    })
    if (!current()) return
    if (!isDocumentRagAnswer(response.data, frozenReferences))
      throw new Error(t('rag.incompatibleResponse'))
    result.value = response.data
    ++answerGeneration.value
    answeredQuestion.value = question
  } catch (error) {
    if (current()) renderError(error instanceof Error ? error : new Error(t('rag.incompatibleResponse')))
  } finally {
    if (current()) startedQuestioning.value = false
  }
}

function showDocument(_event: Event, citation: RAGCitation) {
  if (!live) return
  // Recheck the row at this boundary; never construct identity from the UI selection.
  if (!isDocumentRagAnswer({
    answer: '', scope: RAGScope.Documents, retrievalOutcome: RetrievalOutcomeEnum.SourcesFound,
    citations: [citation],
  }, frozenReferences) || !citation.reference) {
    notify(t('rag.sourceUnavailable'), 'warning')
    return
  }
  const reference = { ...citation.reference }
  const document: Document = {
    id: reference.documentId, name: citationDocumentLabel(citation, t('rag.source')), reference,
  }
  citationDialog?.hide()
  const dialog = $q.dialog({
    component: DocumentDetailsDialog,
    componentProps: {
      document, availableDocuments: [document], dataSource, selectedIndex, selectedAnalysis,
      selectedConcepts: canHighlightDocument(selectedAnalysis, dataSource.id, selectedIndex, reference)
        ? [...selectedConcepts] : [],
      conceptColors, concepts,
      ragReference: { ref: citation.marker ?? citation.id, retrievedSnippet: citation.snippet },
    },
  })
  citationDialog = dialog
  dialog.onDismiss(() => {
    if (citationDialog === dialog) citationDialog = undefined
  })
}
</script>

<style scoped>
.citation-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.citation-passage {
  width: 240px;
  max-width: 240px;
}
</style>
