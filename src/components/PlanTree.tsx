import { ChevronDown, ChevronRight, Search, Waypoints } from 'lucide-react'
import { useLayoutEffect, useMemo, useState, type KeyboardEvent } from 'react'
import type { Analysis, AnalyzedNode } from '../lib/planAnalyzer'
import { diagnose } from '../lib/diagnostics'
import { format } from './format'

type Props = {
  analysis: Analysis
  selected: string
  jumpRequest: { id: string } | null
  onSelect: (id: string) => void
}

export function PlanTree({ analysis, selected, onSelect, jumpRequest }: Props) {
  const [collapsed, setCollapsed] = useState<string[]>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 720px)').matches
      ? analysis.nodes.filter(node => node.id !== analysis.root.id && node.children.length > 0).map(node => node.id)
      : [],
  )
  const [query, setQuery] = useState('')
  useLayoutEffect(() => {
    if (!jumpRequest) return
    setQuery('')
    setCollapsed(current => current.filter(id => !jumpRequest.id.startsWith(id + '.')))
    const frame = requestAnimationFrame(() => document.getElementById('node-' + jumpRequest.id)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [jumpRequest])

  const term = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const ids = new Set<string>()
    function matches(node: AnalyzedNode): boolean {
      const descendants = node.children.map(matches)
      const visible = !term || (node.title + ' ' + (node.target ?? '')).toLowerCase().includes(term) ||
        descendants.some(Boolean)
      if (visible) ids.add(node.id)
      return visible
    }
    matches(analysis.root)
    return ids
  }, [analysis, term])

  const visible = analysis.nodes.filter(node =>
    shown.has(node.id) && (term || !collapsed.some(id => node.id.startsWith(id + '.'))),
  )
  const tabbable = visible.some(node => node.id === selected) ? selected : visible[0]?.id
  function focus(id?: string) {
    if (!id) return
    onSelect(id)
    document.getElementById('node-' + id)?.focus()
  }
  function toggle(id: string) {
    setCollapsed(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }
  function navigate(event: KeyboardEvent, node: AnalyzedNode, open: boolean, hasChildren: boolean) {
    if (event.target !== event.currentTarget) return
    const index = visible.indexOf(node)
    const actions: Record<string, () => void> = {
      ArrowDown: () => focus(visible[index + 1]?.id),
      ArrowUp: () => focus(visible[index - 1]?.id),
      ArrowRight: () => {
        if (hasChildren && !open) toggle(node.id)
        else focus(node.children.find(child => shown.has(child.id))?.id)
      },
      ArrowLeft: () => {
        if (hasChildren && open && !term) toggle(node.id)
        else focus(node.parentId ?? undefined)
      },
      Home: () => focus(visible[0]?.id),
      End: () => focus(visible.at(-1)?.id),
    }
    const action = actions[event.key]
    if (action) {
      event.preventDefault()
      action()
    }
  }
  function render(node: AnalyzedNode, level: number) {
    if (!shown.has(node.id)) return null
    const children = node.children.filter(child => shown.has(child.id))
    const open = Boolean(term) || !collapsed.includes(node.id)
    const finding = diagnose(node)[0]
    const reference = Math.max(analysis.root.total ?? 0, node.total ?? 0)
    const width = (value: number | null) => (reference ? (value ?? 0) / reference * 100 : 0) + '%'
    return (
      <li key={node.id} id={'node-' + node.id} role="treeitem" tabIndex={tabbable === node.id ? 0 : -1}
        aria-expanded={children.length ? open : undefined}
        aria-selected={selected === node.id} aria-labelledby={'label-' + node.id} aria-describedby={'metrics-' + node.id + (finding ? ' flag-' + node.id : '')}
        onFocus={event => { if (event.target === event.currentTarget) onSelect(node.id) }}
        onKeyDown={event => navigate(event, node, open, children.length > 0)}>
        <div className={'node' + (selected === node.id ? ' active' : '')}
          style={{ '--depth': Math.min(level, 5) } as React.CSSProperties}>
          {children.length > 0
            ? <button className="expander" tabIndex={-1} aria-label={open ? 'Recolher nó' : 'Expandir nó'}
                disabled={Boolean(term)} onClick={() => toggle(node.id)}>
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
            : <span className="node-dot" />}
          <div className="node-select" onClick={() => focus(node.id)}>
            <span className="node-label" id={'label-' + node.id}>
              <strong><span>{node.title}</span>{finding && <span className={'node-flag ' + finding.severity} aria-hidden="true">{finding.severity === 'alta' ? '!!' : '!'}</span>}</strong>
              {node.target && <small>{node.target}</small>}
            </span>
            <span id={'metrics-' + node.id} className="sr-only">
              Tempo exclusivo {format(node.exclusive)} ms, total {format(node.total)} ms. Linhas reais {format(node.actual, 0)}, estimadas {format(node.estimated, 0)}.
            </span>
            {finding && <span id={'flag-' + node.id} className="sr-only">
              Atenção {finding.severity === 'alta' ? 'alta' : 'média'}: {finding.title}.
            </span>}
            <span className="node-time">
              <span>{format(node.exclusive)} / {format(node.total)} ms</span>
              <span className="track" aria-hidden="true">
                <span className="total" style={{ width: width(node.total) }} />
                <span className="exclusive" style={{ width: width(node.exclusive) }} />
              </span>
            </span>
            <span className="node-rows">{format(node.actual, 0)} / {format(node.estimated, 0)}</span>
          </div>
        </div>
        {children.length > 0 && open && <ul role="group">{children.map(child => render(child, level + 1))}</ul>}
      </li>
    )
  }

  return (
    <section className="panel tree-panel" aria-labelledby="tree-heading">
      <div className="panel-head">
        <h2 id="tree-heading"><Waypoints size={19} /> Árvore de execução</h2>
        <label className="search"><Search size={15} aria-hidden="true" /><input id="node-search" type="search"
          aria-label="Filtrar nós" placeholder="Filtrar nós" value={query}
          onChange={event => setQuery(event.target.value)} /><kbd>/</kbd></label>
      </div>
      <div className="tree-legend"><span>Operação</span><span>Tempo exclusivo / total</span><span>Linhas reais / estimadas</span></div>
      {visible.length ? <ul role="tree" aria-label="Operações do plano">{render(analysis.root, 0)}</ul>
        : <p className="empty" role="status">Nenhum nó corresponde a “{query}”.</p>}
      <footer className="tree-footer"><span><i /> Exclusivo</span><span><i /> Total</span><span>{visible.length} de {analysis.nodes.length} nós</span></footer>
    </section>
  )
}
