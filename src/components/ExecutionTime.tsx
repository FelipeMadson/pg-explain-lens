import { Timer } from 'lucide-react'
import type { Analysis } from '../lib/planAnalyzer'
import { format } from './format'

export function ExecutionTime({ report, jump }: { report: Analysis; jump: (id: string) => void }) {
  const { execution, root, nodes } = report
  if (execution === null || execution <= 0 || root.total === null) return null

  const main = [...nodes].filter(node => node.exclusive !== null)
    .sort((a, b) => (b.exclusive ?? 0) - (a.exclusive ?? 0)).slice(0, 3)
  const share = Math.min(root.total / execution, 1) * 100

  return (
    <section className="panel execution-time" aria-labelledby="execution-heading">
      <div className="panel-head"><h2 id="execution-heading"><Timer size={19} /> Distribuição do tempo</h2><code>{format(execution, 3)} ms</code></div>
      <div className="time-content">
        <p>Nó raiz e descendentes <strong>{format(root.total, 3)} ms</strong></p>
        <div className="time-scale" aria-hidden="true"><span style={{ width: share + '%' }} /></div>
        <div className="time-ticks" aria-hidden="true"><span>0 ms</span><span>{format(execution / 2, 3)} ms</span><span>{format(execution, 3)} ms</span></div>
        {nodes.length > 1 && main.length > 0 && <>
          <h3>Operações com maior tempo exclusivo</h3>
        <ul>{main.map(node => <li key={node.id}>
          <button onClick={() => jump(node.id)}><span>{node.title}</span>
            <code>{format(node.exclusive, 3)} ms</code></button>
        </li>)}</ul>
        </>}
      </div>
    </section>
  )
}
