<template>
  <q-dialog ref="dialogRef">
    <q-card class="content" style="min-width: 600px; max-width: min-content">
      <q-card-section class="row items-center q-gutter-sm">
        <div class="text-h6">
          <q-icon name="smart_toy" />
          RAG — {{ props.process }}
        </div>
        <q-space />
        <q-btn icon="close" v-close-popup flat round dense @click="dismissedRag=true" />
      </q-card-section>

      <q-separator />

      <q-card-section>
        <p>Questions address the selected analysis corpus, not the current document listing.</p>
        <q-input
          v-model="ragQuestion"
          outlined
          autofocus
          :label="t('question')"
          @keyup.enter="poseQuestion()"
        >
          <template #after>
            <q-btn
              v-if="!startedQuestioning"
              round
              dense
              flat
              icon="send"
              color="primary"
              :disable="!ragApi || startedQuestioning"
              :title="t('startThing', { thing: t('questioning') })"
              @click="poseQuestion()"
            />
            <q-spinner v-if="startedQuestioning" size="xs" class="q-ml-sm" />
          </template>
        </q-input>
      </q-card-section>

      <q-card-section>
        {{ ragAnswer }}
      </q-card-section>

      <q-card-section v-if="ragAdditionalInfoArr != undefined && ragAdditionalInfoArr.length > 0">
        <p class="text-grey">Citation details unavailable: no verified exact document references in this response.</p>
        <q-table
          :columns="[
            { name: 'ref', label: '#', field: 'ref', align: 'left' },
            { name: 'name', label: documentNameStr, field: 'name', align: 'left' },
            { name: 'id', label: documentIdStr, field: 'id', align: 'left' },
          ]"
          :rows="ragAdditionalInfoArr"
          @row-click="showDocument"
        />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { useDialogPluginComponent } from 'quasar'
import { useI18n } from 'vue-i18n'
import { computed, inject, onBeforeUnmount, onMounted, PropType, ref } from 'vue'
import { RagApiKey } from 'boot/axios'
import useNotify from 'src/mixins/useNotify'
import { ConceptCluster, DataSource, RAGAnswer } from '@onto-med/top-api'

const ragApi = inject(RagApiKey)
const { t } = useI18n()
const { dialogRef, onDialogOK } = useDialogPluginComponent()

interface ConceptColor {
  'background-color'?: string
  color?: string
}

const props = defineProps({
  process: String,
  previousResult: Object as PropType<RAGAnswer>,
  previousQuestion: String,
  dataSource: Object as PropType<DataSource>,
  selectedConcepts: {
    type: Array as PropType<number[]>,
    default: () => [],
  },
  conceptColors: {
    type: Array as PropType<ConceptColor[]>,
    default: () => [],
  },
  concepts: {
    type: Array as PropType<ConceptCluster[]>,
    default: () => [],
  },
})

const { renderError, notify } = useNotify()
const dismissedRag = ref<boolean>(false)
const ragQuestion = ref<string>()
const ragAnswer = ref<string>()
const ragAdditionalInfo = ref<string>()
const ragAdditionalInfoArr = ref<DocumentReference[]>()
const startedQuestioning = ref<boolean>(false)
const documentNameStr = computed(() => t('document') + " " + t('name'))
const documentIdStr = computed(() => t('document') + " Id")

onMounted(() => {
  ragQuestion.value = props.previousQuestion
  if (props.previousResult === undefined) return
  parseRagAnswer(props.previousResult)
})

onBeforeUnmount(() => {
  if (!dismissedRag.value) {
    onDialogOK({
      answer: { answer: ragAnswer.value, info: ragAdditionalInfo.value } as RAGAnswer,
      question: ragQuestion.value
    })
  } else { onDialogOK(undefined) }
})

async function poseQuestion() {
  if (startedQuestioning.value || !ragApi || !props.process || !ragQuestion.value?.trim()) return
  startedQuestioning.value = true
  await ragApi
    .poseQuestionToRAG(props.process, ragQuestion.value)
    .then((r) => parseRagAnswer(r.data))
    .catch((e) => renderError(e))
    .finally(() => wrapUpQuestioning())
}

function showDocument() {
  notify('Citation detail is unavailable: the RAG response does not provide a verified exact document reference.', 'warning')
}

function parseRagAnswer(r: RAGAnswer) {
  ragAnswer.value = r.answer
  ragAdditionalInfo.value = r.info
  const arr: DocumentReference[] = []
  if (r.info != undefined) {
    Object.entries(JSON.parse(r.info)).forEach((entry) => {
      const result = entry[1] as DocumentResult
      arr.push({
        name: result.doc_name,
        id: result.doc_id,
        ref: entry[0],
        chunkStart: result.chunk_start,
        chunkEnd: result.chunk_end,
        documentHighlightStart: result.document_highlight_start,
        documentHighlightEnd: result.document_highlight_end,
        retrievedSnippet: result.retrieved_snippet,
        highlight: result.highlight,
      })
    })
  }
  ragAdditionalInfoArr.value = arr
}

function wrapUpQuestioning() {
  startedQuestioning.value = false
}

interface DocumentReference {
  name: string
  id: string
  ref: string
  chunkStart?: number | null
  chunkEnd?: number | null
  documentHighlightStart?: number | null
  documentHighlightEnd?: number | null
  retrievedSnippet?: string
  highlight?: string
}

interface DocumentResult {
  doc_id: string
  doc_name: string
  chunk_start?: number | null
  chunk_end?: number | null
  document_highlight_start?: number | null
  document_highlight_end?: number | null
  retrieved_snippet?: string
  highlight?: string
}
</script>
<style scoped lang="scss"></style>
