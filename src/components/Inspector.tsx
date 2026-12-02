import { ArrowDownRight, CornerLeftUp, ScanLine, TriangleAlert } from 'lucide-react'
import type { AnalyzedNode } from '../lib/planAnalyzer'
import { diagnose } from '../lib/diagnostics'
import { format } from './format'

const conditions = {
  Filter: 'Filtro',
  'Index Cond': 'Condição do índice',
  'Hash Cond': 'Condição hash',
  'Join Filter': 'Filtro da junção',
  'Merge Cond': 'Condição merge',
  'Recheck Cond': 'Condição de rechecagem',
  'Sort Key': 'Chave de ordenação',
  'Sort Method': 'Método de ordenação',
}

export function Inspector({ node, jump }: { node: AnalyzedNode; jump: (id: string) => void }) {
  const findings = diagnose(node)
  const { raw, buffers, cardinality } = node
  return (
    <aside className="panel inspector" aria-labelledby="inspector-heading">
      <div className="panel-head"><h2 id="inspector-heading"><ScanLine size={19} /> Inspetor</h2></div>
      <div className="inspector-content">
        <div className="operation">
          <span className="node-index">Nó {node.id}</span>
          <h3>{node.title}</h3>
          {node.target && <code>{node.target}</code>}
        </div>
        {node.parallel && <p className="quiet">Plano paralelo. Os tempos nos ramos paralelos são estimados a partir do trabalho acumulado e do número de participantes.</p>}
        {findings.map(finding => (
          <div className={'finding ' + finding.severity} key={finding.title}>
            <strong><TriangleAlert size={16} /> {finding.title}</strong>
            <p>{finding.reason}</p>
            <p><b>O que investigar</b> {finding.investigate}</p>
          </div>
        ))}
        {findings.length === 0 && <p className="quiet">Nenhum alerta nas regras avaliadas para este nó.</p>}
        <dl className="facts facts-primary">
          <div><dt>Tempo exclusivo</dt><dd>{format(node.exclusive)} ms</dd></div>
          <div><dt>Tempo total do nó</dt><dd>{format(node.total)} ms</dd></div>
          <div><dt>Da execução</dt><dd>{format(node.share === null ? null : node.share * 100, 1)}%</dd></div>
        </dl>
        <details className="inspector-details">
          <summary>Detalhes de execução</summary>
          <dl className="facts">
          <div><dt>Iterações</dt><dd>{format(raw['Actual Loops'], 0)}</dd></div>
          <div><dt>Custo inicial → total</dt><dd>{format(raw['Startup Cost'])} → {format(raw['Total Cost'])}</dd></div>
          <div><dt>Descartadas por filtro</dt><dd>{format(node.removed, 0)}</dd></div>
          {cardinality && <div><dt>Cardinalidade</dt><dd>{format(cardinality.factor, 1)}× {cardinality.direction}</dd></div>}
          {raw['Hash Batches'] !== undefined && <div><dt>Lotes hash</dt><dd>{format(raw['Hash Batches'], 0)}</dd></div>}
          {raw['Heap Fetches'] !== undefined && <div><dt>Acessos à tabela</dt><dd>{format(raw['Heap Fetches'], 0)}</dd></div>}
          </dl>
          <h4>Buffers</h4>
          <dl className="facts">
          <div><dt>Cache / leituras compartilhadas</dt><dd>{format(buffers.hits, 0)} / {format(buffers.reads, 0)}</dd></div>
          <div><dt>Temporários lidos / escritos</dt><dd>{format(buffers.tempReads, 0)} / {format(buffers.tempWrites, 0)}</dd></div>
          <div><dt>Taxa de acerto compartilhado</dt><dd>{buffers.hitRate === null ? '—' : format(buffers.hitRate * 100, 1) + '%'}</dd></div>
          </dl>
          {Object.entries(conditions).map(([field, label]) => {
          const value = raw[field]
          if (typeof value !== 'string' && !Array.isArray(value)) return null
          return <div className="condition" key={field}><h4>{label}</h4><code>{Array.isArray(value) ? value.filter(item => typeof item === 'string').join(', ') : value}</code></div>
          })}
        </details>
        {(node.parentId || node.children.length > 0) && (
          <div className="node-links">
            {node.parentId && <button onClick={() => jump(node.parentId!)}><CornerLeftUp size={15} /> Nó pai</button>}
            {node.children.map(child => <button key={child.id} onClick={() => jump(child.id)}>
              <ArrowDownRight size={15} /> {child.title} · {child.id}
            </button>)}
          </div>
        )}
      </div>
    </aside>
  )
}
