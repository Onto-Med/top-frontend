import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Exercise the actual SFC handlers without requiring a browser/component harness.
const source = readFileSync(new URL('../src/components/Documents/DocumentSearchForm.vue', import.meta.url), 'utf8')
  .split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('DocumentSearchForm.ts', source, ts.ScriptTarget.Latest, true)
const names = new Set(['prepareSelectedConcepts', 'chooseDocument', 'reloadDocuments', 'showRegenerateDialog', 'poseQuestionToRag'])
const handlers = ast.statements.filter((node) => ts.isFunctionDeclaration(node) && names.has(node.name?.text))
  .map((node) => node.getText(ast)).join('\n')
const compiled = ts.transpile(handlers, { target: ts.ScriptTarget.ES2022 })
const ref = (value) => ({ value })

function harness() {
  const dialogs = []
  const requests = []
  const context = {
    DocumentGatheringMode: { Exclusive: 'exclusive' },
    conceptMode: ref('exclusive'), selectedConcepts: ref([0]),
    selectedColors: ref([{}]), conceptColors: [{ color: 'red' }],
    concepts: ref([{ id: 'concept-1' }]),
    selectionVersion: 1, navigationRequest: 0, documentRequest: 0,
    detailsDialog: undefined, ragDialog: undefined, pipelineDialog: undefined,
    documents: ref({ content: [] }), document_: ref(), documentLoadError: ref(''),
    provideUpload: ref(false), documentsLoading: ref(false), mostImportantNodes: ref(false),
    selectedProcessId: ref('analysis-1'),
    props: { dataSource: { id: 'source' }, selectedIndex: 'index', selectedAnalysis: { processId: 'analysis-1' } },
    documentReferenceKey: (document) => document.id,
    requireDocumentReference: (document) => document,
    filterDocuments: async () => new Map(),
    DocumentDetailsDialog: {}, ConceptClusterDialog: {}, RAGQuestionDialog: {},
    pipelineManagementAvailable: ref(true), isAdmin: ref(true), pipelineConfigMap: ref({}),
    migrationActionsAvailable: ref(true), checkPipeline: async () => {},
    ragApi: { getStatusOfRAG: async () => ({ data: { active: true } }) },
    ragColor: ref(''), ragResult: ref(), ragQuestion: ref(),
    emit: () => {}, renderError: (error) => { throw error },
    $q: {
      dialog() {
        let dismissed = false
        const dismissCallbacks = []
        const dialog = {
          hideCalls: 0,
          hide() {
            // Match Quasar create-dialog: hide after onHide dereferences vm.$ with vm=null.
            if (dismissed) throw new TypeError('can\'t access property "$", vm is null')
            this.hideCalls++
          },
          onOk() { return this },
          onDismiss(callback) { dismissCallbacks.push(callback); return this },
          dismiss() { dismissed = true; dismissCallbacks.forEach((callback) => callback()) },
        }
        dialogs.push(dialog)
        return dialog
      },
    },
    documentApi: {
      getDocuments(...args) {
        requests.push(args)
        return Promise.resolve({ data: { content: [{ id: 'ordinary-document' }] } })
      },
    },
  }
  runInNewContext(compiled, context)
  return { context, dialogs, requests }
}

test('deselecting the final exclusive concept stays empty and requests ordinary documents', async () => {
  const { context: c, requests } = harness()
  c.selectedConcepts.value = []
  c.prepareSelectedConcepts()
  assert.equal(c.selectedConcepts.value.length, 0)
  await c.reloadDocuments()
  assert.equal(requests[0][2], undefined, 'no analysis scope')
  assert.equal(requests[0][6], undefined, 'no concept IDs')
  assert.equal(c.documents.value.content[0].id, 'ordinary-document')
  assert.equal(c.props.selectedAnalysis.processId, 'analysis-1')
})

test('exclusive selection keeps only the last real concept', () => {
  const { context: c } = harness()
  c.selectedConcepts.value = [0, 1]
  c.prepareSelectedConcepts()
  assert.deepEqual(Array.from(c.selectedConcepts.value), [1])
})

test('dismissed document dialog is not hidden again when concepts change', async () => {
  const { context: c, dialogs } = harness()
  await c.chooseDocument({ id: 'document-1' })
  dialogs[0].dismiss()
  assert.equal(c.detailsDialog, undefined)
  c.selectedConcepts.value = []
  c.prepareSelectedConcepts()
  await c.reloadDocuments()
  assert.equal(dialogs[0].hideCalls, 0)
})

test('late dismissal of a replaced dialog cannot clear its replacement', async () => {
  const { context: c, dialogs } = harness()
  await c.chooseDocument({ id: 'document-1' })
  await c.chooseDocument({ id: 'document-2' })
  assert.equal(dialogs[0].hideCalls, 1)
  dialogs[0].dismiss()
  assert.equal(c.detailsDialog, dialogs[1])
  await c.reloadDocuments()
  assert.equal(dialogs[1].hideCalls, 1)
})

test('an older filtered response cannot overwrite the clear-selection response', async () => {
  const { context: c } = harness()
  const pending = []
  c.documentApi.getDocuments = () => new Promise((resolve) => pending.push(resolve))
  const filtered = c.reloadDocuments()
  c.selectedConcepts.value = []
  c.prepareSelectedConcepts()
  const ordinary = c.reloadDocuments()
  pending[1]({ data: { content: [{ id: 'ordinary' }] } })
  await ordinary
  pending[0]({ data: { content: [{ id: 'stale-filtered' }] } })
  await filtered
  assert.equal(c.documents.value.content[0].id, 'ordinary')
})

test('pipeline and RAG dialog handles are released on dismissal too', async () => {
  const { context: c, dialogs } = harness()
  c.showRegenerateDialog()
  dialogs[0].dismiss()
  assert.equal(c.pipelineDialog, undefined)
  await c.poseQuestionToRag()
  dialogs[1].dismiss()
  assert.equal(c.ragDialog, undefined)
})
