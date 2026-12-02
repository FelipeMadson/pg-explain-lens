import { describe, expect, it } from 'vitest'
import { parsePlan } from './planParser'
import { analyzePlan } from './planAnalyzer'
import { diagnose } from './diagnostics'
import { examples, pairs } from './examples'

describe('entrada de planos', () => {
  const node = { 'Node Type': 'Result' }
  it.each([node, { Plan: node }, [{ Plan: node }]])('aceita o formato %j', input => {
    expect(parsePlan(JSON.stringify(input)).Plan).toEqual(node)
  })
  it('distingue EXPLAIN em texto de JSON quebrado', () => {
    expect(() => parsePlan('Seq Scan on chamados (cost=0.00..12.00)')).toThrow(/FORMAT JSON/)
    expect(() => parsePlan('{')).toThrow(/JSON inválido/)
  })
  it('aponta campos inválidos em filhos e aceita planos sem ANALYZE', () => {
    expect(() => parsePlan('{"Node Type":"Sort","Plans":[{"Actual Loops":-1}]}')).toThrow(/Plan.Plans.0/)
    expect(analyzePlan(parsePlan(JSON.stringify(node))).execution).toBeNull()
  })
})

describe('métricas', () => {
  it('multiplica médias pelas iterações, subtrai filhos e não duplica buffers inclusivos', () => {
    const report = analyzePlan(parsePlan(JSON.stringify([{ 'Execution Time': 40, Plan: {
      'Node Type': 'Nested Loop', 'Actual Total Time': 35, 'Actual Rows': 50, 'Plan Rows': 2, 'Actual Loops': 1,
      'Shared Hit Blocks': 12, 'Shared Read Blocks': 4, 'Temp Written Blocks': 2,
      Plans: [{ 'Node Type': 'Index Scan', 'Actual Total Time': 2, 'Actual Loops': 5, 'Actual Rows': 10,
        'Plan Rows': 1, 'Rows Removed by Filter': 2, 'Shared Read Blocks': 4 }],
    } }])))
    expect(report.root).toMatchObject({ exclusive: 25, share: 0.625, buffers: { hitRate: 0.75 } })
    expect(report.nodes[1]).toMatchObject({ total: 10, actual: 50, estimated: 5,
      cardinality: { factor: 10, direction: 'subestimativa' }, removed: 10 })
    expect(report).toMatchObject({ blocks: 6, removed: 10 })
  })
  it('limita o exclusivo a zero e sinaliza superestimativa com saída zero', () => {
    const report = analyzePlan(parsePlan('{"Node Type":"Result","Actual Total Time":1,"Actual Rows":0,"Plan Rows":10,"Plans":[{"Node Type":"Gather","Actual Total Time":2}]}'))
    expect(report.root.exclusive).toBe(0)
    expect(report.root.cardinality).toEqual({ factor: Infinity, direction: 'superestimativa' })
  })
  it('identifica loops caros a partir de 100 execuções', () => {
    const node = analyzePlan(parsePlan('{"Node Type":"Nested Loop","Actual Total Time":1,"Actual Loops":100}')).root
    expect(diagnose(node).map(item => item.title)).toContain('Junção repetida')
  })
})

describe('cenários medidos', () => {
  it.each([
    [0, 'Varredura com alto descarte'], [1, 'Erro severo de cardinalidade'],
    [2, 'Ordenação em disco'], [3, 'Hash em múltiplos lotes'],
  ] as const)('localiza o gargalo do cenário %i', (index, title) => {
    expect(analyzePlan(examples[index].plan).nodes.flatMap(diagnose).map(item => item.title)).toContain(title)
  })
  it('mantém as características dos cinco planos reais', () => {
    expect(examples[0].plan.Plan['Rows Removed by Filter']).toBeGreaterThan(93000)
    expect(examples[1].plan.Plan).toMatchObject({ 'Plan Rows': 12, 'Actual Rows': 1840 })
    expect(analyzePlan(examples[3].plan).nodes.some(node => node.title === 'Index Scan')).toBe(true)
    expect(examples[4].plan.Plan).toMatchObject({ 'Node Type': 'Index Only Scan', 'Heap Fetches': 0 })
    expect(pairs[1].after.plan.Plan['Node Type']).toBe('Index Scan')
  })
})
