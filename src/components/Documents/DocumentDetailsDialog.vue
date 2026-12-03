<template>
  <q-dialog ref="dialogRef" @before-hide="invalidateRequest">
    <q-card class="content">
      <q-card-section class="row items-center">
        <q-btn-group push spread>
          <q-btn
            icon="keyboard_arrow_left"
            :disable="docIdx <= 0"
            no-caps
            @click="displayDocument(-1)"
          />
          <q-btn
            icon="keyboard_arrow_right"
            :disable="docIdx >= availableDocuments.length - 1"
            no-caps
            @click="displayDocument(1)"
          />
        </q-btn-group>
        <q-space />
        <div class="text-h6">
          <q-icon name="article" />
          {{ slide }}
        </div>
        <q-space />
        <q-btn v-close-popup icon="close" flat round dense />
      </q-card-section>

      <q-separator />

      <q-card-section v-if="currentRagReference" class="q-pb-none">
        <q-banner rounded class="rag-reference-banner">
          <template #avatar>
            <q-icon name="manage_search" color="primary" />
          </template>
          <div class="text-subtitle2">RAG source {{ currentRagReference.ref }}</div>
          <div class="q-mt-xs row q-gutter-xs">
            <q-chip
              v-if="formatRange(currentRagReference.documentHighlightStart, currentRagReference.documentHighlightEnd)"
              dense
              color="orange-2"
              text-color="dark"
            >
              Highlight:
              {{ formatRange(currentRagReference.documentHighlightStart, currentRagReference.documentHighlightEnd) }}
            </q-chip>
            <q-chip
              v-if="formatRange(currentRagReference.chunkStart, currentRagReference.chunkEnd)"
              dense
              color="blue-1"
              text-color="dark"
            >
              Chunk: {{ formatRange(currentRagReference.chunkStart, currentRagReference.chunkEnd) }}
            </q-chip>
          </div>
          <div
            v-if="currentRagReference.retrievedSnippet"
            class="rag-snippet q-mt-sm"
            :style="{ maxHeight: `${ragSnippetHeight}px` }"
          >
            {{ currentRagReference.retrievedSnippet }}
          </div>
          <div
            v-if="currentRagReference.retrievedSnippet"
            class="rag-banner-resize-handle q-mt-xs"
            title="Drag to resize"
            @pointerdown.prevent="startResizeRagBanner"
          >
            <q-icon name="drag_handle" size="sm" />
          </div>
        </q-banner>
      </q-card-section>

      <q-banner v-if="loadError" class="text-negative">{{ loadError }}</q-banner>
      <q-linear-progress v-if="loading" indeterminate />
      <q-card-section class="document-section">
        <div class="document-scroll-container q-pa-none">
          <q-scroll-area class="highlighted-text">
            <!-- eslint-disable-next-line vue/no-v-html -->
            <pre
              id="document-scrolled-area"
              class="q-pa-sm q-ma-none"
              v-html="documentRef?.highlightedText"
            />
          </q-scroll-area>
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { ConceptCluster, DataSource, Document } from '@onto-med/top-api'
import { useDialogPluginComponent, scroll } from 'quasar'
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { documentReferenceKey, requireDocumentReference } from 'src/utils/documentReference'
import { canHighlightDocument, type VerifiedAnalysis } from 'src/utils/analysisSelection'
import { DocumentApiKey } from 'src/boot/axios'
import useNotify from 'src/mixins/useNotify'

const { renderError } = useNotify()
const { getScrollTarget } = scroll
const documentApi = inject(DocumentApiKey)

interface ConceptColor {
  'background-color'?: string
  color?: string
}

interface RagReference {
  ref: string
  chunkStart?: number | null
  chunkEnd?: number | null
  documentHighlightStart?: number | null
  documentHighlightEnd?: number | null
  retrievedSnippet?: string
  highlight?: string
}

const props = defineProps<{
  document: Document
  availableDocuments: Document[]
  documentQueryOffsets?: { [key: string]: string[] } | undefined
  dataSource: DataSource
  selectedIndex?: string
  selectedAnalysis?: VerifiedAnalysis
  selectedConcepts: number[]
  conceptColors: ConceptColor[]
  concepts: ConceptCluster[]
  ragReference?: RagReference
  ragReferences?: Record<string, RagReference>
}>()

const { dialogRef } = useDialogPluginComponent()

const slide = ref(props.document.name)
const docIdx = ref(0)
const documentRef = ref<Document>()
const loading = ref(false)
const loadError = ref('')
let detailRequest = 0
function invalidateRequest() {
  ++detailRequest
}
const ragSnippetHeight = ref(88)
const resizeStartY = ref<number>()
const resizeStartHeight = ref<number>()
const currentRagReference = computed(() => {
  const documentId = documentRef.value?.reference?.documentId
  if (documentId != undefined && props.ragReferences?.[documentId] != undefined) {
    return props.ragReferences[documentId]
  }
  return props.ragReference
})

