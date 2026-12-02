import type { AnalyzedNode } from './planAnalyzer'

export type Finding = {
  title: string
  reason: string
  investigate: string
  severity: 'alta' | 'media'
}

export function diagnose(node: AnalyzedNode): Finding[] {
  const { raw, actual, removed, cardinality, share } = node
  const findings: Finding[] = []
  const scanned = (actual ?? 0) + (removed ?? 0)
  if (node.title === 'Seq Scan' && scanned && (removed ?? 0) / scanned > 0.5 && (share ?? 0) >= 0.1) {
    findings.push({
      title: 'Varredura com alto descarte', severity: 'alta',
      reason: 'A varredura consome uma parte relevante da execução e descarta mais da metade das linhas que examina.',
      investigate: 'Confira a seletividade dos filtros e se um índice compatível com os predicados reduziria as leituras.',
    })
  }
  if (cardinality && cardinality.factor >= 10) {
    findings.push({
      title: 'Erro severo de cardinalidade', severity: 'alta',
      reason: 'A ' + cardinality.direction + ' pode levar o otimizador a escolher uma estratégia inadequada para o volume real.',
      investigate: 'Verifique quando foi feito o último ANALYZE e se há correlação entre as colunas filtradas.',
    })
  }
  if (node.title.includes('Sort') && (raw['Sort Space Type'] === 'Disk' || raw['Sort Method']?.includes('external merge'))) {
    findings.push({
      title: 'Ordenação em disco', severity: 'alta',
      reason: 'A ordenação usou arquivos temporários e adicionou operações de disco.',
      investigate: 'Confira os blocos temporários. Avalie um índice que preserve a ordem ou teste work_mem na sessão.',
    })
  }
  if ((raw['Hash Batches'] ?? 0) > 1) {
    findings.push({
      title: 'Hash em múltiplos lotes', severity: 'media',
      reason: 'A tabela hash precisou de vários lotes, o que pode aumentar o I/O temporário.',
      investigate: 'Compare o tamanho real da entrada com a estimativa e avalie work_mem e hash_mem_multiplier.',
    })
  }
  const inner = node.children.find(child => child.raw['Parent Relationship'] === 'Inner') ?? node.children[1]
  const innerWeight = node.total && inner?.total ? inner.total / node.total : 0
  const repeatedInner = (inner?.raw['Actual Loops'] ?? 0) >= 100 && innerWeight >= 0.1
  const repeatedJoin = (raw['Actual Loops'] ?? 0) >= 100 && (share ?? 0) >= 0.1
  if (node.title === 'Nested Loop' && (repeatedJoin || repeatedInner)) {
    findings.push({
      title: 'Junção repetida', severity: 'alta',
      reason: repeatedInner
        ? 'A entrada interna foi executada pelo menos 100 vezes e concentra uma parcela relevante do tempo da junção.'
        : 'O nó de junção foi executado pelo menos 100 vezes e respondeu por uma parcela relevante do tempo exclusivo.',
      investigate: 'Verifique o volume da entrada externa e o custo de cada busca na entrada interna.',
    })
  }
  return findings
}
