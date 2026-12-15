import type { RawAxiosRequestConfig } from 'axios'

// Compatibility with SDKs generated before the multipart index was declared a plain scalar.
// Keep the generated request, authentication and file parts; replace only its JSON Blob index.
export function pipelineMultipartOptions(index: string): RawAxiosRequestConfig {
  return {
    transformRequest: [(data: unknown) => {
      if (!(data instanceof FormData)) throw new Error('Expected multipart pipeline input.')
      data.set('index', index)
      return data
    }],
  }
}

export function pipelineProcessName(value: string): string {
  const name = value.trim()
  if (!name) throw new Error('Enter a nonblank process name.')
  return name
}

// A collision is not consent to resume, even when its stored input matches.
export function verifyPipelineChoice(
  existingIntent: boolean, exists: boolean, binding: unknown, sourceId: string, index: string,
): void {
  if (!sourceId || !index) throw new Error('Select a source and index.')
  if (!exists) {
    if (existingIntent) throw new Error('The selected process no longer exists.')
    return
  }
  const input = binding as Record<string, unknown> | undefined
  if (input?.kind !== 'server' || input.dataSourceId !== sourceId || input.index !== index)
    throw new Error('The existing process has an unavailable or different source/index binding.')
  if (!existingIntent)
    throw new Error('This process already exists. Select it as an existing analysis to manage or restart it.')
}

// The JSON editor emits objects in tree mode and strings in text mode.
export function parsePipelineConfiguration(value: unknown): Record<string, unknown> {
  let config: unknown = value
  if (typeof value === 'string') {
    try {
      config = JSON.parse(value)
    } catch {
      throw new Error('Pipeline configuration must be valid JSON. Correct it in Edit Pipeline before starting.')
    }
  }
  if (!config || typeof config !== 'object' || Array.isArray(config))
    throw new Error('Pipeline configuration must be a JSON object.')
  if ('input' in config)
    throw new Error('Pipeline input is reserved for the verified server binding.')
  return config as Record<string, unknown>
}

// Keep the selected process identity separate from its source/index binding.
export function pipelineJsonBody(
  processId: string, language: string, skipPresent: boolean, configJson: unknown,
): string {
  const config = parsePipelineConfiguration(configJson)
  return JSON.stringify({
    name: processId, language, return_statistics: false, skip_present: skipPresent, config,
  })
}
