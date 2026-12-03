import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { runInNewContext } from 'node:vm'
import axios from 'axios'
import sdk from '@onto-med/top-api'

const exportsObject = {}
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../src/utils/pipelineRequest.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, { exports: exportsObject, FormData })
const { pipelineJsonBody, pipelineMultipartOptions, pipelineProcessName, verifyPipelineChoice,
  parsePipelineConfiguration } = exportsObject

test('generated multipart request sends a scalar index and preserves flags, auth and config files', async () => {
  let captured
  const client = axios.create({ adapter: async (config) => {
    captured = config
    return { data: {}, status: 202, statusText: 'Accepted', headers: {}, config }
  } })
  client.interceptors.request.use((config) => {
    config.headers.Authorization = 'Bearer test-token'
    return config
  })
  const api = new sdk.ConceptPipelineApi(undefined, '', client)
  const files = ['labels', 'dataConfig', 'embeddingConfig', 'clusteringConfig', 'graphConfig']
    .map((name) => new Blob([`${name} content`], { type: 'text/plain' }))
  await api.startConceptGraphPipeline(
    'process', 'source', 'selected-alias', true, false, 'en',
    undefined, ...files, pipelineMultipartOptions('selected-alias'),
  )
  assert.equal(captured.method, 'post')
  assert.equal(captured.url, '/concept_pipeline')
  assert.equal(captured.headers.Authorization, 'Bearer test-token')
  const form = captured.data
  assert.ok(form instanceof FormData)
  assert.deepEqual([...form.keys()], [
    'pipelineId', 'dataSourceId', 'index', 'skipPresent', 'returnStatistics', 'language',
    'labels', 'dataConfig', 'embeddingConfig', 'clusteringConfig', 'graphConfig',
  ])
  for (const [key, value] of Object.entries({ pipelineId: 'process', dataSourceId: 'source',
    index: 'selected-alias', skipPresent: 'true', returnStatistics: 'false', language: 'en' })) {
    assert.equal(form.get(key), value)
  }
  assert.equal(form.has('data'), false) // TOP server input must not upload a ZIP.
  for (const [offset, key] of ['labels', 'dataConfig', 'embeddingConfig', 'clusteringConfig', 'graphConfig'].entries()) {
    assert.equal(await form.get(key).text(), await files[offset].text())
    assert.equal(form.get(key).type, 'text/plain')
  }
  const serialized = await new Response(form).text()
  assert.match(serialized, /name="index"\r?\n\r?\nselected-alias\r?\n/)
  assert.doesNotMatch(serialized, /name="index"; filename=/)
})

test('pipeline body retains selected process and object config, with boolean resume flags', () => {
  const body = JSON.parse(pipelineJsonBody('selected-analysis', 'en', true, '{"nested":{"enabled":true}}'))
  assert.deepEqual(body, {
    name: 'selected-analysis', language: 'en', return_statistics: false, skip_present: true,
    config: { nested: { enabled: true } },
  })
  assert.equal(JSON.parse(pipelineJsonBody('selected-analysis', 'de', false, '{}')).skip_present, false)
  assert.equal('input' in body, false)
  assert.equal('dataSourceId' in body, false)
})

test('defaults through SDK, editor tree/text save and SDK start retain JSON objects', async () => {
  const defaults = { data: { enabled: true, model: 'en_model', limit: 3 }, graph: {} }
  let captured
  const client = axios.create({ adapter: async (config) => {
    captured = config
    return { data: defaults, status: 200, statusText: 'OK', headers: {}, config }
  } })
  const api = new sdk.ConceptPipelineApi(undefined, '', client)
  const response = await api.getConceptGraphPipelineConfiguration(undefined, 'en')
  const editorTreeValue = parsePipelineConfiguration(response.data)
  // Tree mode emits a parsed object; text mode emits JSON text.
  for (const editorValue of [editorTreeValue, JSON.stringify(editorTreeValue)]) {
    const savedConfig = JSON.stringify(parsePipelineConfiguration(editorValue))
    const body = pipelineJsonBody('new-process', 'en', true, savedConfig)
    await api.startConceptGraphPipelineWithJson('index', body, 'source')
    assert.deepEqual(JSON.parse(captured.data).config, defaults)
    assert.equal(JSON.parse(captured.data).name, 'new-process')
    assert.equal(captured.headers.getContentType(), 'application/json')
  }
  // Also tolerate objects cached by the old tree-mode save handler.
  assert.deepEqual(JSON.parse(pipelineJsonBody('new-process', 'en', true, editorTreeValue)).config, defaults)
})

test('invalid text reports actionable validation, not a raw parser error', () => {
  for (const value of ['{model=en}', "{'model': True}", 'model: en', '{']) {
    assert.throws(() => parsePipelineConfiguration(value), /must be valid JSON.*Edit Pipeline/)
  }
})

test('new process uses an explicit nonblank trimmed name, not a source-derived identity', () => {
  assert.equal(pipelineProcessName('  named-analysis  '), 'named-analysis')
  for (const name of ['', ' ', '\n\t']) assert.throws(() => pipelineProcessName(name))
  assert.doesNotThrow(() => verifyPipelineChoice(false, false, undefined, 'source', 'index'))
  assert.throws(() => verifyPipelineChoice(false, false, undefined, 'source', ''))
})

test('existing intent requires an existing verified exact server binding', () => {
  const binding = { kind: 'server', dataSourceId: 'source', index: 'index' }
  assert.doesNotThrow(() => verifyPipelineChoice(true, true, binding, 'source', 'index'))
  assert.throws(() => verifyPipelineChoice(true, false, undefined, 'source', 'index'))
  for (const invalid of [undefined, {}, { ...binding, kind: 'file' },
    { ...binding, dataSourceId: 'other' }, { ...binding, index: 'other' }]) {
    assert.throws(() => verifyPipelineChoice(true, true, invalid, 'source', 'index'))
    assert.throws(() => verifyPipelineChoice(false, true, invalid, 'source', 'index'))
  }
  assert.throws(() => verifyPipelineChoice(false, true, binding, 'source', 'index'), /already exists/)
})

test('rejects quoted config, nonobjects, malformed JSON and user-supplied input binding', () => {
  for (const invalid of ['"{}"', '[]', 'null', 'true', '1', '{', '{"input":{}}']) {
    assert.throws(() => pipelineJsonBody('selected-analysis', 'en', true, invalid))
  }
})