watch([() => props.document, () => props.availableDocuments, () => props.dataSource,
  () => props.selectedIndex, () => props.selectedAnalysis], () => {
  void displayDocument(0)
}, { immediate: true })

onBeforeUnmount(() => {
  invalidateRequest()
  stopResizeRagBanner()
})

function formatRange(start?: number | null, end?: number | null): string {
  return start != undefined && end != undefined ? `${start}-${end}` : ''
}

function startResizeRagBanner(event: PointerEvent) {
  resizeStartY.value = event.clientY
  resizeStartHeight.value = ragSnippetHeight.value
  window.addEventListener('pointermove', resizeRagBanner)
  window.addEventListener('pointerup', stopResizeRagBanner)
}

function resizeRagBanner(event: PointerEvent) {
  if (resizeStartY.value == undefined || resizeStartHeight.value == undefined) return
  const delta = event.clientY - resizeStartY.value
  ragSnippetHeight.value = Math.min(Math.max(resizeStartHeight.value + delta, 48), 320)
}

function stopResizeRagBanner() {
  resizeStartY.value = undefined
  resizeStartHeight.value = undefined
  window.removeEventListener('pointermove', resizeRagBanner)
  window.removeEventListener('pointerup', stopResizeRagBanner)
}

async function displayDocument(dir: number) {
  const request = ++detailRequest
  loading.value = true
  loadError.value = ''
  documentRef.value = undefined
  try {
    const target = dir === 0 ? props.document : props.availableDocuments[docIdx.value + dir]
    if (!target) throw new Error('The requested document is unavailable.')
    const reference = requireDocumentReference(target)
    const key = documentReferenceKey(reference)
    docIdx.value = props.availableDocuments.findIndex((document) =>
      documentReferenceKey(requireDocumentReference(document)) === key)
    slide.value = target.name
    const highlight = props.selectedConcepts.length > 0
    if (highlight && !canHighlightDocument(
      props.selectedAnalysis, props.dataSource.id, props.selectedIndex, reference,
    )) throw new Error('Graph highlighting requires a compatible analysis and original document reference.')
    const highlightConcepts = highlight ? props.selectedConcepts.map((idx) => {
      const concept = props.concepts[idx]
      if (!concept?.id) throw new Error('The selected analysis concept is unavailable.')
      const background = props.conceptColors[idx]?.['background-color']
      const foreground = props.conceptColors[idx]?.color
      return background ? `$color::${background}|${foreground}::color$${concept.id}` : concept.id
    }) : undefined
    if (!documentApi) throw new Error('Document retrieval is unavailable.')

    const response = await documentApi.getSingleDocumentById(
      reference.documentId,
      reference.dataSourceId,
      reference.index,
      highlight ? props.selectedAnalysis?.processId : undefined,
      highlightConcepts,
      props.documentQueryOffsets?.[reference.documentId],
    )
    if (request !== detailRequest) return
    if (documentReferenceKey(requireDocumentReference(response.data)) !== key)
      throw new Error('The returned document does not match the requested server reference.')
    documentRef.value = response.data
    slide.value = response.data.name
    const scrollArea = document.getElementById('document-scrolled-area')
    if (scrollArea) getScrollTarget(scrollArea).scrollTo(0, 0)
  } catch (error) {
    if (request !== detailRequest) return
    const failure = error instanceof Error ? error : new Error('Document retrieval failed.')
    loadError.value = failure.message
    renderError(failure)
  } finally {
    if (request === detailRequest) loading.value = false
  }
}
</script>

<style scoped lang="scss">
.content {
  display: flex;
  flex-direction: column;
  width: 750px;
  max-width: 80vw;
  height: 90vh;
  overflow: hidden;
}
.rag-reference-banner {
  background: #fff8e1;
  border-left: 4px solid var(--q-primary);
}

.rag-snippet {
  overflow: auto;
  white-space: pre-wrap;
}

.rag-banner-resize-handle {
  align-items: center;
  color: $grey-7;
  cursor: ns-resize;
  display: flex;
  justify-content: center;
  line-height: 1;
  user-select: none;
}

.rag-banner-resize-handle:hover {
  color: var(--q-primary);
}

.document-section {
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}

.document-scroll-container {
  height: 100%;
  min-height: 0;
}

.highlighted-text {
  height: 100%;
  width: 100%;
  pre {
    font-family: inherit;
    text-wrap: wrap;
    word-wrap: break-word;
    white-space: pre-wrap;
    white-space: -moz-pre-wrap;
    white-space: -pre-wrap;
    white-space: -o-pre-wrap;
  }
}
</style>
<style lang="scss">
.highlighted-text .q-scrollarea__content {
  width: 100% !important;
}
</style>
