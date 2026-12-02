import type { PlanNode, QueryPlan } from './planParser'

export function nodeTotal(node: PlanNode): number | null {
  const time = node['Actual Total Time']
  return time === undefined ? null : time * (node['Actual Loops'] ?? 1)
}

export type AnalyzedNode = {
  id: string
  parentId: string | null
  children: AnalyzedNode[]
  raw: PlanNode
  title: string
  target?: string
  total: number | null
  exclusive: number | null
  share: number | null
  estimated: number | null
  actual: number | null
  cardinality: { factor: number; direction: 'subestimativa' | 'superestimativa' } | null
  removed: number | null
  buffers: { hits?: number; reads?: number; tempReads?: number; tempWrites?: number; hitRate: number | null }
}

export function analyzePlan(plan: QueryPlan) {
  const execution = plan['Execution Time'] ?? nodeTotal(plan.Plan)
  function visit(raw: PlanNode, id: string, parentId: string | null): AnalyzedNode {
    const children = (raw.Plans ?? []).map((child, index) => visit(child, id + '.' + (index + 1), id))
    const total = nodeTotal(raw)
    const exclusive = total === null || children.some(child => child.total === null)
      ? null
      : Math.max(0, total - children.reduce((sum, child) => sum + (child.total ?? 0), 0))
    const loops = raw['Actual Loops'] ?? 1
    const estimate = raw['Plan Rows']
    const observed = raw['Actual Rows']
    const estimated = estimate === undefined ? null : estimate * loops
    const actual = observed === undefined ? null : observed * loops
    const cardinality = actual !== null && estimated !== null && actual !== estimated
      ? {
          factor: Math.max(actual, estimated) / Math.min(actual, estimated),
          direction: actual > estimated ? 'subestimativa' as const : 'superestimativa' as const,
        }
      : null
    const hits = raw['Shared Hit Blocks']
    const reads = raw['Shared Read Blocks']
    const accessed = (hits ?? 0) + (reads ?? 0)
    const removed = raw['Rows Removed by Filter']
    return {
      id, parentId, children, raw, title: raw['Node Type'],
      target: [raw['Relation Name'], raw['Index Name']].filter(Boolean).join(' · ') || undefined,
      total, exclusive, share: exclusive === null || !execution ? null : exclusive / execution,
      estimated, actual, cardinality,
      removed: observed === undefined ? null : (removed ?? 0) * loops,
      buffers: {
        hits, reads, tempReads: raw['Temp Read Blocks'], tempWrites: raw['Temp Written Blocks'],
        hitRate: accessed ? (hits ?? 0) / accessed : null,
      },
    }
  }
  const root = visit(plan.Plan, '1', null)
  const nodes: AnalyzedNode[] = []
  function collect(node: AnalyzedNode) {
    nodes.push(node)
    node.children.forEach(collect)
  }
  collect(root)
  const { reads, tempWrites } = root.buffers
  return {
    root, nodes, execution,
    blocks: reads === undefined && tempWrites === undefined ? null : (reads ?? 0) + (tempWrites ?? 0),
    removed: nodes.some(node => node.removed === null)
      ? null
      : nodes.reduce((sum, node) => sum + (node.removed ?? 0), 0),
  }
}

export type Analysis = ReturnType<typeof analyzePlan>
