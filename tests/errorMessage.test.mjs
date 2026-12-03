import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { runInNewContext } from 'node:vm'

const exportsObject = {}
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../src/utils/errorMessage.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, { exports: exportsObject })
const { errorMessage } = exportsObject

test('HTTP errors preserve plain server text, structured JSON and serialized JSON messages', () => {
  for (const data of ['Pipeline initialization failed.', { message: 'Pipeline initialization failed.' },
    '{"message":"Pipeline initialization failed."}', '"Pipeline initialization failed."']) {
    assert.equal(errorMessage({ message: 'Request failed with status code 500',
      response: { status: 500, data } }), 'Pipeline initialization failed.')
  }
  assert.equal(errorMessage({ message: 'HTTP failure', response: { status: 500, data: '<html>Server error</html>' } }),
    '<html>Server error</html>')
})

test('unknown/empty HTTP bodies retain status, and local/network errors retain their message', () => {
  for (const data of [null, {}, '', ' ', { message: {} }, 'null']) {
    assert.equal(errorMessage({ message: 'HTTP failure', response: { status: 500, data } }), 'Status Code: 500')
  }
  assert.equal(errorMessage(new Error('Pipeline configuration must be valid JSON.')), 'Pipeline configuration must be valid JSON.')
  assert.equal(errorMessage(new Error('Network Error')), 'Network Error')
})
