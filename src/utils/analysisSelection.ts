import type { ConceptGraphPipelineInput, DocumentReference } from '@onto-med/top-api'

export interface VerifiedAnalysis {
  processId: string
  binding: ConceptGraphPipelineInput
}

export function isServerBinding(value: unknown): value is ConceptGraphPipelineInput {
  if (!value || typeof value !== 'object') return false
  const binding = value as Record<string, unknown>
  return binding.kind === 'server' && [binding.dataSourceId, binding.index].every(
    (field) => typeof field === 'string' && field.trim().length > 0,
  )
}

export function isCompatibleAnalysis(
  analysis: VerifiedAnalysis | undefined, sourceId?: string, selectedIndex?: string,
): boolean {
  return !!analysis?.processId && isServerBinding(analysis.binding) &&
    !!sourceId && !!selectedIndex && analysis.binding.dataSourceId === sourceId &&
    analysis.binding.index === selectedIndex
}

export function soleAnalysis(analyses: VerifiedAnalysis[]): string | undefined {
  return analyses.length === 1 ? analyses[0]?.processId : undefined
}

// A concrete document index need not equal the persisted browsing alias. The caller
// must supply the original complete server reference, never a display ID.
export function canHighlightDocument(
  analysis: VerifiedAnalysis | undefined, sourceId: string | undefined,
  selectedIndex: string | undefined, reference: DocumentReference,
): boolean {
  return isCompatibleAnalysis(analysis, sourceId, selectedIndex) &&
    reference.dataSourceId === sourceId &&
    [reference.index, reference.documentId].every((field) =>
      typeof field === 'string' && field.trim().length > 0)
}
