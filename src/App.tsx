import { Activity, Braces, CircleHelp, Database, GitCompareArrows, Layers3, Waypoints, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { PlanTree } from './components/PlanTree'
import { ExecutionTime } from './components/ExecutionTime'
import { Inspector } from './components/Inspector'
import { Comparison } from './components/Comparison'
import { format } from './components/format'
import { analyzePlan } from './lib/planAnalyzer'
import { diagnose } from './lib/diagnostics'
import { examples, pairs, type Example } from './lib/examples'
import { parsePlan } from './lib/planParser'

type Side = 'explore' | 'before' | 'after'

const SHORTCUTS_KEY = 'pg-explain-lens:atalhos'

function readShortcutsPreference() {
  try {
    return window.localStorage.getItem(SHORTCUTS_KEY) !== 'off'
  } catch {
    return true
  }
}

const shortcuts = [
  ['↑ / ↓', 'Percorrer nós visíveis'], ['← / →', 'Recolher, expandir ou visitar ramos'],
  ['/', 'Filtrar operações'], ['f', 'Ir ao gargalo de maior tempo exclusivo'],
  ['c', 'Alternar comparação'], ['?', 'Abrir ou fechar atalhos'], ['Esc', 'Fechar janela'],
]

export function App() {
  const [current, setCurrent] = useState(examples[0])
  const [planVersion, setPlanVersion] = useState(0)
  const [selected, setSelected] = useState('1')
  const [jumpRequest, setJumpRequest] = useState<{ id: string } | null>(null)
  const [mode, setMode] = useState<'explore' | 'compare'>('explore')
  const [before, setBefore] = useState(pairs[0].before)
  const [after, setAfter] = useState(pairs[0].after)
  const [pair, setPair] = useState<number | null>(0)
  const [side, setSide] = useState<Side>('explore')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [shortcutsEnabled, setShortcutsEnabled] = useState(readShortcutsPreference)
  const importDialog = useRef<HTMLDialogElement>(null)
  const helpDialog = useRef<HTMLDialogElement>(null)
  const analysis = useMemo(() => analyzePlan(current.plan), [current])
  const findings = useMemo(() => analysis.nodes.flatMap(diagnose), [analysis])
  const node = analysis.nodes.find(entry => entry.id === selected) ?? analysis.root

  function announce(entry: Example, label = 'Plano') {
    const count = analyzePlan(entry.plan).nodes.length
    setAnnouncement(label + ' carregado, ' + count + (count === 1 ? ' nó' : ' nós'))
  }
  function load(example: Example) {
    announce(example)
    setCurrent(example)
    setPlanVersion(version => version + 1)
    setSelected('1')
    setJumpRequest(null)
  }
  function jump(id: string) {
    setSelected(id)
    setJumpRequest({ id })
  }
  function choosePair(index: number) {
    setPair(index)
    setBefore(pairs[index].before)
    setAfter(pairs[index].after)
  }
  function replace(target: 'before' | 'after', entry: Example) {
    setPair(null)
    announce(entry, target === 'before' ? 'Plano A' : 'Plano B')
    if (target === 'before') setBefore(entry)
    else setAfter(entry)
  }
  function openImport(target: Side) {
    setSide(target)
    setInput('')
    setError('')
    importDialog.current?.showModal()
    document.getElementById('json')?.focus()
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      const plan = parsePlan(input)
      const entry = { plan, title: 'Plano personalizado', operation: plan.Plan['Node Type'] }
      if (side === 'explore') load(entry)
      else replace(side, entry)
      importDialog.current?.close()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível ler o plano.')
    }
  }

  function changeShortcuts(enabled: boolean) {
    setShortcutsEnabled(enabled)
    try {
      window.localStorage.setItem(SHORTCUTS_KEY, enabled ? 'on' : 'off')
    } catch {
      // Sem armazenamento disponível, a preferência vale apenas nesta sessão.
    }
  }

  useEffect(() => {
    if (!shortcutsEnabled) return
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      const help = helpDialog.current
      if (help?.open && event.key === '?') {
        event.preventDefault()
        help.close()
        return
      }
      if (help?.open || importDialog.current?.open ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))) return
      if (event.key === '?') {
        event.preventDefault()
        help?.showModal()
      } else if (event.key.toLowerCase() === 'c') {
        event.preventDefault()
        setMode(previous => previous === 'explore' ? 'compare' : 'explore')
      } else if (mode === 'explore' && event.key === '/') {
        event.preventDefault()
        document.getElementById('node-search')?.focus()
      } else if (mode === 'explore' && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        const bottleneck = analysis.nodes.filter(item => diagnose(item).length > 0)
          .sort((a, b) => (b.exclusive ?? -1) - (a.exclusive ?? -1))[0]
        if (bottleneck) jump(bottleneck.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, analysis, shortcutsEnabled])

  return (
    <>
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <div role="status" className="sr-only">{announcement}</div>
      <header className="topbar">
        <div className="top-inner">
          <div className="brand"><span><Database size={20} /></span> PG Explain Lens</div>
          <div className="header-actions">
            <button className="icon-button" title="Atalhos do teclado" aria-label="Atalhos do teclado" onClick={() => helpDialog.current?.showModal()}>
              <CircleHelp size={19} />
            </button>
            {mode === 'explore' && <button className="primary" onClick={() => openImport('explore')}>
              <Braces size={17} /> Colar JSON
            </button>}
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <section className="intro">
          <div className="intro-copy">
            <p className="syntax"><span /> PostgreSQL <strong>EXPLAIN</strong></p>
            <h1>{mode === 'explore' ? 'Onde a consulta gasta tempo.' : 'O que mudou no plano.'}</h1>
            <p>{mode === 'explore' ? 'Explore operações, compare estimativas e encontre gargalos no plano de execução.' :
              'Compare duas execuções e veja o impacto em tempo, buffers e linhas descartadas.'}</p>
          </div>
          <div className="mode-switch" role="group" aria-label="Modo de análise">
            <button aria-pressed={mode === 'explore'} onClick={() => setMode('explore')}><Waypoints size={17} /> Explorar</button>
            <button aria-pressed={mode === 'compare'} onClick={() => setMode('compare')}><GitCompareArrows size={17} /> Comparar</button>
          </div>
        </section>
        {mode === 'explore' ? (
          <>
            <details className="scenarios">
              <summary>Trocar plano de exemplo <span>{current.title}</span></summary>
              <div className="scenario-grid">
                {examples.map(example => <button key={example.title} aria-pressed={example === current} onClick={() => load(example)}>
                  <strong>{example.title}</strong><code>{example.operation}</code>
                </button>)}
              </div>
            </details>
            <section className="report" aria-label="Resumo do plano">
              <div className="report-name"><Database size={18} /><strong>{current.title}</strong></div>
              <dl>
                <div><Activity size={16} /><dt>Execução</dt><dd>{format(analysis.execution, 3)} ms</dd></div>
                <div><Layers3 size={16} /><dt>Operações</dt><dd>{analysis.nodes.length}</dd></div>
                <div className={findings.length ? 'bad' : 'good'}><dt>Alertas</dt><dd>{findings.length}</dd></div>
              </dl>
            </section>
            <div className="workspace">
              <div className="tree-column">
                <PlanTree key={planVersion} analysis={analysis} selected={selected}
                  onSelect={setSelected} jumpRequest={jumpRequest} />
                <ExecutionTime report={analysis} jump={jump} />
              </div>
              <Inspector key={node.id} node={node} jump={jump} />
            </div>
            <p className="footnote">Tempos exclusivos são aproximados, especialmente em planos paralelos. O JSON é processado no navegador.</p>
          </>
        ) : (
          <Comparison before={before} after={after} pair={pair} onPair={choosePair}
            onExample={replace} onCustom={openImport} />
        )}
      </main>
      <dialog ref={importDialog} aria-labelledby="import-title">
        <form onSubmit={submit}>
          <div className="panel-head"><h2 id="import-title">Colar plano {side === 'before' ? 'A' : side === 'after' ? 'B' : 'de execução'}</h2>
            <button type="button" className="icon-button" aria-label="Fechar importação" onClick={() => importDialog.current?.close()}><X size={19} /></button>
          </div>
          <div className="dialog-content">
            <label htmlFor="json">JSON de <code>EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)</code></label>
            <textarea id="json" rows={10} value={input} aria-invalid={Boolean(error)} aria-describedby={error ? 'import-error' : undefined}
              onChange={event => { setInput(event.target.value); setError('') }} spellCheck={false} />
            {error && <p id="import-error" className="bad" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" onClick={() => { setInput(JSON.stringify(examples[0].plan, null, 2)); setError('') }}>Preencher com exemplo</button>
              <button type="submit" className="primary">Analisar plano</button>
            </div>
          </div>
        </form>
      </dialog>
      <dialog ref={helpDialog} aria-labelledby="help-title">
        <div className="panel-head"><h2 id="help-title">Atalhos do teclado</h2>
          <button className="icon-button" aria-label="Fechar atalhos" onClick={() => helpDialog.current?.close()}><X size={19} /></button>
        </div>
        <dl className="dialog-content shortcuts">{shortcuts.map(([key, description]) =>
          <div key={key}><dt><kbd>{key}</kbd></dt><dd>{description}</dd></div>)}</dl>
        <div className="dialog-content shortcut-toggle">
          <label htmlFor="shortcuts-toggle">
            <input id="shortcuts-toggle" type="checkbox" checked={shortcutsEnabled} aria-describedby="shortcuts-toggle-help"
              onChange={event => changeShortcuts(event.target.checked)} /> Atalhos de tecla única
          </label>
          <p id="shortcuts-toggle-help">Desative para evitar acionamentos acidentais (/, f, c e ?). As setas dentro da árvore continuam disponíveis.</p>
        </div>
      </dialog>
    </>
  )
}
