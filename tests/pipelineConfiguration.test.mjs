import { test } from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import sdk from '@onto-med/top-api'

test('configuration SDK omits an absent process ID and retains language and saved-process ID', async () => {
  const requests = []
  const client = axios.create({ adapter: async (config) => {
    requests.push(new URL(config.url, 'http://unused.invalid'))
    return { data: { data: {}, graph: {} }, status: 200, statusText: 'OK', headers: {}, config }
  } })
  const api = new sdk.ConceptPipelineApi(undefined, '', client)
  for (const language of ['en', 'de']) {
    const result = await api.getConceptGraphPipelineConfiguration(undefined, language)
    assert.deepEqual(result.data, { data: {}, graph: {} })
    const url = requests.at(-1)
    assert.equal(url.pathname, '/concept_pipeline/configuration')
    assert.equal(url.searchParams.has('pipelineId'), false)
    assert.equal(url.searchParams.get('language'), language)
    assert.doesNotMatch(url.search, /undefined|null/)
  }
  await api.getConceptGraphPipelineConfiguration('saved-process', 'de')
  assert.equal(requests.at(-1).searchParams.get('pipelineId'), 'saved-process')
  assert.equal(requests.at(-1).searchParams.get('language'), 'de')
})
