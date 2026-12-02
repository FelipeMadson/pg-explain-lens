import { z } from 'zod'

const MAX_INPUT_LENGTH = 2 * 1024 * 1024
const MAX_DEPTH = 64
const MAX_NODES = 2000

const number = z.number().nonnegative().optional()

const nodeFields = z.object({
  'Node Type': z.string().trim().min(1),
  'Relation Name': z.string().optional(),
  'Index Name': z.string().optional(),
  'Parent Relationship': z.string().optional(),
  'Workers Planned': z.number().int().nonnegative().optional(),
  'Workers Launched': z.number().int().nonnegative().optional(),
  'Parallel Aware': z.boolean().optional(),
  'Startup Cost': number,
  'Total Cost': number,
  'Plan Rows': number,
  'Actual Rows': number,
  'Actual Startup Time': number,
  'Actual Total Time': number,
  'Actual Loops': number,
  'Shared Hit Blocks': number,
  'Shared Read Blocks': number,
  'Temp Read Blocks': number,
  'Temp Written Blocks': number,
  'Rows Removed by Filter': number,
  'Hash Batches': number,
  'Heap Fetches': number,
  'Sort Method': z.string().optional(),
  'Sort Space Type': z.string().optional(),
}).passthrough()

export type PlanNode = z.infer<typeof nodeFields> & { Plans?: PlanNode[] }
const nodeSchema: z.ZodType<PlanNode> = z.lazy(() =>
  nodeFields.extend({ Plans: z.array(nodeSchema).optional() }),
)
const envelope = z.object({
  Plan: nodeSchema,
  'Planning Time': number,
  'Execution Time': number,
})
export type QueryPlan = z.infer<typeof envelope>

function checkTreeLimits(root: unknown) {
  const pending = [{ node: root, depth: 1 }]
  let count = 1

  while (pending.length > 0) {
    const { node, depth } = pending.pop()!
    if (depth > MAX_DEPTH) throw new Error('O plano excede o limite de 64 níveis.')
    if (typeof node !== 'object' || node === null || !('Plans' in node) || !Array.isArray(node.Plans)) continue
    count += node.Plans.length
    if (count > MAX_NODES) throw new Error('O plano excede o limite de 2.000 nós.')
    for (const child of node.Plans) pending.push({ node: child, depth: depth + 1 })
  }
}

export function parsePlan(input: string): QueryPlan {
  if (input.length > MAX_INPUT_LENGTH) throw new Error('O JSON excede o limite de 2.097.152 caracteres.')
  const source = input.trim().replace(/^\uFEFF/, '').trim()
  if (!source) throw new Error('Cole o JSON do plano para começar.')

  let raw: unknown
  try {
    raw = JSON.parse(source)
  } catch {
    if (/\(cost\s*=|QUERY PLAN|^\s*(?:EXPLAIN\b|->)/im.test(source)) {
      throw new Error('Este plano está em texto. Rode EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) e copie o resultado completo.')
    }
    throw new Error('JSON inválido. Copie o resultado completo gerado pelo PostgreSQL.')
  }

  const root: unknown = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
  const wrapped = typeof root === 'object' && root !== null && 'Plan' in root
    ? root
    : { Plan: root }
  checkTreeLimits(wrapped.Plan)
  const result = envelope.safeParse(wrapped)
  if (!result.success) {
    const field = result.error.issues[0]?.path.join('.') || 'Plan'
    throw new Error('Plano inválido em ' + field + '. Verifique os campos e os nós filhos.')
  }
  return result.data
}
