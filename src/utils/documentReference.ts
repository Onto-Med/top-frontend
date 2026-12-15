import type { Document, DocumentReference } from '@onto-med/top-api'

export function requireDocumentReference(document: Document): DocumentReference {
  const reference = document?.reference
  if (!reference || ![reference.dataSourceId, reference.index, reference.documentId]
    .every((value) => typeof value === 'string' && value.trim().length > 0)) {
    throw new Error('This document has no complete server reference. Exact document navigation is unavailable.')
  }
  return reference
}

// JSON encodes the tuple without ambiguity, even when fields contain delimiters.
export function documentReferenceKey(reference: DocumentReference): string {
  return JSON.stringify([reference.dataSourceId, reference.index, reference.documentId])
}
