import { useMemo } from 'react'
import { ArrowDownRight, ArrowUpRight, Braces, GitCompareArrows } from 'lucide-react'
import { analyzePlan, type Analysis } from '../lib/planAnalyzer'
import { examples, pairs, type Example } from '../lib/examples'
import { format } from './format'

type Props = {
  before: Example
  after: Example
  pair: number | null
  onPair: (index: number) => void
  onExample: (side: 'before' | 'after', example: Example) => void
  onCustom: (side: 'before' | 'after') => void
}

const metrics = [
  { key: 'execution', label: 'Tempo de execução', unit: 'ms', digits: 3 },
  { key: 'blocks', label: 'Blocos lidos + temporários escritos', unit: 'blocos', digits: 0 },
  { key: 'removed', label: 'Linhas descartadas por filtro', unit: 'linhas', digits: 0 },
] satisfies { key: 'execution' | 'blocks' | 'removed'; label: string; unit: string; digits: number }[]

function mostExpensive(report: Analysis) {
  return report.nodes.reduce<Analysis['nodes'][number] | null>((best, node) =>
    node.exclusive !== null && (best === null || node.exclusive > (best.exclusive ?? 0)) ? node : best, null)
}

export function Comparison({ before, after, pair, onPair, onExample, onCustom }: Props) {
  const a = useMemo(() => analyzePlan(before.plan), [before.plan])
  const b = useMemo(() => analyzePlan(after.plan), [after.plan])
  const showOperation = a.removed === 0 && b.removed === 0
  const expensiveA = showOperation ? mostExpensive(a) : null
  const expensiveB = showOperation ? mostExpensive(b) : null
  const context = pair === null ? null : pairs[pair]
  return (
    <div className="comparison">
      <div className="pair-actions" aria-label="Comparações prontas">
        {pairs.map((item, index) => (
          <button key={item.title} aria-pressed={index === pair} onClick={() => onPair(index)}>
            <GitCompareArrows size={16} />{item.title}
          </button>
        ))}
      </div>
      <div className="metric-grid">
        {metrics.map(({ key, label, unit, digits }) => {
          const operation = key === 'removed' && showOperation
          const initial = operation ? expensiveA?.exclusive ?? null : a[key]
          const final = operation ? expensiveB?.exclusive ?? null : b[key]
          const delta = initial === null || final === null ? null : final - initial
          const baseline = initial
          if (operation) {
            label = 'Operação mais cara'
            unit = 'ms'
            digits = 3
          }
          const gain = delta === null || !baseline ? null : -delta / baseline * 100
          return (
            <section className="metric" key={key}>
              <h2>{label}</h2>
              <strong>{format(initial, digits)} <span>→</span> {format(final, digits)} <small>{unit}</small></strong>
              {operation && expensiveA && expensiveB && <p>{expensiveA.title} → {expensiveB.title}</p>}
              <p className={delta === null || delta === 0 ? '' : delta < 0 ? 'good' : 'bad'}>
                {delta !== null && delta < 0 && <ArrowDownRight size={16} />}
                {delta !== null && delta > 0 && <ArrowUpRight size={16} />}
                {delta === null ? 'Métrica indisponível' : (delta > 0 ? '+' : '') + format(delta, digits) + ' ' + unit}
                {gain !== null && gain !== 0 && ' · ' + format(Math.abs(gain), 1) + '% de ' + (gain > 0 ? 'redução' : 'aumento')}
              </p>
            </section>
          )
        })}
      </div>
      <div className="comparison-columns">
        {([{ side: 'before', label: 'A · Antes', item: before, report: a },
          { side: 'after', label: 'B · Depois', item: after, report: b }] as const).map(({ side, label, item, report }) => (
          <section className="panel" key={side}>
            <div className="panel-head"><h2>{label}</h2><button onClick={() => onCustom(side)}><Braces size={16} /> Colar JSON</button></div>
            <div className="compare-content">
              <label className="plan-choice">Plano de {side === 'before' ? 'origem' : 'destino'}
                <select value={examples.indexOf(item)} onChange={event => {
                  const chosen = examples[Number(event.target.value)]
                  if (chosen) onExample(side, chosen)
                }}>
                  {examples.indexOf(item) === -1 && <option value="-1" disabled>{item.title}</option>}
                  {examples.map((entry, index) => <option key={entry.title} value={index}>{entry.title}</option>)}
                </select>
              </label>
              <h3>Principais operações</h3>
              <ol className="compare-nodes">
                {[...report.nodes].sort((x, y) => (y.exclusive ?? -1) - (x.exclusive ?? -1)).slice(0, 5).map(node =>
                  <li key={node.id}><span><b>{node.title}</b>{node.target && <code>{node.target}</code>}</span>
                    <code>{format(node.exclusive, 3)} ms</code></li>,
                )}
              </ol>
            </div>
          </section>
        ))}
      </div>
      {context && <details className="panel sql-context"><summary>Consulta e índice usados neste cenário</summary>
        <div><pre>{context.sql}</pre><pre>{context.index}</pre></div></details>}
    </div>
  )
}
