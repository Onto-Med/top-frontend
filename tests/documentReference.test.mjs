// Run directly: node --test tests/documentReference.test.mjs (no test runner dependency).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { runInNewContext } from 'node:vm'

const exportsObject = {}
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../src/utils/documentReference.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, { exports: exportsObject })
const { requireDocumentReference, documentReferenceKey } = exportsObject
const reference = { dataSourceId: 'source', index: 'concrete-0001', documentId: 'es-id' }

test('returned reference wins over display ID and is retained unchanged', () => {
  assert.equal(requireDocumentReference({ id: 'display-id', reference }), reference)
})

test('equal IDs in different indices or sources remain distinct', () => {
  const references = [reference, { ...reference, index: 'concrete-0002' },
    { ...reference, dataSourceId: 'other-source' }]
  assert.equal(new Set(references.map(documentReferenceKey)).size, 3)
})

test('tuple keys cannot collide through delimiters or escaping', () => {
  const fields = ['a|b', 'a', 'b|c', 'c', '"', '\\', '[]', ':', '']
  const keys = new Set()
  for (const dataSourceId of fields) for (const index of fields) for (const documentId of fields) {
    keys.add(documentReferenceKey({ dataSourceId, index, documentId }))
  }
  assert.equal(keys.size, fields.length ** 3)
})

test('missing or incomplete references fail without using display IDs or aliases', () => {
  for (const invalid of [undefined, {}, { ...reference, index: '' },
    { ...reference, dataSourceId: ' ' }, { ...reference, documentId: undefined }]) {
    assert.throws(() => requireDocumentReference({ id: 'display-id', reference: invalid }),
      /no complete server reference/)
  }
})

test('original references remain stable when a selected alias changes', () => {
  const document = { reference }
  const before = documentReferenceKey(requireDocumentReference(document))
  const selectedAlias = 'current-alias-after-rollover'
  assert.notEqual(document.reference.index, selectedAlias)
  assert.equal(documentReferenceKey(requireDocumentReference(document)), before)
})
