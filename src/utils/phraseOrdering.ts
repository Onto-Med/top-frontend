import type { ConceptGraphNodes } from '@onto-med/top-api'

export function comparePhrasesByDocumentCount(
  a: Pick<ConceptGraphNodes, 'documents'>,
  b: Pick<ConceptGraphNodes, 'documents'>,
): number {
  if (a.documents === undefined) return b.documents === undefined ? 0 : 1
  if (b.documents === undefined) return -1
  return b.documents.length - a.documents.length
}
