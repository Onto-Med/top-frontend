import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const exportsObject = {}
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../src/utils/phraseOrdering.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, { exports: exportsObject })
const { comparePhrasesByDocumentCount: compare } = exportsObject

test('phrases sort by descending document count with missing counts last', () => {
  const phrases = [
    { id: 'missing' }, { id: 'empty', documents: [] },
    { id: 'one', documents: ['a'] }, { id: 'two', documents: ['a', 'b'] },
  ]
  assert.deepEqual(phrases.toSorted(compare).map(({ id }) => id), ['two', 'one', 'empty', 'missing'])
  assert.equal(compare(phrases[1], phrases[0]), -1)
  assert.equal(compare(phrases[0], phrases[1]), 1)
})

test('equal counts, including two missing counts, compare as zero', () => {
  assert.equal(compare({}, {}), 0)
  assert.equal(compare({ documents: [] }, { documents: [] }), 0)
  assert.equal(compare({ documents: ['a'] }, { documents: ['b'] }), 0)
})

test('comparison does not mutate phrases or document arrays', () => {
  const a = Object.freeze({ documents: Object.freeze(['a', 'b']) })
  const b = Object.freeze({ documents: Object.freeze(['c']) })
  const phrases = Object.freeze([b, a])
  assert.equal(compare(a, b), -1)
  assert.equal(compare(b, a), 1)
  assert.deepEqual(phrases.toSorted(compare), [a, b])
  assert.deepEqual(phrases, [b, a])
  assert.deepEqual(a.documents, ['a', 'b'])
  assert.deepEqual(b.documents, ['c'])
})
