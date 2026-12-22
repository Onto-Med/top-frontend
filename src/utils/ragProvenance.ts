import { RAGScope, RetrievalOutcomeEnum, type DocumentReference, type RAGAnswer, type RAGCitation } from '@onto-med/top-api'
import { documentReferenceKey, requireDocumentReference } from './documentReference'

// Response-local passage IDs are keys, never document titles.
export function citationDocumentLabel(citation: RAGCitation, fallback: string): string {
  if (citation.documentName?.trim()) return citation.documentName
  if (citation.reference?.documentId.trim()) return citation.reference.documentId
  return fallback
}

// Display-side compatibility check, not a substitute for server scope enforcement.
export function isDocumentRagAnswer(value: unknown, references: DocumentReference[]): value is RAGAnswer {
  if (!value || typeof value !== 'object') return false
  const answer = value as Record<string, unknown>
  if (typeof answer.answer !== 'string' || answer.scope !== RAGScope.Documents ||
      (answer.retrievalOutcome !== RetrievalOutcomeEnum.SourcesFound &&
        answer.retrievalOutcome !== RetrievalOutcomeEnum.NoSources) || !Array.isArray(answer.citations)) return false
  if (answer.retrievalOutcome === RetrievalOutcomeEnum.NoSources && answer.citations.length) return false
  if (answer.retrievalOutcome === RetrievalOutcomeEnum.SourcesFound && !answer.citations.length) return false
  const allowed = new Set(references.map(documentReferenceKey))
  const ids = new Set<string>()
  return answer.citations.every((citation: unknown) => {
    if (!citation || typeof citation !== 'object') return false
    const row = citation as Record<string, unknown>
    if (typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id) ||
        row.uploadReference !== undefined ||
        (row.marker !== undefined && (typeof row.marker !== 'string' || !row.marker.trim())) ||
        (row.documentName !== undefined && typeof row.documentName !== 'string') ||
        (row.snippet !== undefined && typeof row.snippet !== 'string')) return false
    ids.add(row.id)
    try {
      const reference = requireDocumentReference({ reference: row.reference as DocumentReference })
      return allowed.has(documentReferenceKey(reference))
    } catch {
      return false
    }
  })
}
