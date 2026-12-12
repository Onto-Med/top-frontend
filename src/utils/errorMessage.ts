// Error bodies may be structured JSON, JSON text, or plain server/proxy text.
// Formatting an HTTP failure must never replace it with a JSON parsing failure.
export function errorMessage(error: { message: string; response?: { data: unknown; status: number } }): string {
  const response = error.response
  if (!response) return error.message
  let data: unknown = response.data
  if (typeof data === 'string') {
    const text = data
    if (!text.trim()) return `Status Code: ${response.status}`
    try {
      data = JSON.parse(text)
    } catch {
      return text
    }
  }
  if (typeof data === 'string' && data.trim()) return data
  if (data && typeof data === 'object' && 'message' in data &&
      typeof data.message === 'string' && data.message.trim()) return data.message
  return `Status Code: ${response.status}`
}
