import { DataType, type Expression, type NumberValue } from '@onto-med/top-api'

export interface ArgumentRule {
  kind: 'entity' | 'number' | 'expression'
  label?: string
  integer?: boolean
  minimum?: number
  boundedBy?: number
}

interface FunctionRules {
  required: number
  arguments: ArgumentRule[]
}

const conceptRules: Record<string, FunctionRules> = {
  SubTree: {
    required: 1,
    arguments: [
      { kind: 'entity', label: 'SubTree root' },
      { kind: 'number', label: 'maxDepth', integer: true },
      { kind: 'number', label: 'startDepth', integer: true, minimum: 0, boundedBy: 1 },
    ],
  },
  Dist: {
    required: 2,
    arguments: [{ kind: 'expression' }, { kind: 'number', label: 'distance' }],
  },
}

export function getConceptArgumentRules(functionId?: string): FunctionRules | undefined {
  return functionId && Object.hasOwn(conceptRules, functionId)
    ? conceptRules[functionId]
    : undefined
}

export function ruleArgumentCount(rules: FunctionRules, args: Expression[] = []): number {
  return Math.max(rules.required, args.length)
}

export function canAddArgument(rules: FunctionRules, count: number): boolean {
  return count < rules.arguments.length
}

export function argumentArityError(rules: FunctionRules, count: number): 'arity' | undefined {
  return count > rules.arguments.length ? 'arity' : undefined
}

export function canRemoveArgument(
  rules: FunctionRules,
  position: number,
  args: Expression[] = [],
): boolean {
  return position >= rules.required && position === args.length - 1
}

// Clearing a required or non-trailing position must never shift later arguments.
export function removeArgument(rules: FunctionRules, args: Expression[], position: number): void {
  if (canRemoveArgument(rules, position, args)) args.splice(position, 1)
  else args[position] = {}
}

export function isDirectConceptReference(argument?: Expression): boolean {
  return (
    !!argument?.entityId &&
    !argument.functionId &&
    !argument.constantId &&
    !argument.values?.length &&
    !argument.arguments?.length
  )
}

export function numericLiteralNumber(argument?: Expression): number | undefined {
  if (
    !argument ||
    argument.entityId ||
    argument.functionId ||
    argument.constantId ||
    argument.arguments?.length ||
    argument.values?.length !== 1
  )
    return undefined
  const value = argument.values[0] as NumberValue
  return value.dataType === DataType.Number && typeof value.value === 'number'
    ? value.value
    : undefined
}

export function argumentError(
  rule: ArgumentRule | undefined,
  argument: Expression | undefined,
  args: Expression[] = [],
): 'root' | 'integer' | 'startDepth' | 'number' | undefined {
  if (!rule || rule.kind === 'expression') return undefined
  if (rule.kind === 'entity') return isDirectConceptReference(argument) ? undefined : 'root'
  const value = numericLiteralNumber(argument)
  if (value === undefined || !Number.isFinite(value)) return rule.integer ? 'integer' : 'number'
  if (rule.integer && (!Number.isInteger(value) || value < -2147483648 || value > 2147483647))
    return 'integer'
  const bound =
    rule.boundedBy === undefined ? undefined : numericLiteralNumber(args[rule.boundedBy])
  if (
    (rule.minimum !== undefined && value < rule.minimum) ||
    (bound !== undefined && bound >= 0 && value > bound)
  )
    return 'startDepth'
  return undefined
}
