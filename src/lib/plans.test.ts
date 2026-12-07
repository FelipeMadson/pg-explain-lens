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
  it('rejeita excesso de tamanho, profundidade e quantidade antes da validação', () => {
    expect(() => parsePlan(' '.repeat(2 * 1024 * 1024 + 1))).toThrow(/caracteres/)
    let deep = JSON.stringify(node)
    for (let level = 1; level < 64; level++) deep = '{"Node Type":"Result","Plans":[' + deep + ']}'
    expect(() => parsePlan(deep)).not.toThrow()
    expect(() => parsePlan('{"Node Type":"Result","Plans":[' + deep + ']}')).toThrow(/64 níveis/)
    const wide = { ...node, Plans: Array.from({ length: 1999 }, () => node) }
    expect(parsePlan(JSON.stringify(wide)).Plan.Plans).toHaveLength(1999)
    wide.Plans.push(node)
    expect(() => parsePlan(JSON.stringify(wide))).toThrow(/2.000 nós/)
  })
  it.each(['null', '"texto"', '42', '[]', '[null]', '{"Plan":null}'])('rejeita entrada malformada %s', input => {
    expect(() => parsePlan(input)).toThrow(/Plano inválido em Plan/)
  })
  it('rejeita Plans que não seja lista', () => {
    expect(() => parsePlan('{"Node Type":"Result","Plans":{}}')).toThrow(/Plan\.Plans/)
    expect(() => parsePlan('{"Node Type":"Result","Plans":null}')).toThrow(/Plan\.Plans/)
    expect(() => parsePlan('{"Node Type":"Result","Plans":[null]}')).toThrow(/Plan\.Plans\.0/)
  })
  it('rejeita números negativos e não finitos', () => {
    expect(() => parsePlan('{"Node Type":"Result","Actual Total Time":-1}')).toThrow(/Actual Total Time/)
    expect(() => parsePlan('{"Plan":{"Node Type":"Result"},"Execution Time":-0.5}')).toThrow(/Execution Time/)
    expect(() => parsePlan('{"Node Type":"Result","Plan Rows":"10"}')).toThrow(/Plan Rows/)
  })
  it('ignora BOM e espaços no início, e rejeita entrada vazia', () => {
    expect(parsePlan('\uFEFF  {"Node Type":"Result"}\n').Plan['Node Type']).toBe('Result')
    expect(() => parsePlan('\uFEFF')).toThrow(/Cole o JSON/)
    expect(() => parsePlan('   ')).toThrow(/Cole o JSON/)
  })
  it('rejeita JSON inválido sem confundir com EXPLAIN em texto', () => {
    for (const input of ['{"Node Type":', "{'Node Type':'Result'}", '{"Node Type":"Result"} extra', 'undefined']) {
      expect(() => parsePlan(input)).toThrow(/JSON inválido/)
    }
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
    expect(report.root.cardinality).toEqual({ factor: 10, direction: 'superestimativa' })
  })
  it('trata zero linhas reais contra uma estimada como fator unitário', () => {
    const { root } = analyzePlan(parsePlan('{"Node Type":"Result","Actual Rows":0,"Plan Rows":1}'))
    expect(root.cardinality?.factor).toBe(1)
    expect(diagnose(root)).toEqual([])
  })
  it('detecta a entrada interna repetida e relevante, inclusive pela relação explícita', () => {
    const build = (time: number) => analyzePlan(parsePlan(JSON.stringify({
      'Node Type': 'Nested Loop', 'Actual Total Time': 30, 'Actual Loops': 1,
      Plans: [{ 'Node Type': 'Index Scan', 'Parent Relationship': 'Inner',
        'Actual Total Time': time, 'Actual Loops': 100 },
      { 'Node Type': 'Seq Scan', 'Parent Relationship': 'Outer', 'Actual Total Time': 5 }],
    }))).root
    expect(diagnose(build(0.2)).map(item => item.title)).toContain('Junção repetida')
    expect(diagnose(build(0.001)).map(item => item.title)).not.toContain('Junção repetida')
  })
  it.each(['Gather', 'Gather Merge'])('normaliza tempos dos descendentes de %s', type => {
    const plan = parsePlan(JSON.stringify({ 'Execution Time': 11, Plan: {
      'Node Type': type, 'Actual Total Time': 10, 'Workers Planned': 4, 'Workers Launched': 2,
      Plans: [{ 'Node Type': 'Sort', 'Actual Total Time': 8, 'Actual Loops': 3,
        Plans: [{ 'Node Type': 'Seq Scan', 'Parallel Aware': true, 'Actual Total Time': 5, 'Actual Loops': 3 }] }],
    } }))
    const { nodes } = analyzePlan(plan)
    expect(nodes.map(node => node.total)).toEqual([10, 8, 5])
    expect(nodes.map(node => node.exclusive)).toEqual([2, 3, 5])
    expect(nodes.every(node => node.parallel && (node.share ?? Infinity) <= 1)).toBe(true)
  })
  it('identifica loops caros a partir de 100 execuções', () => {
    const node = analyzePlan(parsePlan('{"Node Type":"Nested Loop","Actual Total Time":1,"Actual Loops":100}')).root
    expect(diagnose(node).map(item => item.title)).toContain('Junção repetida')
  })
})

describe('cenários medidos', () => {
  it.each([
    [1, 'Varredura com alto descarte'], [0, 'Erro severo de cardinalidade'],
    [2, 'Ordenação em disco'], [3, 'Hash em múltiplos lotes'],
  ] as const)('localiza o gargalo do cenário %i', (index, title) => {
    expect(analyzePlan(examples[index].plan).nodes.flatMap(diagnose).map(item => item.title)).toContain(title)
  })
  it('mantém as características dos cinco planos reais', () => {
    expect(examples[1].plan.Plan['Rows Removed by Filter']).toBeGreaterThan(93000)
    expect(examples[0].plan.Plan).toMatchObject({ 'Plan Rows': 12, 'Actual Rows': 1840 })
    expect(analyzePlan(examples[3].plan).nodes.some(node => node.title === 'Index Scan')).toBe(true)
    expect(examples[4].plan.Plan).toMatchObject({ 'Node Type': 'Index Only Scan', 'Heap Fetches': 0 })
    expect(pairs[1].after.plan.Plan['Node Type']).toBe('Index Scan')
  })
})
