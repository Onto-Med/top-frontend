import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Exercise the actual SFC handlers without requiring a browser/component harness.
const source = readFileSync(new URL('../src/components/Documents/DocumentSearchForm.vue', import.meta.url), 'utf8')
  .split('<script setup lang="ts">')[1].split('</script>')[0]
const ast = ts.createSourceFile('DocumentSearchForm.ts', source, ts.ScriptTarget.Latest, true)
const names = new Set(['documentRequestArguments', 'filterDocuments', 'prepareSelectedConcepts', 'chooseDocument', 'reloadDocuments', 'showRegenerateDialog', 'poseQuestionToRag'])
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
        return Promise.resolve({ data: { content: [{ id: 'ordinary-document' }], totalPages: 1 } })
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

for (const selected of [false, true]) {
  test(`both document request paths preserve argument positions (concepts selected: ${selected})`, async () => {
    const { context: c, requests } = harness()
    c.selectedConcepts.value = selected ? [1, 0] : []
    c.concepts.value = [{ id: 'concept-1' }, { id: 'concept-2' }]
    c.props.documentFilter = ['document-1', 'document-2']
    c.conceptMode.value = 'inclusive'
    c.mostImportantNodes.value = true
    c.documentApi.getDocuments = (...args) => {
      requests.push(args)
      return Promise.resolve({ data: { content: [], totalPages: 2 } })
    }
    await c.filterDocuments()
    await c.reloadDocuments('name filter', 4)
    const expected = (name, page) => [
      'source', 'index', selected ? 'analysis-1' : undefined, name,
      c.props.documentFilter, undefined, selected ? ['concept-2', 'concept-1'] : undefined,
      undefined, 'inclusive', true, page,
    ]
    // Normalize cross-realm arrays while retaining undefined argument positions.
    const normalize = (args) => Array.from(args, (value) => Array.isArray(value) ? Array.from(value) : value)
    assert.deepEqual(requests.map(normalize), [expected(undefined, 1), expected(undefined, 2), expected('name filter', 4)])
  })
}

test('document request paths retain ordinary-browsing guards', async () => {
  for (const invalid of [{ dataSource: undefined }, { selectedIndex: undefined }, { query: 'query' }]) {
    const { context: c, requests } = harness()
    Object.assign(c.props, invalid)
    await assert.rejects(c.filterDocuments(), /Select a source and index/)
    await c.reloadDocuments()
    assert.equal(requests.length, 0)
    assert.equal(c.documentsLoading.value, false)
  }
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
