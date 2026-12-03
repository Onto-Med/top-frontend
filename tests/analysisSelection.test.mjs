// Run directly: node --test tests/analysisSelection.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { runInNewContext } from 'node:vm'

const exportsObject = {}
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../src/utils/analysisSelection.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, { exports: exportsObject })
const { isServerBinding, isCompatibleAnalysis, soleAnalysis, canHighlightDocument } = exportsObject
const binding = { kind: 'server', dataSourceId: 'source', index: 'selected-alias' }
const analysis = { processId: 'independent-process', binding }
const reference = { dataSourceId: 'source', index: 'concrete-0001', documentId: 'original-id' }

test('requires complete authoritative server metadata, never guesses from names', () => {
  for (const invalid of [undefined, {}, { ...binding, kind: 'file' },
    { ...binding, dataSourceId: '' }, { ...binding, index: ' ' }]) {
    assert.equal(isServerBinding(invalid), false)
    assert.equal(isCompatibleAnalysis({ processId: 'source', binding: invalid }, 'source', 'selected-alias'), false)
  }
  assert.equal(isServerBinding(binding), true)
})

test('compatibility compares source and persisted selected index exactly, not process names', () => {
  assert.equal(isCompatibleAnalysis(analysis, 'source', 'selected-alias'), true)
  assert.equal(isCompatibleAnalysis(analysis, 'other-source', 'selected-alias'), false)
  assert.equal(isCompatibleAnalysis(analysis, 'source', 'concrete-0001'), false)
  assert.equal(isCompatibleAnalysis(analysis, 'source', ' selected-alias'), false)
  assert.equal(isCompatibleAnalysis(undefined, 'source', 'selected-alias'), false)
  assert.equal(isCompatibleAnalysis(analysis, 'source', undefined), false)
})

test('only a sole compatible analysis is autochosen; none and multiple stay explicit', () => {
  assert.equal(soleAnalysis([]), undefined)
  assert.equal(soleAnalysis([analysis]), 'independent-process')
  assert.equal(soleAnalysis([analysis, { ...analysis, processId: 'second-process' }]), undefined)
})

test('highlighting allows original concrete index under a compatible alias without rewriting identity', () => {
  const original = JSON.stringify(reference)
  assert.equal(canHighlightDocument(analysis, 'source', 'selected-alias', reference), true)
  assert.equal(JSON.stringify(reference), original)
  assert.equal(canHighlightDocument(analysis, 'source', 'selected-alias',
    { ...reference, index: 'concrete-after-rollover' }), true)
})

test('highlighting rejects incompatible source, selection, absent analysis and incomplete references', () => {
  assert.equal(canHighlightDocument(analysis, 'source', 'different-alias', reference), false)
  assert.equal(canHighlightDocument(undefined, 'source', 'selected-alias', reference), false)
  for (const invalid of [{ ...reference, dataSourceId: 'other-source' },
    { ...reference, index: '' }, { ...reference, documentId: ' ' }]) {
    assert.equal(canHighlightDocument(analysis, 'source', 'selected-alias', invalid), false)
  }
})
